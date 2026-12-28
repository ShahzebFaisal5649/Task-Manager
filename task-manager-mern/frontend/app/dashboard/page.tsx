'use client';

import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { AppHeader } from '@/components/AppHeader';
import { Spinner } from '@/components/Logo';
import { Modal } from '@/components/Modal';
import { useRequireUser } from '@/context/AuthContext';
import { api } from '@/lib/api';
import type { ProjectSummary, Task } from '@/lib/types';
import { STATUS_LABEL } from '@/lib/types';

const COLORS = ['#6366f1', '#06b6d4', '#22c55e', '#f59e0b', '#f97316', '#ec4899', '#8b5cf6', '#14b8a6'];

export default function DashboardPage() {
    const user = useRequireUser();
    const [projects, setProjects] = useState<ProjectSummary[]>([]);
    const [recent, setRecent] = useState<Task[]>([]);
    const [loading, setLoading] = useState(true);
    const [creating, setCreating] = useState(false);
    const [saving, setSaving] = useState(false);
    const [color, setColor] = useState(COLORS[0]);
    const [search, setSearch] = useState('');

    const load = useCallback(async () => {
        try {
            const [p, t] = await Promise.all([api.projects(), api.recentTasks()]);
            setProjects(p);
            setRecent(t);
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
    const total = totals.todo + totals['in-progress'] + totals.done;
    const percent = (done: number, all: number) => (all ? Math.round((done / all) * 100) : 0);
    const shown = projects.filter((p) => `${p.name} ${p.description}`.toLowerCase().includes(search.toLowerCase()));

    const create = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setSaving(true);
        try {
            await api.createProject({
                name: String(form.get('name')),
                description: String(form.get('description')),
                color,
            });
            setCreating(false);
            await load();
        } catch (error) {
            toast.error((error as Error).message);
        } finally {
            setSaving(false);
        }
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
                        <h1 className="text-3xl font-bold tracking-tight">Hello, {user.name.split(' ')[0]}</h1>
                        <p className="mt-1 text-slate-400">Here is where your projects stand.</p>
                    </div>
                    <button className="btn-primary" onClick={() => setCreating(true)}>+ New project</button>
                </div>

                <dl className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
                    {[
                        ['To do', totals.todo],
                        ['In progress', totals['in-progress']],
                        ['Done', totals.done],
                        ['Complete', `${percent(totals.done, total)}%`],
                    ].map(([label, value]) => (
                        <div key={label} className="card p-5">
                            <dt className="text-sm text-slate-400">{label}</dt>
                            <dd className="mt-1 text-3xl font-bold tabular-nums">{value}</dd>
                        </div>
                    ))}
                </dl>

                <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
                    <section aria-labelledby="projects">
                        <div className="mb-4 flex items-center justify-between gap-3">
                            <h2 id="projects" className="text-lg font-semibold">Projects</h2>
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
                            <div className="card p-10 text-center text-slate-400">
                                {projects.length ? 'No project matches that search.' : 'No projects yet. Create one to get a board.'}
                            </div>
                        ) : (
                            <ul className="grid gap-4 sm:grid-cols-2">
                                {shown.map((p) => {
                                    const all = p.counts.todo + p.counts['in-progress'] + p.counts.done;
                                    return (
                                        <li key={p._id} className="card group relative overflow-hidden p-5 transition hover:-translate-y-0.5 hover:border-white/25">
                                            <span className="absolute inset-x-0 top-0 h-1" style={{ background: p.color }} />
                                            <Link href={`/project/${p._id}`} className="block after:absolute after:inset-0">
                                                <h3 className="pr-8 font-semibold break-words">{p.name}</h3>
                                            </Link>
                                            <p className="mt-1 line-clamp-2 min-h-10 text-sm text-slate-400">{p.description || 'No description'}</p>
                                            <div className="mt-4 mb-1.5 flex justify-between text-xs text-slate-400">
                                                <span>{p.counts.done} of {all} done</span>
                                                <span>{percent(p.counts.done, all)}%</span>
                                            </div>
                                            <div className="h-1.5 rounded-full bg-white/10">
                                                <div className="h-full rounded-full transition-all" style={{ width: `${percent(p.counts.done, all)}%`, background: p.color }} />
                                            </div>
                                            <button
                                                onClick={() => remove(p)}
                                                aria-label={`Delete ${p.name}`}
                                                className="btn-ghost absolute top-3 right-3 z-10 hover:!text-red-300 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                                            >
                                                ✕
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </section>

                    <section aria-labelledby="recent" className="card h-fit p-5">
                        <h2 id="recent" className="mb-3 text-lg font-semibold">Recently added</h2>
                        {recent.length === 0 ? (
                            <p className="text-sm text-slate-400">No tasks yet.</p>
                        ) : (
                            <ul className="divide-y divide-white/10">
                                {recent.map((t) => (
                                    <li key={t._id}>
                                        <Link href={`/project/${t.project}`} className="block py-2.5 hover:text-indigo-300">
                                            <span className="block truncate text-sm">{t.title}</span>
                                            <span className="text-xs text-slate-500">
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
                <Modal title="New project" onClose={() => setCreating(false)}>
                    <form onSubmit={create} className="space-y-4">
                        <label className="label">
                            Name
                            <input name="name" className="input" required maxLength={100} autoFocus />
                        </label>
                        <label className="label">
                            Description
                            <textarea name="description" className="input" rows={3} maxLength={500} />
                        </label>
                        <fieldset>
                            <legend className="label mb-2">Colour</legend>
                            <div className="flex flex-wrap gap-2">
                                {COLORS.map((c) => (
                                    <button
                                        key={c}
                                        type="button"
                                        aria-label={`Colour ${c}`}
                                        aria-pressed={color === c}
                                        onClick={() => setColor(c)}
                                        className="h-8 w-8 cursor-pointer rounded-lg ring-offset-2 ring-offset-panel aria-pressed:ring-2 aria-pressed:ring-white"
                                        style={{ background: c }}
                                    />
                                ))}
                            </div>
                        </fieldset>
                        <button className="btn-primary w-full" disabled={saving}>{saving ? 'Creating…' : 'Create project'}</button>
                    </form>
                </Modal>
            )}
        </>
    );
}
