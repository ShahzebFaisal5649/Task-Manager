import { describe, expect, it } from 'vitest';
import { parseTask } from '@/lib/parseTask';

const MONDAY = '2026-03-02';

describe('parseTask', () => {
    it('reads due date, priority and tags out of a sentence', () => {
        expect(parseTask('email the venue next Friday, high priority #events', MONDAY)).toMatchObject({
            title: 'Email the venue',
            dueDate: '2026-03-06',
            priority: 'high',
            tags: ['events'],
            status: 'todo',
        });
    });

    it.each([
        ['Pay rent tomorrow', '2026-03-03', 'Pay rent'],
        ['Call Sam today', '2026-03-02', 'Call Sam'],
        ['Ship it in 2 weeks', '2026-03-16', 'Ship it'],
        ['Review budget on Monday', '2026-03-09', 'Review budget'],
        ['File taxes by April 15th', '2026-04-15', 'File taxes'],
        ['Renew domain 5 January', '2027-01-05', 'Renew domain'],
        ['Demo due 2026-03-20', '2026-03-20', 'Demo'],
    ])('dates: %s', (sentence, dueDate, title) => {
        expect(parseTask(sentence, MONDAY)).toMatchObject({ dueDate, title });
    });

    it('does not invent a date, or accept an impossible one', () => {
        expect(parseTask('Tidy the desk', MONDAY).dueDate).toBeNull();
        expect(parseTask('Party on Feb 30', MONDAY).dueDate).toBeNull();
    });

    it('notices work already in progress', () => {
        expect(parseTask('Write report, in progress, low priority', MONDAY)).toMatchObject({
            title: 'Write report',
            status: 'in-progress',
            priority: 'low',
        });
    });
});
