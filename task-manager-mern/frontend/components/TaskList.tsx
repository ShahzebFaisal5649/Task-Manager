'use client';

import { useState } from 'react';
import { useWorkspace } from '@/context/Workspace';
import { api } from '@/lib/api';
import { DUE_GROUPS, dueGroup } from '@/lib/filter';
import { type ProjectWithTeam, STATUS_LABEL, type Task } from '@/lib/types';
import { Icon } from './Icon';
import { DueChip } from './TaskCard';
import { Avatar, Empty, oops, toast } from './ui';

/** A row with a tick box, used by every list of tasks. */
export function TaskRow({ task, project, onChanged }: { task: Task; project?: ProjectWithTeam; onChanged?: () => void }) {
    const { openTask, reload } = useWorkspace();
    const done = task.status === 'done';
    const person = project?.members.find((m) => m._id === task.assignee);
    const readOnly = !project || project.role === 'viewer';
    const [turning, setTurning] = useState(false);

    const tick = async () => {
        setTurning(!done);
        try {
            await api.updateTask(task._id, { status: done ? 'todo' : 'done' });
            await reload();
            onChanged?.();
            if (!done) toast('Marked done');
        } catch (error) {
            oops(error);
        }
    };

    return (
        <li className={`row ${done ? 'is-done' : ''}`}>
            <button className={turning ? 'tick turning' : 'tick'} onAnimationEnd={() => setTurning(false)} aria-pressed={done} aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`} disabled={readOnly} onClick={tick}>
                <Icon name="check" size={13} />
            </button>
            <button className="row-main" onClick={() => openTask(task._id)}>
                <span className="row-title">{task.title}</span>
                <span className="row-sub">
                    {project && <><i style={{ background: project.color }} />{project.key}-{task.number} · {project.name}</>}
                </span>
            </button>
            <span className="row-meta">
                <span className={`priority ${task.priority}`}>{task.priority}</span>
                <span className="chip">{STATUS_LABEL[task.status]}</span>
                <DueChip task={task} />
                {person && <Avatar name={person.name} color={person.color} size={24} />}
            </span>
        </li>
    );
}

/** Unfinished tasks in the order they fall due. */
export function Agenda({ tasks, projects, empty = 'Nothing left to do here.' }: { tasks: Task[]; projects: ProjectWithTeam[]; empty?: string }) {
    const open = tasks.filter((t) => t.status !== 'done').sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
    if (!open.length) return <Empty title={empty} />;
    return (
        <div className="stack">
            {DUE_GROUPS.map((group) => {
                const items = open.filter((t) => dueGroup(t.dueDate) === group);
                if (!items.length) return null;
                return (
                    <section key={group} aria-label={group} className="group">
                        <h2 className={`group-head ${group === 'Overdue' ? 'late' : ''}`}>{group} <span>{items.length}</span></h2>
                        <ul className="rows">
                            {items.map((task) => <TaskRow key={task._id} task={task} project={projects.find((p) => p._id === task.project)} />)}
                        </ul>
                    </section>
                );
            })}
        </div>
    );
}
