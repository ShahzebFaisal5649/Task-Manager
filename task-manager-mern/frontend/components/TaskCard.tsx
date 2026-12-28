import type { ComponentProps } from 'react';
import { formatDue, localToday } from '@/lib/dates';
import type { Task } from '@/lib/types';

export const PRIORITY_STYLE = {
    high: 'border-red-400/30 bg-red-500/15 text-red-300',
    medium: 'border-amber-400/30 bg-amber-500/15 text-amber-200',
    low: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300',
};

export function TaskCard({ task, onOpen, ...props }: { task: Task; onOpen?: () => void } & ComponentProps<'article'>) {
    const done = task.subtasks.filter((s) => s.completed).length;
    const overdue = task.dueDate && task.status !== 'done' && task.dueDate < localToday();

    return (
        <article
            {...props}
            onClick={onOpen}
            className={`cursor-grab rounded-xl border border-white/10 bg-panel p-3.5 shadow-md shadow-black/20 transition-colors hover:border-indigo-400/50 focus-visible:outline-2 focus-visible:outline-indigo-400 ${props.className ?? ''}`}
        >
            <h3 className={`text-sm font-medium break-words ${task.status === 'done' ? 'text-slate-400 line-through' : ''}`}>
                {task.title}
            </h3>
            {task.description && <p className="mt-1 line-clamp-2 text-xs text-slate-400">{task.description}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className={`chip ${PRIORITY_STYLE[task.priority]}`}>{task.priority}</span>
                {task.dueDate && (
                    <span className={`chip ${overdue ? '!border-red-400/40 !text-red-300' : ''}`}>
                        {overdue ? 'Overdue ' : 'Due '}
                        {formatDue(task.dueDate)}
                    </span>
                )}
                {task.subtasks.length > 0 && <span className="chip">{done}/{task.subtasks.length} steps</span>}
                {task.tags.map((tag) => (
                    <span key={tag} className="chip !text-indigo-300">#{tag}</span>
                ))}
            </div>
        </article>
    );
}
