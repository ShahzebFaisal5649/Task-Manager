import { localToday } from './dates';
import type { Priority, Task } from './types';

export interface Filters {
    query: string;
    priority: Priority | '';
    tag: string;
    due: '' | 'overdue' | 'week';
}

export const NO_FILTERS: Filters = { query: '', priority: '', tag: '', due: '' };

export const isFiltering = (f: Filters) => Object.values(f).some(Boolean);

const addDays = (date: string, days: number) =>
    new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export type DueGroup = 'Overdue' | 'Today' | 'Next 7 days' | 'Later' | 'No date';
export const DUE_GROUPS: DueGroup[] = ['Overdue', 'Today', 'Next 7 days', 'Later', 'No date'];

export function dueGroup(dueDate: string | null, today = localToday()): DueGroup {
    if (!dueDate) return 'No date';
    if (dueDate < today) return 'Overdue';
    if (dueDate === today) return 'Today';
    return dueDate <= addDays(today, 7) ? 'Next 7 days' : 'Later';
}

export function matches(task: Task, f: Filters, today = localToday()) {
    const group = dueGroup(task.dueDate, today);
    const text = `${task.title} ${task.description} ${task.tags.join(' ')}`.toLowerCase();
    return (
        text.includes(f.query.trim().toLowerCase()) &&
        (!f.priority || task.priority === f.priority) &&
        (!f.tag || task.tags.includes(f.tag)) &&
        (f.due !== 'overdue' || (group === 'Overdue' && task.status !== 'done')) &&
        (f.due !== 'week' || group === 'Today' || group === 'Next 7 days')
    );
}
