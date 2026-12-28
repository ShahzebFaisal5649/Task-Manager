'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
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
                    <p className="mb-4 text-slate-400">Project not found.</p>
                    <Link href="/dashboard" className="btn-secondary">Back to dashboard</Link>
                </main>
            </>
        );
    }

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
                <Link href="/dashboard" className="text-sm text-slate-400 hover:text-white">← All projects</Link>
                <div className="mt-2 mb-5 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                        <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight">
                            <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: project.color }} />
                            <span className="break-words">{project.name}</span>
                        </h1>
                        {project.description && <p className="mt-1 text-sm text-slate-400">{project.description}</p>}
                    </div>
                    <div className="flex items-center gap-3">
                        <span className="chip flex items-center gap-1.5" title="Changes made elsewhere appear here by themselves">
                            <span className={`h-1.5 w-1.5 rounded-full ${live ? 'animate-pulse bg-emerald-400' : 'bg-slate-500'}`} />
                            {live ? 'Live' : 'Reconnecting'}
                        </span>
                        <button className="btn-secondary" onClick={() => setEditing({ draft: EMPTY_DRAFT })}>+ New task</button>
                    </div>
                </div>

                <SmartAdd projectId={id} onAdd={add} onEdit={(draft) => setEditing({ draft })} />

                <Board
                    tasks={tasks}
                    onMove={move}
                    onOpen={(task) => setEditing({ task, draft: task })}
                    onDragging={(dragging) => {
                        busy.current = dragging;
                        if (!dragging) setTimeout(load, 0);
                    }}
                />
            </main>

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
