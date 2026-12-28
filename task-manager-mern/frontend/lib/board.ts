import { STATUSES, type Status } from './types';

export interface Movable {
    _id: string;
    status: Status;
    order: number;
}

/** Tasks of one column, in display order. */
export function column<T extends Movable>(tasks: T[], status: Status): T[] {
    return tasks.filter((t) => t.status === status).sort((a, b) => a.order - b.order);
}

/**
 * Moves a task to `index` inside the `status` column and renumbers the columns
 * it touched, so that `order` is always 0..n-1. Used by the server to persist a
 * drag and by the browser to update the board before the server answers.
 */
export function moveTask<T extends Movable>(tasks: T[], id: string, status: Status, index: number): T[] {
    const moving = tasks.find((t) => t._id === id);
    if (!moving || !STATUSES.includes(status)) return tasks;

    const rest = tasks.filter((t) => t._id !== id);
    const target = column(rest, status);
    const at = Math.max(0, Math.min(index, target.length));
    target.splice(at, 0, { ...moving, status });

    const changed = new Map<string, T>(target.map((t, order) => [t._id, { ...t, order }]));
    if (moving.status !== status) {
        column(rest, moving.status).forEach((t, order) => changed.set(t._id, { ...t, order }));
    }
    return tasks.map((t) => changed.get(t._id) ?? t);
}
