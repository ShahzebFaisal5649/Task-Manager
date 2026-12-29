import { addDays } from './dates';
import type { Task } from './types';

const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');

/** Open tasks with a due date as all-day calendar entries. */
export function tasksToIcs(tasks: Task[], stamp = new Date()) {
    const now = stamp.toISOString().replace(/[-:]|\.\d{3}/g, '');
    const events = tasks
        .filter((t) => t.dueDate && t.status !== 'done')
        .flatMap((t) => [
            'BEGIN:VEVENT',
            `UID:task-${t._id}@taskflow`,
            `DTSTAMP:${now}`,
            `DTSTART;VALUE=DATE:${t.dueDate!.replace(/-/g, '')}`,
            `DTEND;VALUE=DATE:${addDays(t.dueDate!, 1).replace(/-/g, '')}`,
            `SUMMARY:${escape(t.title)}`,
            ...(t.description ? [`DESCRIPTION:${escape(t.description)}`] : []),
            'END:VEVENT',
        ]);
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TaskFlow//Due dates//EN', ...events, 'END:VCALENDAR', ''].join('\r\n');
}

export function downloadIcs(tasks: Task[]) {
    const url = URL.createObjectURL(new Blob([tasksToIcs(tasks)], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'taskflow-due-dates.ics';
    link.click();
    URL.revokeObjectURL(url);
}
