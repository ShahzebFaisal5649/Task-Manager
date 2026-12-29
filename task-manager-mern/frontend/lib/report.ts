import { addDays } from './dates';
import type { Task } from './types';

/** The figures on a project's status report, all counted from its tasks. `today` is YYYY-MM-DD. */
export function statusReport(tasks: Task[], people: { _id: string; name: string }[], today: string) {
    const open = tasks.filter((t) => t.status !== 'done');
    const soon = addDays(today, 7);
    const since = addDays(today, -6);
    const byDue = (a: Task, b: Task) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '');
    const overdue = open.filter((t) => t.dueDate && t.dueDate < today).sort(byDue);
    const rows = [...people, { _id: '', name: 'Nobody' }].map((person) => {
        const theirs = (t: Task) => (t.assignee ?? '') === person._id;
        return { name: person.name, open: open.filter(theirs).length, overdue: overdue.filter(theirs).length };
    });
    return {
        open: open.length,
        overdue,
        coming: open.filter((t) => t.dueDate && t.dueDate >= today && t.dueDate <= soon).sort(byDue),
        review: open.filter((t) => t.status === 'review'),
        finished: tasks.filter((t) => t.status === 'done' && (t.completedAt ?? '').slice(0, 10) >= since),
        people: rows.filter((r) => r.open),
    };
}
