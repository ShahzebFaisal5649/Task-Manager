'use client';

import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { Agenda, TaskRow } from '@/components/TaskList';
import { Empty, Spinner } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { liveTasks, useWorkspace } from '@/context/Workspace';
import { type Filters, matches, NO_FILTERS } from '@/lib/filter';
import { downloadIcs } from '@/lib/ics';

export default function MyTasks() {
    const { user } = useAuth();
    const { data } = useWorkspace();
    const [scope, setScope] = useState<'mine' | 'all' | 'done'>('mine');
    const [query, setQuery] = useState('');
    const [priority, setPriority] = useState<Filters['priority']>('');
    if (!data) return <Spinner />;

    const tasks = liveTasks(data).filter((t) => matches(t, { ...NO_FILTERS, query, priority }));
    const shown = scope === 'mine' ? tasks.filter((t) => t.assignee === user!._id) : tasks;
    const done = tasks.filter((t) => t.status === 'done').sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')).slice(0, 60);

    return (
        <>
            <div className="page-head">
                <div><p className="eyebrow">Across every project</p><h1>My tasks</h1></div>
                <button
                    className="btn"
                    disabled={!liveTasks(data).some((t) => t.assignee === user!._id && t.dueDate && t.status !== 'done')}
                    onClick={() => downloadIcs(liveTasks(data).filter((t) => t.assignee === user!._id))}
                >
                    <Icon name="calendar" size={15} /> Add my due dates to a calendar
                </button>
            </div>
            <div className="toolbar">
                <div role="group" aria-label="Show" className="segmented">
                    {([['mine', 'Assigned to me'], ['all', 'Everything open'], ['done', 'Finished']] as const).map(([key, label]) => (
                        <button key={key} aria-pressed={scope === key} onClick={() => setScope(key)}>{label}</button>
                    ))}
                </div>
                <input type="search" aria-label="Search tasks" placeholder="Search tasks" value={query} onChange={(e) => setQuery(e.target.value)} />
                <select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as Filters['priority'])}>
                    <option value="">Any priority</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                </select>
            </div>
            {scope === 'done' ? (
                done.length ? (
                    <ul className="rows panel">{done.map((t) => <TaskRow key={t._id} task={t} project={data.projects.find((p) => p._id === t.project)} />)}</ul>
                ) : (
                    <Empty title="Nothing finished yet" />
                )
            ) : (
                <Agenda tasks={shown} projects={data.projects} empty={scope === 'mine' ? 'Nothing is assigned to you right now.' : 'No open tasks.'} />
            )}
        </>
    );
}
