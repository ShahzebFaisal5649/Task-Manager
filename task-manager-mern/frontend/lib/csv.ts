import { STATUS_LABEL, type Task } from './types';

const cell = (value: string) => {
    // A leading =, +, - or @ would be run as a formula by spreadsheet programs.
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
};

export function tasksToCsv(tasks: Task[]) {
    const rows = [
        ['Title', 'Status', 'Priority', 'Due date', 'Tags', 'Description'],
        ...tasks.map((t) => [t.title, STATUS_LABEL[t.status], t.priority, t.dueDate ?? '', t.tags.join(' '), t.description]),
    ];
    return rows.map((row) => row.map(cell).join(',')).join('\r\n');
}

export function downloadCsv(name: string, tasks: Task[]) {
    const url = URL.createObjectURL(new Blob([`\uFEFF${tasksToCsv(tasks)}`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'tasks'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
}
