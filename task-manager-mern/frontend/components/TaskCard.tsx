import type { ComponentProps } from 'react';
import { formatDue, localToday } from '@/lib/dates';
import type { Member, Task } from '@/lib/types';
import { Icon } from './Icon';
import { Avatar } from './ui';

export function DueChip({ task }: { task: Pick<Task, 'dueDate' | 'status'> }) {
    if (!task.dueDate) return null;
    const today = localToday();
    const tone = task.status === 'done' ? '' : task.dueDate < today ? 'late' : task.dueDate === today ? 'now' : '';
    return (
        <span className={`chip ${tone}`}>
            {tone === 'late' ? 'Overdue ' : tone === 'now' ? 'Today ' : 'Due '}
            {formatDue(task.dueDate)}
        </span>
    );
}

type Props = { task: Task; code: string; person?: Member; onOpen?: () => void } & ComponentProps<'article'>;

export function TaskCard({ task, code, person, onOpen, className = '', ...props }: Props) {
    const steps = task.subtasks.filter((s) => s.completed).length;
    return (
        <article {...props} onClick={onOpen} className={`task-card ${task.status === 'done' ? 'is-done' : ''} ${className}`}>
            <div className="task-top">
                <span className="code">{code}</span>
                <span className={`priority ${task.priority}`}>{task.priority}</span>
            </div>
            <h3>{task.title}</h3>
            {task.description && <p>{task.description}</p>}
            {task.subtasks.length > 0 && <div className="task-steps" aria-hidden="true"><i style={{ width: `${(steps / task.subtasks.length) * 100}%` }} /></div>}
            <div className="chips">
                <DueChip task={task} />
                {task.subtasks.length > 0 && <span className="chip">{steps}/{task.subtasks.length} steps</span>}
                {task.comments > 0 && <span className="chip"><Icon name="comment" size={12} /> {task.comments}</span>}
                {task.tags.map((tag) => <span key={tag} className="chip tag">#{tag}</span>)}
                {person && <span className="card-person"><Avatar name={person.name} color={person.color} size={24} /></span>}
            </div>
        </article>
    );
}
