import { describe, expect, it } from 'vitest';
import { tasksToCsv } from '@/lib/csv';
import { dueGroup, matches, NO_FILTERS } from '@/lib/filter';
import type { Task } from '@/lib/types';

const task: Task = {
    _id: '1', project: '1', number: 1, order: 0, assignee: null, comments: 0, createdAt: '', updatedAt: '', completedAt: null,
    title: '=HYPERLINK("x")', description: '', status: 'todo', priority: 'medium', dueDate: null, tags: ['web'], subtasks: [],
};

describe('filters and export', () => {
    it('groups dates around today', () => {
        expect(dueGroup('2026-01-01', '2026-01-02')).toBe('Overdue');
        expect(dueGroup('2026-01-09', '2026-01-02')).toBe('Next 7 days');
        expect(dueGroup('2026-01-10', '2026-01-02')).toBe('Later');
    });

    it('filters by text and tag', () => {
        expect(matches(task, { ...NO_FILTERS, query: 'hyper' })).toBe(true);
        expect(matches(task, { ...NO_FILTERS, tag: 'no-such-tag' })).toBe(false);
    });

    it('neutralises spreadsheet formulas', () => {
        expect(tasksToCsv([task])).toContain(`"'=HYPERLINK(""x"")"`);
    });
});
