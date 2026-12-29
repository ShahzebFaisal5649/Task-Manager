import { describe, expect, it } from 'vitest';
import type { Task } from '@/lib/types';
import { bucketOf, workload } from '@/lib/workload';

// 2026-03-11 is a Wednesday.
const TODAY = '2026-03-11';
const task = (patch: Partial<Task>) => ({ status: 'todo', assignee: null, dueDate: null, ...patch }) as Task;

describe('workload view', () => {
    it('sorts due dates into calendar weeks', () => {
        expect(['2026-03-10', TODAY, '2026-03-15', '2026-03-16', '2026-04-05', '2026-04-06'].map((d) => bucketOf(d, TODAY))).toEqual([0, 1, 1, 2, 4, 5]);
    });

    it('counts open dated work per person, busiest first and nobody last', () => {
        const { people, undated } = workload(
            [
                task({ dueDate: TODAY }),
                task({ dueDate: TODAY }),
                task({ dueDate: TODAY, assignee: 'a' }),
                task({ dueDate: TODAY, assignee: 'b' }),
                task({ dueDate: '2026-03-01', assignee: 'b' }),
                task({ dueDate: TODAY, assignee: 'a', status: 'done' }),
                task({ assignee: 'a' }),
            ],
            TODAY,
        );
        expect(people.map(([who]) => who)).toEqual(['b', 'a', '']);
        expect(people[0][1].map((cell) => cell.length)).toEqual([1, 1, 0, 0, 0, 0]);
        expect(undated).toBe(1);
    });
});
