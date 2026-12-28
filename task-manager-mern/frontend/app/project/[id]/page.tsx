'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Agenda } from '@/components/Agenda';
import { ProjectForm } from '@/components/ProjectForm';
import { downloadCsv } from '@/lib/csv';
import { type Filters, isFiltering, matches, NO_FILTERS } from '@/lib/filter';
import toast from 'react-hot-toast';
import { AppHeader } from '@/components/AppHeader';
import { Board } from '@/components/Board';
import { Spinner } from '@/components/Logo';
import { SmartAdd } from '@/components/SmartAdd';
import { EMPTY_DRAFT, TaskModal } from '@/components/TaskModal';
import { useRequireUser } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { moveTask } from '@/lib/board';
import type { Project, Status, Task, TaskDraft } from '@/lib/types';
import { useLiveBoard } from '@/lib/useLiveBoard';

type Editing = { task?: Task; draft: TaskDraft };

export default function ProjectPage() {
    const { id } = useParams<{ id: string }>();
    const user = useRequireUser();
    const [project, setProject] = useState<Project | null>(null);
    const [tasks, setTasks] = useState<Task[]>([]);
    const [loading, setLoading] = useState(true);
    const [editing, setEditing] = useState<Editing | null>(null);
    const [filters, setFilters] = useState<Filters>(NO_FILTERS);
    const [view, setView] = useState<'board' | 'agenda'>('board');
    const [renaming, setRenaming] = useState(false);
    const busy = useRef(false);
    const latest = useRef(0);

    const load = useCallback(async () => {
        const request = ++latest.current;
        try {
            const [p, t] = await Promise.all([api.project(id), api.tasks(id)]);
            // Ignore answers that are out of date, or that would disturb a drag in progress.
            if (request !== latest.current || busy.current) return;
            setProject(p);
            setTasks(t);
        } catch (error) {
            if ((error as { status?: number }).status === 404) setProject(null);
            else toast.error((error as Error).message);
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        if (!user) return;
        const first = async () => load();
        void first();
    }, [user, load]);

    const live = useLiveBoard(id, Boolean(user), load);

    if (!user || loading) return <Spinner />;

    if (!project) {
        return (
            <>
                <AppHeader />
                <main className="p-10 text-center">
                    <p className="mb-4 text-muted">Project not found.</p>
                    <Link href="/dashboard" className="btn-secondary">Back to dashboard</Link>
                </main>
            </>
        );
    }

    const visible = isFiltering(filters) ? new Set(tasks.filter((t) => matches(t, filters)).map((t) => t._id)) : undefined;
    const tags = [...new Set(tasks.flatMap((t) => t.tags))].sort();
    const setFilter = (patch: Partial<Filters>) => setFilters((current) => ({ ...current, ...patch }));
    const openTask = (task: Task) => setEditing({ task, draft: task });

    const move = async (taskId: string, status: Status, index: number) => {
        busy.current = true;
        setTasks((current) => moveTask(current, taskId, status, index));
        try {
            await api.moveTask(id, taskId, status, index);
        } catch (error) {
            toast.error((error as Error).message);
        } finally {
            busy.current = false;
            await load();
        }
    };

    const add = async (draft: TaskDraft) => {
        await api.createTask(id, draft);
        await load();
        toast.success('Task added');
    };

    const save = async (draft: TaskDraft) => {
        if (editing?.task) await api.updateTask(editing.task._id, draft);
        else await api.createTask(id, draft);
        setEditing(null);
        await load();
    };

    const remove = async (task: Task) => {
        if (!confirm(`Delete “${task.title}”?`)) return;
        try {
            await api.deleteTask(task._id);
            setEditing(null);
            await load();
        } catch (error) {
            toast.error((error as Error).message);
        }
    };

    return (
        <>
            <AppHeader />
            <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
                <Link href="/dashboard" className="text-sm text-muted hover:text-accent">← All projects</Link>
                <div className="mt-2 mb-5 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                        <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight">
                            <span className="h-4 w-4 shrink-0" style={{ background: project.color }} />
                            <span className="break-words">{project.name}</span>
                        </h1>
                        {project.description && <p className="mt-1 text-sm text-muted">{project.description}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="chip flex items-center gap-1.5" title="Changes made elsewhere appear here by themselves">
                            <span className={`h-1.5 w-1.5 rounded-full ${live ? 'bg-ok' : 'bg-muted'}`} />
                            {live ? 'Live' : 'Reconnecting'}
                        </span>
                        <button className="btn-ghost" onClick={() => setRenaming(true)}>Edit project</button>
                        <button className="btn-ghost" disabled={!tasks.length} onClick={() => downloadCsv(project.name, tasks)}>Export CSV</button>
                        <button className="btn-secondary" onClick={() => setEditing({ draft: EMPTY_DRAFT })}>New task</button>
                    </div>
                </div>

                <SmartAdd projectId={id} onAdd={add} onEdit={(draft) => setEditing({ draft })} />

                <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-line pb-3">
                    <div role="group" aria-label="View" className="mr-2 flex">
                        {(['board', 'agenda'] as const).map((name) => (
                            <button
                                key={name}
                                aria-pressed={view === name}
                                onClick={() => setView(name)}
                                className="cursor-pointer border-b-2 border-transparent px-3 py-1.5 text-sm font-semibold text-muted aria-pressed:border-accent aria-pressed:text-ink"
                            >
                                {name === 'board' ? 'Board' : 'By due date'}
                            </button>
                        ))}
                    </div>
                    <input type="search" aria-label="Search tasks" placeholder="Search tasks" className="input !mt-0 !w-auto min-w-0 flex-1 basis-40" value={filters.query} onChange={(e) => setFilter({ query: e.target.value })} />
                    <select aria-label="Priority" className="input !mt-0 !w-auto" value={filters.priority} onChange={(e) => setFilter({ priority: e.target.value as Filters['priority'] })}>
                        <option value="">Any priority</option>
                        <option value="high">High</option>
                        <option value="medium">Medium</option>
                        <option value="low">Low</option>
                    </select>
                    <select aria-label="Tag" className="input !mt-0 !w-auto" value={filters.tag} onChange={(e) => setFilter({ tag: e.target.value })}>
                        <option value="">Any tag</option>
                        {tags.map((tag) => <option key={tag} value={tag}>#{tag}</option>)}
                    </select>
                    <select aria-label="Due" className="input !mt-0 !w-auto" value={filters.due} onChange={(e) => setFilter({ due: e.target.value as Filters['due'] })}>
                        <option value="">Any date</option>
                        <option value="overdue">Overdue</option>
                        <option value="week">Next 7 days</option>
                    </select>
                    {visible && (
                        <button className="btn-ghost" onClick={() => setFilters(NO_FILTERS)}>
                            Clear ({visible.size} of {tasks.length})
                        </button>
                    )}
                </div>

                {view === 'agenda' ? (
                    <Agenda tasks={visible ? tasks.filter((t) => visible.has(t._id)) : tasks} onOpen={openTask} />
                ) : (
                    <Board
                        tasks={tasks}
                        visible={visible}
                        onMove={move}
                        onOpen={openTask}
                        onDragging={(dragging) => {
                            busy.current = dragging;
                            if (!dragging) setTimeout(load, 0);
                        }}
                    />
                )}
            </main>

            {renaming && (
                <ProjectForm
                    heading="Edit project"
                    action="Save changes"
                    initial={project}
                    onClose={() => setRenaming(false)}
                    onSave={async (input) => {
                        await api.updateProject(id, input);
                        setRenaming(false);
                        await load();
                    }}
                />
            )}

            {editing && (
                <TaskModal
                    heading={editing.task ? 'Edit task' : 'New task'}
                    initial={editing.draft}
                    onClose={() => setEditing(null)}
                    onSave={save}
                    onDelete={editing.task ? () => remove(editing.task!) : undefined}
                />
            )}
        </>
    );
}
