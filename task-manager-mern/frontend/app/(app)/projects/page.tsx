'use client';

import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { ProjectCard } from '@/components/ProjectCard';
import { Empty, Reveal, Spinner } from '@/components/ui';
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
                <div role="group" aria-label="Show" className="segmented">
                    <button aria-pressed={!archived} onClick={() => setArchived(false)}>Active</button>
                    <button aria-pressed={archived} onClick={() => setArchived(true)}>Archived</button>
                </div>
                <input type="search" aria-label="Search projects" placeholder="Search projects" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            {!shown.length ? (
                <Empty title={search ? 'No project matches that search.' : archived ? 'No archived projects' : 'No projects yet'} />
            ) : (
                <ul className="project-grid">
                    {shown.map((p, i) => (
                        <li key={p._id}>
                            <Reveal delay={i * 50}>
                                <ProjectCard project={p} tasks={data.tasks.filter((t) => t.project === p._id)} />
                            </Reveal>
                        </li>
                    ))}
                    {!archived && !search && (
                        <li>
                            <button className="new-card" onClick={newProject}><Icon name="plus" size={24} />New project</button>
                        </li>
                    )}
                </ul>
            )}
        </>
    );
}
