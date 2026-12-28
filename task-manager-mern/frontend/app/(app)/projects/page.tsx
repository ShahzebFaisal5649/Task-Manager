'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Avatar, Empty, Progress, Reveal, Spinner } from '@/components/ui';
import { useWorkspace } from '@/context/Workspace';

export default function Projects() {
    const { data, newProject } = useWorkspace();
    const [search, setSearch] = useState('');
    const [archived, setArchived] = useState(false);
    if (!data) return <Spinner />;

    const shown = data.projects.filter((p) => p.archived === archived && `${p.name} ${p.description}`.toLowerCase().includes(search.toLowerCase()));
    return (
        <>
            <div className="page-head">
                <div><p className="eyebrow">{data.projects.length} in total</p><h1>Projects</h1></div>
                <button className="btn primary" onClick={newProject}>New project</button>
            </div>
            <div className="toolbar">
                <div role="group" aria-label="Show" className="tabs">
                    <button aria-pressed={!archived} onClick={() => setArchived(false)}>Active</button>
                    <button aria-pressed={archived} onClick={() => setArchived(true)}>Archived</button>
                </div>
                <input type="search" aria-label="Search projects" placeholder="Search projects" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            {!shown.length ? (
                <Empty title={search ? 'No project matches that search.' : archived ? 'No archived projects' : 'No projects yet'} />
            ) : (
                <ul className="project-grid">
                    {shown.map((p, i) => {
                        const tasks = data.tasks.filter((t) => t.project === p._id);
                        const done = tasks.filter((t) => t.status === 'done').length;
                        return (
                            <li key={p._id}>
                                <Reveal delay={i * 50}>
                                    <Link href={`/project/${p._id}`} className="project-card" style={{ borderTopColor: p.color }}>
                                        <span className="code">{p.key} · your role: {p.role}</span>
                                        <h3>{p.name}</h3>
                                        <p>{p.description || 'No description'}</p>
                                        <div className="split small muted"><span>{done} of {tasks.length} done</span></div>
                                        <Progress done={done} total={tasks.length} color={p.color} />
                                        <span className="faces">{p.members.slice(0, 6).map((m) => <Avatar key={m._id} name={m.name} color={m.color} size={26} />)}</span>
                                    </Link>
                                </Reveal>
                            </li>
                        );
                    })}
                </ul>
            )}
        </>
    );
}
