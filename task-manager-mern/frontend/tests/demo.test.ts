import { beforeEach, describe, expect, it, vi } from 'vitest';
import { tasksToCsv } from '@/lib/csv';
import { demoApi, startDemo } from '@/lib/demo';
import { dueGroup, matches, NO_FILTERS } from '@/lib/filter';
import { blocked, failed } from '@/lib/throttle';

beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
        localStorage: {
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => void store.set(k, v),
            removeItem: (k: string) => void store.delete(k),
        },
    });
    startDemo();
});

describe('demo API', () => {
    it('adds, moves and counts tasks like the server does', async () => {
        const task = await demoApi.createTask('studio', { title: ' New thing ' });
        expect(task.title).toBe('New thing');
        await demoApi.moveTask('studio', task._id, 'done', 0);
        const tasks = await demoApi.tasks('studio');
        expect(tasks.filter((t) => t.status === 'done').sort((a, b) => a.order - b.order)[0]._id).toBe(task._id);
        const [studio] = await demoApi.projects();
        expect(studio.counts.done).toBe(3);
    });

    it('rejects bad input with a 400 and unknown ids with a 404', async () => {
        await expect(demoApi.createTask('studio', { title: '' })).rejects.toMatchObject({ status: 400 });
        await expect(demoApi.deleteTask('nope')).rejects.toMatchObject({ status: 404 });
    });

    it('deletes a project with its tasks', async () => {
        await demoApi.deleteProject('flat');
        expect((await demoApi.allTasks()).some((t) => t.project === 'flat')).toBe(false);
    });
});

describe('filters and export', () => {
    it('groups dates around today', () => {
        expect(dueGroup('2026-01-01', '2026-01-02')).toBe('Overdue');
        expect(dueGroup('2026-01-09', '2026-01-02')).toBe('Next 7 days');
        expect(dueGroup('2026-01-10', '2026-01-02')).toBe('Later');
    });

    it('filters by text and tag', async () => {
        const [task] = await demoApi.tasks('event');
        expect(matches(task, { ...NO_FILTERS, query: task.title.slice(0, 5) })).toBe(true);
        expect(matches(task, { ...NO_FILTERS, tag: 'no-such-tag' })).toBe(false);
    });

    it('neutralises spreadsheet formulas', async () => {
        const task = await demoApi.createTask('studio', { title: '=HYPERLINK("x")' });
        expect(tasksToCsv([task])).toContain(`"'=HYPERLINK(""x"")"`);
    });

    it('slows repeated failed sign-ins', () => {
        for (let i = 0; i < 8; i += 1) failed('a@example.com', 0);
        expect(blocked('a@example.com', 1)).toBe(true);
        expect(blocked('a@example.com', 16 * 60_000)).toBe(false);
    });
});
