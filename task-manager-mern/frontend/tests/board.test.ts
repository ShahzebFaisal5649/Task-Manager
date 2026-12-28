import { describe, expect, it } from 'vitest';
import { column, moveTask } from '@/lib/board';
import type { Status } from '@/lib/types';

const task = (_id: string, status: Status, order: number) => ({ _id, status, order });
const board = [task('a', 'todo', 0), task('b', 'todo', 1), task('c', 'todo', 2), task('d', 'done', 0)];
const ids = (tasks: typeof board, status: Status) => column(tasks, status).map((t) => t._id);

describe('moveTask', () => {
    it('reorders within a column', () => {
        expect(ids(moveTask(board, 'c', 'todo', 0), 'todo')).toEqual(['c', 'a', 'b']);
    });

    it('moves between columns and renumbers both', () => {
        const next = moveTask(board, 'a', 'done', 1);
        expect(ids(next, 'done')).toEqual(['d', 'a']);
        expect(column(next, 'todo').map((t) => t.order)).toEqual([0, 1]);
    });

    it('clamps a wild index and ignores unknown tasks', () => {
        expect(ids(moveTask(board, 'a', 'done', 99), 'done')).toEqual(['d', 'a']);
        expect(moveTask(board, 'zzz', 'done', 0)).toBe(board);
    });
});
