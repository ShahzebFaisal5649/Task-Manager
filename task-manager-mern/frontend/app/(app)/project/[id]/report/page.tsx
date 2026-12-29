'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Empty, oops, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDue, localToday } from '@/lib/dates';
import { statusReport } from '@/lib/report';
import type { ProjectDetail, Task } from '@/lib/types';

export default function Report() {
    const { id } = useParams<{ id: string }>();
    const [detail, setDetail] = useState<ProjectDetail | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        api.project(id).then(setDetail).catch((error) => {
            setFailed(true);
            oops(error);
        });
    }, [id]);

    if (failed) return <Empty title="This report could not be loaded"><Link href="/projects" className="btn">Back to projects</Link></Empty>;
    if (!detail) return <Spinner />;

    const { project, tasks, members } = detail;
    const today = localToday();
    const report = statusReport(tasks, members, today);
    const list = (title: string, items: Task[], empty: string) => (
        <section className="panel">
            <h2 className="panel-title">{title} ({items.length})</h2>
            {items.length ? (
                <ul>
                    {items.map((t) => (
                        <li key={t._id}>
                            <span>{project.key}-{t.number} {t.title}</span>
                            <span className="muted small">
                                {members.find((m) => m._id === t.assignee)?.name ?? 'Nobody'}{t.dueDate ? `, due ${formatDue(t.dueDate)}` : ''}
                            </span>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="muted small">{empty}</p>
            )}
        </section>
    );

    return (
        <div className="report">
            <div className="page-head">
                <div>
                    <p className="eyebrow"><Link href={`/project/${id}`}>Back to {project.name}</Link></p>
                    <h1>{project.name}: status report</h1>
                    <p className="muted">As of {today}</p>
                </div>
                <button className="btn primary no-print" onClick={() => window.print()}>Print or save as PDF</button>
            </div>
            <dl className="panel report-counts">
                <div><dt>Open</dt><dd>{report.open}</dd></div>
                <div><dt>Finished, last 7 days</dt><dd>{report.finished.length}</dd></div>
                <div><dt>Overdue</dt><dd>{report.overdue.length}</dd></div>
                <div><dt>Due in the next 7 days</dt><dd>{report.coming.length}</dd></div>
            </dl>
            {list('Overdue', report.overdue, 'Nothing is late.')}
            {list('Due in the next 7 days', report.coming, 'Nothing is due this week.')}
            {list('Waiting for review', report.review, 'Nothing is waiting for review.')}
            {list('Finished in the last 7 days', report.finished, 'Nothing was finished in the last 7 days.')}
            <section className="panel">
                <h2 className="panel-title">Open tasks by person</h2>
                <div className="table-scroll">
                    <table>
                        <thead><tr><th>Person</th><th>Open</th><th>Overdue</th></tr></thead>
                        <tbody>{report.people.map((p) => <tr key={p.name}><td>{p.name}</td><td>{p.open}</td><td>{p.overdue}</td></tr>)}</tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}
