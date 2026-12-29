import { addDays, weekStart } from './dates';
import type { Task } from './types';

export const BUCKETS = [
    { label: 'Overdue', short: 'Late' },
    { label: 'This week', short: 'Now' },
    { label: 'Next week', short: '+1 wk' },
    { label: 'In 2 weeks', short: '+2 wk' },
    { label: 'In 3 weeks', short: '+3 wk' },
    { label: 'Later', short: 'Later' },
] as const;

/** Which column of the workload view a due date falls in. Weeks run Monday to Sunday. */
export function bucketOf(due: string, today: string) {
    if (due < today) return 0;
    const monday = weekStart(today);
    for (let week = 0; week < 4; week += 1) if (due < addDays(monday, (week + 1) * 7)) return week + 1;
    return 5;
}

/** Open, dated tasks grouped by person ('' is nobody) and by when they fall due, busiest person first. */
export function workload(tasks: Task[], today: string) {
    const rows = new Map<string, Task[][]>();
    let undated = 0;
    for (const task of tasks) {
        if (task.status === 'done') continue;
        if (!task.dueDate) {
            undated += 1;
            continue;
        }
        const person = task.assignee ?? '';
        const cells = rows.get(person) ?? BUCKETS.map(() => [] as Task[]);
        cells[bucketOf(task.dueDate, today)].push(task);
        rows.set(person, cells);
    }
    const total = (cells: Task[][]) => cells.reduce((sum, c) => sum + c.length, 0);
    const people = [...rows].sort(([a, x], [b, y]) => Number(!a) - Number(!b) || total(y) - total(x));
    return { people, undated };
}
