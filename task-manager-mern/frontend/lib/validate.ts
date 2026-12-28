import { PRIORITIES, STATUSES, type Priority, type Status, type TaskDraft } from './types';

export class InputError extends Error {}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Body = Record<string, unknown>;

export function text(value: unknown, field: string, max: number, required = false): string {
    if (value === undefined || value === null) value = '';
    if (typeof value !== 'string') throw new InputError(`${field} must be text`);
    const trimmed = value.trim();
    if (required && !trimmed) throw new InputError(`${field} is required`);
    if (trimmed.length > max) throw new InputError(`${field} must be at most ${max} characters`);
    return trimmed;
}

export function isStatus(value: unknown): value is Status {
    return STATUSES.includes(value as Status);
}

export function isPriority(value: unknown): value is Priority {
    return PRIORITIES.includes(value as Priority);
}

export function isDate(value: unknown): value is string {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/**
 * Picks the task fields a client may set. Anything else in the body (owner,
 * project, order, ...) is ignored. With `partial`, only fields that are present
 * are returned, for updates.
 */
export function taskFields(body: Body, partial = false): Partial<TaskDraft> {
    const out: Partial<TaskDraft> = {};
    const has = (key: string) => !partial || body[key] !== undefined;

    if (has('title')) out.title = text(body.title, 'Title', 200, true);
    if (has('description')) out.description = text(body.description, 'Description', 1000);
    if (has('status')) {
        if (body.status !== undefined && !isStatus(body.status)) throw new InputError('Unknown status');
        out.status = (body.status as Status | undefined) ?? 'todo';
    }
    if (has('priority')) {
        if (body.priority !== undefined && !isPriority(body.priority)) throw new InputError('Unknown priority');
        out.priority = (body.priority as Priority | undefined) ?? 'medium';
    }
    if (has('dueDate')) {
        if (body.dueDate && !isDate(body.dueDate)) throw new InputError('Due date must be a valid YYYY-MM-DD date');
        out.dueDate = (body.dueDate as string) || null;
    }
    if (has('tags')) {
        const tags = Array.isArray(body.tags) ? body.tags : [];
        out.tags = [...new Set(tags.map((t) => text(t, 'Tag', 30)).filter(Boolean))].slice(0, 10);
    }
    if (has('subtasks')) {
        const subtasks = Array.isArray(body.subtasks) ? body.subtasks : [];
        out.subtasks = subtasks.slice(0, 30).map((s) => ({
            title: text((s as Body)?.title, 'Subtask', 200, true),
            completed: (s as Body)?.completed === true,
        }));
    }
    return out;
}

export function projectFields(body: Body, partial = false) {
    const out: { name?: string; description?: string; color?: string } = {};
    if (!partial || body.name !== undefined) out.name = text(body.name, 'Project name', 100, true);
    if (!partial || body.description !== undefined) out.description = text(body.description, 'Description', 500);
    if (body.color !== undefined) {
        if (typeof body.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(body.color)) {
            throw new InputError('Colour must look like #a1b2c3');
        }
        out.color = body.color;
    }
    return out;
}
