'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { TaskRow } from '@/components/TaskList';
import { Avatar, CountUp, Empty, oops, Progress, Reveal, Spinner } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { liveTasks, useWorkspace } from '@/context/Workspace';
import { api } from '@/lib/api';
import { addDays, ago, localToday } from '@/lib/dates';

const Workload = dynamic(() => import('@/three/Workload'), { ssr: false, loading: () => <Spinner label="Loading the 3D view" /> });

export default function Home() {
    const { user } = useAuth();
    const { data, reload, openTask, newProject } = useWorkspace();
    const [adding, setAdding] = useState(false);
    const tasks = useMemo(() => (data ? liveTasks(data) : []), [data]);
    const projects = useMemo(() => data?.projects.filter((p) => !p.archived) ?? [], [data]);
    if (!data) return <Spinner />;

    const today = localToday();
    const first = user!.name.split(' ')[0];
    const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

    if (!data.projects.length) {
        const example = async () => {
            setAdding(true);
            try {
                await api.addExample(today);
                await reload();
            } catch (error) {
                oops(error);
            } finally {
                setAdding(false);
            }
        };
        return (
            <>
                <div className="page-head"><div><p className="eyebrow">{date}</p><h1>Welcome, {first}</h1></div></div>
                <Empty title="Your workspace is empty">
                    <p>A project holds a board of tasks. Make your own, or load three example projects to look around; you can delete them at any time.</p>
                    <div className="actions">
                        <button className="btn primary" onClick={newProject}>Create a project</button>
                        <button className="btn" onClick={example} disabled={adding}>{adding ? 'Adding…' : 'Add example data'}</button>
                    </div>
                </Empty>
            </>
        );
    }

    const open = tasks.filter((t) => t.status !== 'done');
    const overdue = open.filter((t) => t.dueDate && t.dueDate < today).length;
    const week = open.filter((t) => t.dueDate && t.dueDate >= today && t.dueDate <= addDays(today, 7)).length;
    const weekAgo = addDays(today, -6);
    const finished = tasks.filter((t) => t.completedAt && localToday(new Date(t.completedAt)) >= weekAgo).length;
    const soon = open.filter((t) => t.dueDate).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!)).slice(0, 7);

    return (
        <>
            <div className="page-head">
                <div>
                    <p className="eyebrow">{date}</p>
                    <h1>Hello, {first}</h1>
                </div>
                <button className="btn" onClick={newProject}>New project</button>
            </div>

            <dl className="stats">
                <div><dt>Open tasks</dt><dd><CountUp value={open.length} /></dd></div>
                <div className={overdue ? 'late' : ''}><dt>Overdue</dt><dd><CountUp value={overdue} /></dd></div>
                <div><dt>Due in 7 days</dt><dd><CountUp value={week} /></dd></div>
                <div><dt>Finished this week</dt><dd><CountUp value={finished} /></dd></div>
            </dl>

            {tasks.length > 0 && (
                <Reveal>
                    <section className="panel flush" aria-label="Workload">
                        <h2 className="panel-title">Where the work is</h2>
                        <Workload projects={projects} tasks={tasks} onOpen={(t) => openTask(t._id)} />
                    </section>
                </Reveal>
            )}

            <div className="cols">
                <Reveal>
                    <section className="panel">
                        <h2 className="panel-title">Next deadlines <Link href="/tasks">All my tasks</Link></h2>
                        {soon.length ? (
                            <ul className="rows">{soon.map((t) => <TaskRow key={t._id} task={t} project={projects.find((p) => p._id === t.project)} />)}</ul>
                        ) : (
                            <p className="muted">Nothing has a date yet.</p>
                        )}
                    </section>
                </Reveal>
                <Reveal delay={80}>
                    <section className="panel">
                        <h2 className="panel-title">Recent activity</h2>
                        <ul className="feed">
                            {data.activity.slice(0, 9).map((a) => (
                                <li key={a._id}>
                                    <Avatar name={a.who} color={a.color} size={26} />
                                    <span>
                                        <strong>{a.who}</strong> {a.task ? <button onClick={() => openTask(a.task!)}>{a.text}</button> : a.text}
                                        <small>{data.projects.find((p) => p._id === a.project)?.name} · {ago(a.at)}</small>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </section>
                </Reveal>
            </div>

            <h2 className="section-title">Projects</h2>
            <ul className="project-grid">
                {projects.map((p, i) => {
                    const mine = tasks.filter((t) => t.project === p._id);
                    const done = mine.filter((t) => t.status === 'done').length;
                    return (
                        <li key={p._id}>
                            <Reveal delay={i * 60}>
                                <Link href={`/project/${p._id}`} className="project-card" style={{ borderTopColor: p.color }}>
                                    <h3>{p.name}</h3>
                                    <p>{p.description || 'No description'}</p>
                                    <div className="split small muted"><span>{done} of {mine.length} done</span><span>{mine.length ? Math.round((done / mine.length) * 100) : 0}%</span></div>
                                    <Progress done={done} total={mine.length} color={p.color} />
                                </Link>
                            </Reveal>
                        </li>
                    );
                })}
            </ul>
        </>
    );
}
