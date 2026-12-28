import { formatDue } from '@/lib/dates';
import { DUE_GROUPS, dueGroup } from '@/lib/filter';
import { STATUS_LABEL, type Task } from '@/lib/types';
import { PRIORITY_STYLE } from './TaskCard';

/** Unfinished tasks in the order they fall due. */
export function Agenda({ tasks, onOpen }: { tasks: Task[]; onOpen: (task: Task) => void }) {
    const open = tasks
        .filter((t) => t.status !== 'done')
        .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));

    if (!open.length) return <p className="card p-8 text-center text-muted">Nothing left to do here.</p>;

    return (
        <div className="space-y-6">
            {DUE_GROUPS.map((group) => {
                const items = open.filter((t) => dueGroup(t.dueDate) === group);
                if (!items.length) return null;
                return (
                    <section key={group} aria-label={group}>
                        <h2 className={`rule-heading ${group === 'Overdue' ? 'text-danger' : ''}`}>
                            {group} <span className="font-normal text-muted">{items.length}</span>
                        </h2>
                        <ul className="divide-y divide-line">
                            {items.map((task) => (
                                <li key={task._id}>
                                    <button onClick={() => onOpen(task)} className="flex w-full cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-left text-sm hover:text-accent">
                                        <span className="w-16 shrink-0 tabular-nums text-muted">{task.dueDate ? formatDue(task.dueDate) : '-'}</span>
                                        <span className="min-w-0 flex-1 basis-40 font-medium break-words">{task.title}</span>
                                        <span className="chip">{STATUS_LABEL[task.status]}</span>
                                        <span className={`chip ${PRIORITY_STYLE[task.priority]}`}>{task.priority}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </section>
                );
            })}
        </div>
    );
}
