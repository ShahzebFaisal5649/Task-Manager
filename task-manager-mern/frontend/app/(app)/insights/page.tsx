'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import { Avatar, CountUp, Empty, Reveal, Spinner } from '@/components/ui';
import { liveTasks, useWorkspace } from '@/context/Workspace';
import { PRIORITY_COLOR } from '@/lib/colors';
import { addDays, formatDue, localToday, weekStart } from '@/lib/dates';
import { PRIORITIES, STATUS_LABEL, STATUSES, type Task } from '@/lib/types';

const PeopleWeeks = dynamic(() => import('@/three/PeopleWeeks'), { ssr: false, loading: () => <Spinner label="Loading the 3D view" /> });

const localDay = (iso: string) => localToday(new Date(iso));

export default function Insights() {
    const { data } = useWorkspace();
    const [projectId, setProject] = useState('');
    if (!data) return <Spinner />;

    const tasks = liveTasks(data).filter((t) => !projectId || t.project === projectId);
    const today = localToday();
    const weeks = Array.from({ length: 8 }, (_, i) => addDays(weekStart(today), (i - 7) * 7));
    const perWeek = (at: (t: Task) => string | null) =>
        weeks.map((start) => tasks.filter((t) => {
            const stamp = at(t);
            return stamp && localDay(stamp) >= start && localDay(stamp) < addDays(start, 7);
        }).length);
    const made = perWeek((t) => t.createdAt);
    const closed = perWeek((t) => t.completedAt);
    const peak = Math.max(1, ...made, ...closed);

    const done = tasks.filter((t) => t.status === 'done');
    const open = tasks.filter((t) => t.status !== 'done');
    const dated = done.filter((t) => t.dueDate && t.completedAt);
    const onTime = dated.filter((t) => localDay(t.completedAt!) <= t.dueDate!).length;
    const age = done.filter((t) => t.completedAt).map((t) => (Date.parse(t.completedAt!) - Date.parse(t.createdAt)) / 86_400_000);
    const average = age.length ? age.reduce((a, b) => a + b, 0) / age.length : 0;
    const people = new Map(data.projects.filter((p) => !projectId || p._id === projectId).flatMap((p) => p.members).map((m) => [m._id, m]));
    const load = [...people.values()]
        .map((m) => ({ ...m, open: open.filter((t) => t.assignee === m._id).length }))
        .sort((a, b) => b.open - a.open);
    const nobody = open.filter((t) => !t.assignee).length;
    const most = Math.max(1, nobody, ...load.map((l) => l.open));

    return (
        <>
            <div className="page-head">
                <div><p className="eyebrow">Worked out from your own tasks</p><h1>Insights</h1></div>
                <select aria-label="Project" value={projectId} onChange={(e) => setProject(e.target.value)}>
                    <option value="">All active projects</option>
                    {data.projects.filter((p) => !p.archived).map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
                </select>
            </div>
            {!tasks.length ? (
                <Empty title="No figures yet"><p>Add some tasks and finish a few: the charts fill in from there.</p></Empty>
            ) : (
                <>
                    <dl className="stats">
                        <div><dt>Complete</dt><dd><CountUp value={Math.round((done.length / tasks.length) * 100)} suffix="%" /></dd></div>
                        <div><dt>Finished on time</dt><dd>{dated.length ? <CountUp value={Math.round((onTime / dated.length) * 100)} suffix="%" /> : '—'}</dd></div>
                        <div><dt>Average days to finish</dt><dd>{age.length ? average.toFixed(1) : '—'}</dd></div>
                        <div><dt>Open with nobody on it</dt><dd><CountUp value={nobody} /></dd></div>
                    </dl>
                    <Reveal>
                        <section className="panel flush">
                            <h2 className="panel-title">Who is due what, and when</h2>
                            <PeopleWeeks key={projectId} tasks={tasks} members={[...people.values()]} projects={data.projects} />
                        </section>
                    </Reveal>
                    <Reveal>
                        <section className="panel">
                            <h2 className="panel-title">Added and finished, last 8 weeks <span className="legend"><span><i className="made" />added</span><span><i className="closed" />finished</span></span></h2>
                            <div className="bars" role="img" aria-label={weeks.map((w, i) => `week of ${formatDue(w)}: ${made[i]} added, ${closed[i]} finished`).join('; ')}>
                                {weeks.map((week, i) => (
                                    <div key={week}>
                                        <span>
                                            <i className="made" style={{ height: `${(made[i] / peak) * 100}%` }}>{made[i] > 0 && <b>{made[i]}</b>}</i>
                                            <i className="closed" style={{ height: `${(closed[i] / peak) * 100}%` }}>{closed[i] > 0 && <b>{closed[i]}</b>}</i>
                                        </span>
                                        <small>{formatDue(week)}</small>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </Reveal>
                    <div className="cols">
                        <Reveal>
                            <section className="panel">
                                <h2 className="panel-title">By stage</h2>
                                <div className="stacked">
                                    {STATUSES.map((s) => <i key={s} className={`seg-${s}`} style={{ flexGrow: tasks.filter((t) => t.status === s).length }} />)}
                                </div>
                                <ul className="keys">
                                    {STATUSES.map((s) => <li key={s}><i className={`seg-${s}`} />{STATUS_LABEL[s]}<b>{tasks.filter((t) => t.status === s).length}</b></li>)}
                                </ul>
                                <h3>Open work by priority</h3>
                                <ul className="meters">
                                    {[...PRIORITIES].reverse().map((p) => {
                                        const n = open.filter((t) => t.priority === p).length;
                                        return <li key={p}><span>{p}</span><div><i style={{ width: `${(n / Math.max(1, open.length)) * 100}%`, background: PRIORITY_COLOR[p] }} /></div><b>{n}</b></li>;
                                    })}
                                </ul>
                            </section>
                        </Reveal>
                        <Reveal delay={80}>
                            <section className="panel">
                                <h2 className="panel-title">Open tasks per person</h2>
                                <ul className="meters people-meters">
                                    {load.map((m) => (
                                        <li key={m._id}>
                                            <span><Avatar name={m.name} color={m.color} size={24} />{m.name}</span>
                                            <div><i style={{ width: `${(m.open / most) * 100}%`, background: m.color }} /></div>
                                            <b>{m.open}</b>
                                        </li>
                                    ))}
                                    <li><span>Unassigned</span><div><i style={{ width: `${(nobody / most) * 100}%` }} /></div><b>{nobody}</b></li>
                                </ul>
                            </section>
                        </Reveal>
                    </div>
                </>
            )}
        </>
    );
}
