'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ProjectCard } from '@/components/ProjectCard';
import { TaskRow } from '@/components/TaskList';
import { Icon } from '@/components/Icon';
import { Avatar, CountUp, Empty, oops, Reveal, Ring, Spinner } from '@/components/ui';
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
    const recovery = !user!.hasRecoveryCode && (
        <p className="note">No email is sent, so make a recovery code now in case you forget your password. <Link href="/settings" className="link">Create one in Settings</Link></p>
    );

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
                {recovery}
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
    const done = tasks.length - open.length;
    const mineOpen = open.filter((t) => t.assignee === user!._id).length;

    return (
        <>
            {recovery}
            <div className="welcome">
                <div>
                    <p className="eyebrow">{date}</p>
                    <h1>Hello, {first}</h1>
                    <p>
                        {mineOpen ? `${mineOpen} open ${mineOpen === 1 ? 'task is' : 'tasks are'} assigned to you` : 'Nothing is assigned to you right now'}
                        {overdue ? ` and ${overdue} across your projects ${overdue === 1 ? 'is' : 'are'} overdue.` : '. Nothing is overdue.'}
                    </p>
                </div>
                <span className="welcome-cards" aria-hidden="true"><i /><i /><i /></span>
                <div className="welcome-side">
                    <Ring done={done} total={tasks.length} size={96} />
                    <button className="btn" onClick={newProject}><Icon name="plus" size={16} /> New project</button>
                </div>
            </div>

            <dl className="stats">
                <Link href="/tasks"><dt>Open tasks<span><Icon name="tasks" /></span></dt><dd><CountUp value={open.length} /></dd></Link>
                <Link href="/tasks" className={overdue ? 'late' : ''}><dt>Overdue<span><Icon name="bell" /></span></dt><dd><CountUp value={overdue} /></dd></Link>
                <Link href="/calendar"><dt>Due in 7 days<span><Icon name="calendar" /></span></dt><dd><CountUp value={week} /></dd></Link>
                <Link href="/insights"><dt>Finished this week<span><Icon name="check" /></span></dt><dd><CountUp value={finished} /></dd></Link>
            </dl>

            {tasks.length > 0 && (
                <Reveal>
                    <section className="panel flush" aria-label="Workload">
                        <h2 className="panel-title">Where the work is <Link href="/insights">Who is doing it</Link></h2>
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
                                    <Avatar name={a.who} color={a.color} size={28} />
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
                {projects.map((p, i) => (
                    <li key={p._id}>
                        <Reveal delay={i * 60}>
                            <ProjectCard project={p} tasks={tasks.filter((t) => t.project === p._id)} />
                        </Reveal>
                    </li>
                ))}
            </ul>
        </>
    );
}
