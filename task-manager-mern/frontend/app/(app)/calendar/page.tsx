'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { Icon } from '@/components/Icon';
import { TaskRow } from '@/components/TaskList';
import { Spinner } from '@/components/ui';
import { liveTasks, useWorkspace } from '@/context/Workspace';
import { addDays, localToday, weekStart } from '@/lib/dates';

const DueTerrain = dynamic(() => import('@/three/DueTerrain'), { ssr: false, loading: () => <Spinner label="Loading the 3D view" /> });

export default function CalendarPage() {
    const { data, openTask } = useWorkspace();
    const today = localToday();
    const [month, setMonth] = useState(today.slice(0, 7));
    const [day, setDay] = useState(today);
    const tasks = useMemo(() => (data ? liveTasks(data) : []), [data]);
    if (!data) return <Spinner />;

    const first = weekStart(`${month}-01`);
    const days = Array.from({ length: 42 }, (_, i) => addDays(first, i));
    const title = new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const shift = (by: number) => {
        const [y, m] = month.split('-').map(Number);
        setMonth(new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7));
    };
    const choose = (date: string) => {
        setDay(date);
        setMonth(date.slice(0, 7));
    };
    const chosen = tasks.filter((t) => t.dueDate === day);
    const longDay = new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

    return (
        <>
            <div className="page-head"><div><p className="eyebrow">Deadlines across your projects</p><h1>Calendar</h1></div></div>
            <section className="panel flush"><DueTerrain tasks={tasks} selected={day} onSelect={choose} /></section>
            <div className="cols calendar-cols">
                <section className="panel">
                    <h2 className="panel-title">
                        {title}
                        <span className="month-nav">
                            <button className="icon-btn small" onClick={() => shift(-1)} aria-label="Previous month"><Icon name="left" size={15} /></button>
                            <button className="btn ghost" onClick={() => choose(today)}>Today</button>
                            <button className="icon-btn small" onClick={() => shift(1)} aria-label="Next month"><Icon name="right" size={15} /></button>
                        </span>
                    </h2>
                    <div className="month">
                        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <abbr key={d}>{d}</abbr>)}
                        {days.map((date) => {
                            const due = tasks.filter((t) => t.dueDate === date);
                            return (
                                <button
                                    key={date}
                                    className={`${date.startsWith(month) ? '' : 'outside'} ${date === today ? 'today' : ''}`}
                                    aria-pressed={date === day}
                                    aria-label={`${date}, ${due.length} due`}
                                    onClick={() => setDay(date)}
                                >
                                    <span>{Number(date.slice(8))}</span>
                                    {due.slice(0, 3).map((t) => (
                                        <em key={t._id} className={t.status === 'done' ? 'done' : date < today ? 'late' : ''}>{t.title}</em>
                                    ))}
                                    {due.length > 3 && <small>+{due.length - 3}</small>}
                                    {due.length > 0 && <b>{due.length}</b>}
                                </button>
                            );
                        })}
                    </div>
                </section>
                <section className="panel">
                    <h2 className="panel-title">{longDay}</h2>
                    {chosen.length ? (
                        <ul className="rows">{chosen.map((t) => <TaskRow key={t._id} task={t} project={data.projects.find((p) => p._id === t.project)} />)}</ul>
                    ) : (
                        <p className="muted">Nothing is due on this day.</p>
                    )}
                    {tasks.every((t) => !t.dueDate) && <button className="btn ghost" onClick={() => tasks[0] && openTask(tasks[0]._id)}>Give a task a due date to see it here</button>}
                </section>
            </div>
        </>
    );
}
