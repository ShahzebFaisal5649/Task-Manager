import type { Priority, TaskDraft } from './types';

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const LEAD = '(?:\\b(?:due|by|on|before)\\s+)?';

const DAY_MS = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** A month and day with no year means the next time that date comes round. */
function monthDay(month: string, day: string, today: number): string | null {
    const m = MONTHS.indexOf(month.slice(0, 3).toLowerCase());
    let year = new Date(today).getUTCFullYear();
    if (Date.UTC(year, m, Number(day)) < today) year += 1;
    const date = new Date(Date.UTC(year, m, Number(day)));
    return date.getUTCMonth() === m ? iso(date.getTime()) : null;
}

type DateRule = [RegExp, (m: RegExpMatchArray, today: number) => string | null];

const DATE_RULES: DateRule[] = [
    [new RegExp(`${LEAD}\\b(\\d{4}-\\d{2}-\\d{2})\\b`, 'i'), (m) => (Number.isNaN(Date.parse(m[1])) ? null : m[1])],
    [new RegExp(`${LEAD}\\bday after tomorrow\\b`, 'i'), (_, t) => iso(t + 2 * DAY_MS)],
    [new RegExp(`${LEAD}\\btomorrow\\b`, 'i'), (_, t) => iso(t + DAY_MS)],
    [new RegExp(`${LEAD}\\b(?:today|tonight)\\b`, 'i'), (_, t) => iso(t)],
    [new RegExp(`${LEAD}\\bnext week\\b`, 'i'), (_, t) => iso(t + 7 * DAY_MS)],
    [/\bin (\d{1,3}) (day|week)s?\b/i, (m, t) => iso(t + Number(m[1]) * (m[2].toLowerCase() === 'week' ? 7 : 1) * DAY_MS)],
    [
        new RegExp(`${LEAD}\\b(?:(?:next|this)\\s+)?(${WEEKDAYS.join('|')})\\b`, 'i'),
        (m, t) => {
            const ahead = (WEEKDAYS.indexOf(m[1].toLowerCase()) - new Date(t).getUTCDay() + 7) % 7;
            return iso(t + (ahead || 7) * DAY_MS);
        },
    ],
    [new RegExp(`${LEAD}\\b${MONTH}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i'), (m, t) => monthDay(m[1], m[2], t)],
    [new RegExp(`${LEAD}\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH}\\b`, 'i'), (m, t) => monthDay(m[2], m[1], t)],
];

const PRIORITY_RULES: [RegExp, Priority][] = [
    [/(?:\bhigh[- ]priority\b|\bpriority:?\s*high\b|!high\b|\burgent(?:ly)?\b|\basap\b)/i, 'high'],
    [/(?:\blow[- ]priority\b|\bpriority:?\s*low\b|!low\b|\bwhenever\b|\bno rush\b)/i, 'low'],
    [/(?:\bmedium[- ]priority\b|\bpriority:?\s*medium\b|!medium\b)/i, 'medium'],
];

/**
 * Offline reading of a sentence such as
 * "Email the venue next Friday, high priority #events".
 * `today` is the user's own calendar date (YYYY-MM-DD).
 */
export function parseTask(input: string, today: string): TaskDraft {
    const base = Date.parse(`${today}T00:00:00Z`);
    let rest = ` ${input.trim()} `;

    const tags: string[] = [];
    rest = rest.replace(/(^|\s)#([\p{L}\p{N}_-]+)/gu, (_, space, tag) => {
        tags.push(tag.toLowerCase());
        return space;
    });

    let priority: Priority = 'medium';
    for (const [pattern, value] of PRIORITY_RULES) {
        if (pattern.test(rest)) {
            priority = value;
            rest = rest.replace(pattern, ' ');
            break;
        }
    }

    let dueDate: string | null = null;
    for (const [pattern, read] of DATE_RULES) {
        const match = rest.match(pattern);
        const date = match && read(match, base);
        if (match && date) {
            dueDate = date;
            rest = rest.replace(match[0], ' ');
            break;
        }
    }

    let status: TaskDraft['status'] = 'todo';
    const progress = /(?:\balready\s+)?\bin[- ]progress\b/i;
    if (progress.test(rest)) {
        status = 'in-progress';
        rest = rest.replace(progress, ' ');
    }

    let title = rest
        .replace(/\s+/g, ' ')
        .replace(/\s+([,.;:!])/g, '$1')
        .replace(/([,;:])(?:\s*[,;:.])+/g, '$1')
        .replace(/^[\s,.;:-]+|[\s,;:.-]+$/g, '')
        .replace(/^(?:please\s+)?(?:remind me to|i need to|i have to|add (?:a )?task(?: to)?:?)\s+/i, '')
        .replace(/[\s,]+(?:due|by|on|before|and|with)$/i, '')
        .replace(/[\s,;:-]+$/g, '');
    title = title ? title[0].toUpperCase() + title.slice(1) : input.trim();

    return { title: title.slice(0, 200), description: '', status, priority, dueDate, tags: tags.slice(0, 10), subtasks: [] };
}

/** Splits a list written in the task itself ("book venue, send invites and order food"). */
export function splitSteps(title: string, description: string): string[] {
    const source = description.trim() || title.replace(/^[^:]*:/, '');
    const steps = source
        .split(/\n|;|,|\bthen\b|\band\b/i)
        .map((s) => s.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
        .filter((s) => s.length > 2)
        .map((s) => (s[0].toUpperCase() + s.slice(1)).slice(0, 200));
    return steps.length > 1 ? steps.slice(0, 8) : [];
}
