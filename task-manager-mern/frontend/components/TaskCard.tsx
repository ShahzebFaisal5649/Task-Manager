import type { ComponentProps } from 'react';
import { formatDue, localToday } from '@/lib/dates';
import type { Task } from '@/lib/types';

export const PRIORITY_STYLE = {
    high: '!border-danger !text-danger',
    medium: '!border-warn !text-warn',
    low: '!border-ok !text-ok',
};

export function TaskCard({ task, onOpen, ...props }: { task: Task; onOpen?: () => void } & ComponentProps<'article'>) {
    const done = task.subtasks.filter((s) => s.completed).length;
    const overdue = task.dueDate && task.status !== 'done' && task.dueDate < localToday();

    return (
        <article
            {...props}
            onClick={onOpen}
            className={`cursor-grab rounded border border-line bg-surface p-3.5 transition-colors hover:border-ink ${props.className ?? ''}`}
        >
            <h3 className={`text-sm font-medium break-words ${task.status === 'done' ? 'text-muted line-through' : ''}`}>
                {task.title}
            </h3>
            {task.description && <p className="mt-1 line-clamp-2 text-xs text-muted">{task.description}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className={`chip ${PRIORITY_STYLE[task.priority]}`}>{task.priority}</span>
                {task.dueDate && (
                    <span className={`chip ${overdue ? '!border-danger !bg-danger !text-white' : ''}`}>
                        {overdue ? 'Overdue ' : 'Due '}
                        {formatDue(task.dueDate)}
                    </span>
                )}
                {task.subtasks.length > 0 && <span className="chip">{done}/{task.subtasks.length} steps</span>}
                {task.tags.map((tag) => (
                    <span key={tag} className="chip !text-accent">#{tag}</span>
                ))}
            </div>
        </article>
    );
}
