import { STATUS_LABEL, type Task } from './types';

const cell = (value: string) => {
    // A leading =, +, - or @ would be run as a formula by spreadsheet programs.
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
};

export function tasksToCsv(tasks: Task[], people: { _id: string; name: string }[] = []) {
    const names = new Map(people.map((p) => [p._id, p.name]));
    const rows = [
        ['Title', 'Status', 'Priority', 'Due date', 'Tags', 'Description', 'Assignee'],
        ...tasks.map((t) => [t.title, STATUS_LABEL[t.status], t.priority, t.dueDate ?? '', t.tags.join(' '), t.description, names.get(t.assignee ?? '') ?? '']),
    ];
    return rows.map((row) => row.map(cell).join(',')).join('\r\n');
}

export function downloadCsv(name: string, tasks: Task[], people: { _id: string; name: string }[] = []) {
    const url = URL.createObjectURL(new Blob([`\uFEFF${tasksToCsv(tasks, people)}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'tasks'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
}

/** Splits CSV text into rows of cells: quoted cells may hold commas, quotes and line breaks. */
export function parseCsv(source: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let value = '';
    let quoted = false;
    const text = source.replace(/^\uFEFF/, '');
    for (let i = 0; i < text.length; i += 1) {
        const c = text[i];
        if (quoted) {
            if (c !== '"') value += c;
            else if (text[i + 1] === '"') value += text[++i];
            else quoted = false;
        } else if (c === '"') quoted = true;
        else if (c === ',') {
            row.push(value);
            value = '';
        } else if (c === '\n' || c === '\r') {
            if (c === '\r' && text[i + 1] === '\n') i += 1;
            rows.push([...row, value]);
            row = [];
            value = '';
        } else value += c;
    }
    if (value || row.length) rows.push([...row, value]);
    return rows.filter((r) => r.some((v) => v.trim()));
}

export type ImportRow = Record<'title' | 'status' | 'priority' | 'dueDate' | 'assignee' | 'description', string> & { tags: string[] };

const HEADINGS = { title: 'title', status: 'status', priority: 'priority', 'due date': 'dueDate', due: 'dueDate', tags: 'tags', description: 'description', assignee: 'assignee' } as const;

/** Reads a file with a header row. Unknown columns are ignored; the title column is required. */
export function readTaskCsv(source: string): ImportRow[] {
    const [head, ...body] = parseCsv(source);
    const columns = (head ?? []).map((name) => HEADINGS[name.trim().toLowerCase() as keyof typeof HEADINGS]);
    if (!columns.includes('title')) throw new Error('The first row must name the columns, and one of them must be Title.');
    return body.map((cells) => {
        const get = (key: string) => {
            const value = (cells[columns.indexOf(key as (typeof columns)[number])] ?? '').trim();
            // Undo the guard the export adds in front of values a spreadsheet would run.
            return /^'[=+\-@]/.test(value) ? value.slice(1) : value;
        };
        return {
            title: get('title'),
            status: get('status'),
            priority: get('priority'),
            dueDate: get('dueDate'),
            assignee: get('assignee'),
            description: get('description'),
            tags: get('tags').split(/[\s,;]+/).map((t) => t.replace(/^#/, '')).filter(Boolean),
        };
    });
}
