'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { AppHeader } from '@/components/AppHeader';
import { Spinner } from '@/components/Logo';
import { ProjectForm } from '@/components/ProjectForm';
import { useRequireUser } from '@/context/AuthContext';
import { api, type ProjectInput } from '@/lib/api';
import { dueGroup } from '@/lib/filter';
import type { ProjectSummary, Task } from '@/lib/types';
import { STATUS_LABEL } from '@/lib/types';

const Workload3D = dynamic(() => import('@/components/Workload3D'), {
    ssr: false,
    loading: () => <Spinner label="Loading the 3D view" />,
});

export default function DashboardPage() {
    const user = useRequireUser();
    const router = useRouter();
    const [projects, setProjects] = useState<ProjectSummary[]>([]);
    const [tasks, setTasks] = useState<Task[]>([]);
    const [loading, setLoading] = useState(true);
    const [creating, setCreating] = useState(false);
    const [search, setSearch] = useState('');

    const load = useCallback(async () => {
        try {
            const [p, t] = await Promise.all([api.projects(), api.allTasks()]);
            setProjects(p);
            setTasks(t);
        } catch (error) {
            toast.error((error as Error).message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!user) return;
        const refresh = () => void load();
        refresh();
        window.addEventListener('focus', refresh);
        return () => window.removeEventListener('focus', refresh);
    }, [user, load]);

    if (!user) return <Spinner />;

    const totals = projects.reduce(
        (sum, p) => ({
            todo: sum.todo + p.counts.todo,
            'in-progress': sum['in-progress'] + p.counts['in-progress'],
            done: sum.done + p.counts.done,
        }),
        { todo: 0, 'in-progress': 0, done: 0 },
    );
    const recent = tasks.slice(0, 6);
    const overdue = tasks.filter((t) => t.status !== 'done' && dueGroup(t.dueDate) === 'Overdue').length;
    const total = totals.todo + totals['in-progress'] + totals.done;
    const percent = (done: number, all: number) => (all ? Math.round((done / all) * 100) : 0);
    const shown = projects.filter((p) => `${p.name} ${p.description}`.toLowerCase().includes(search.toLowerCase()));

    const create = async (input: ProjectInput) => {
        await api.createProject(input);
        setCreating(false);
        await load();
    };

    const remove = async (project: ProjectSummary) => {
        if (!confirm(`Delete “${project.name}” and all of its tasks?`)) return;
        try {
            await api.deleteProject(project._id);
            await load();
            toast.success('Project deleted');
        } catch (error) {
            toast.error((error as Error).message);
        }
    };

    return (
        <>
            <AppHeader />
            <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
                <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight">Overview</h1>
                        <p className="mt-1 text-muted">
                            {projects.length} {projects.length === 1 ? 'project' : 'projects'}, {total} {total === 1 ? 'task' : 'tasks'}
                            {overdue > 0 && <strong className="font-semibold text-danger">, {overdue} overdue</strong>}
                        </p>
                    </div>
                    <button className="btn-primary" onClick={() => setCreating(true)}>New project</button>
                </div>

                <dl className="mb-8 grid grid-cols-2 border-y-2 border-ink lg:grid-cols-4">
                    {[
                        ['To do', totals.todo],
                        ['In progress', totals['in-progress']],
                        ['Done', totals.done],
                        ['Complete', `${percent(totals.done, total)}%`],
                    ].map(([label, value]) => (
                        <div key={label} className="border-line py-4 pr-4 [&+&]:border-l [&+&]:pl-4">
                            <dt className="text-sm text-muted">{label}</dt>
                            <dd className="mt-1 text-3xl font-bold tabular-nums">{value}</dd>
                        </div>
                    ))}
                </dl>

                {!loading && total > 0 && (
                    <section aria-label="Workload" className="card mb-8">
                        <Workload3D projects={projects} tasks={tasks} onOpen={(id) => router.push(`/project/${id}`)} />
                    </section>
                )}

                <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
                    <section aria-labelledby="projects">
                        <div className="mb-4 flex items-center justify-between gap-3">
                            <h2 id="projects" className="text-lg font-bold">Projects</h2>
                            <input
                                type="search"
                                aria-label="Search projects"
                                placeholder="Search projects"
                                className="input !mt-0 max-w-56"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        {loading ? (
                            <Spinner />
                        ) : shown.length === 0 ? (
                            <div className="card p-10 text-center text-muted">
                                {projects.length ? 'No project matches that search.' : 'No projects yet. Create one to get a board.'}
                            </div>
                        ) : (
                            <ul className="grid gap-4 sm:grid-cols-2">
                                {shown.map((p) => {
                                    const all = p.counts.todo + p.counts['in-progress'] + p.counts.done;
                                    return (
                                        <li key={p._id} className="card group relative overflow-hidden p-5 transition-colors hover:border-ink">
                                            <span className="absolute inset-x-0 top-0 h-1" style={{ background: p.color }} />
                                            <Link href={`/project/${p._id}`} className="block after:absolute after:inset-0">
                                                <h3 className="pr-8 font-semibold break-words">{p.name}</h3>
                                            </Link>
                                            <p className="mt-1 line-clamp-2 min-h-10 text-sm text-muted">{p.description || 'No description'}</p>
                                            <div className="mt-4 mb-1.5 flex justify-between text-xs text-muted">
                                                <span>{p.counts.done} of {all} done</span>
                                                <span>{percent(p.counts.done, all)}%</span>
                                            </div>
                                            <div className="h-1.5 bg-line">
                                                <div className="h-full transition-all" style={{ width: `${percent(p.counts.done, all)}%`, background: p.color }} />
                                            </div>
                                            <button
                                                onClick={() => remove(p)}
                                                aria-label={`Delete ${p.name}`}
                                                className="btn-ghost absolute top-3 right-3 z-10 hover:!text-danger sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                                            >
                                                ×
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </section>

                    <section aria-labelledby="recent" className="h-fit">
                        <h2 id="recent" className="rule-heading">Recently added</h2>
                        {recent.length === 0 ? (
                            <p className="text-sm text-muted">No tasks yet.</p>
                        ) : (
                            <ul className="divide-y divide-line">
                                {recent.map((t) => (
                                    <li key={t._id}>
                                        <Link href={`/project/${t.project}`} className="block py-2.5 hover:text-accent">
                                            <span className="block truncate text-sm">{t.title}</span>
                                            <span className="text-xs text-muted">
                                                {projects.find((p) => p._id === t.project)?.name} · {STATUS_LABEL[t.status]}
                                            </span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            </main>

            {creating && (
                <ProjectForm heading="New project" action="Create project" onClose={() => setCreating(false)} onSave={create} />
            )}
        </>
    );
}
