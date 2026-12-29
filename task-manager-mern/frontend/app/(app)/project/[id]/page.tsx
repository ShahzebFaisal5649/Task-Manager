'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Board } from '@/components/Board';
import { EMPTY_DRAFT, NewTask, ProjectFields } from '@/components/Forms';
import { Icon } from '@/components/Icon';
import { ImportTasks } from '@/components/ImportTasks';
import { SmartAdd } from '@/components/SmartAdd';
import { Agenda } from '@/components/TaskList';
import { Team } from '@/components/Team';
import { Avatar, Empty, oops, Progress, Spinner, toast } from '@/components/ui';
import { useWorkspace } from '@/context/Workspace';
import { api } from '@/lib/api';
import { moveTask } from '@/lib/board';
import { downloadCsv } from '@/lib/csv';
import { ago, localToday } from '@/lib/dates';
import { type Filters, isFiltering, matches, NO_FILTERS } from '@/lib/filter';
import type { ProjectDetail, Status, TaskDraft } from '@/lib/types';

// Loaded only when the tab is opened, so the board does not pay for three.js.
const ProjectStacks = dynamic(() => import('@/three/ProjectStacks'), { ssr: false, loading: () => <Spinner label="Loading the 3D view" /> });

const TABS = [['board', 'Board'], ['3d', '3D view'], ['due', 'By due date'], ['activity', 'Activity'], ['team', 'Team'], ['settings', 'Settings']] as const;
type Tab = (typeof TABS)[number][0];

export default function ProjectPage() {
    const { id } = useParams<{ id: string }>();
    const search = useSearchParams();
    const router = useRouter();
    const { stamp, openTask, reload } = useWorkspace();
    const [detail, setDetail] = useState<ProjectDetail | null>(null);
    const [missing, setMissing] = useState(false);
    const [tab, setTab] = useState<Tab>(() => TABS.find(([key]) => key === search.get('tab'))?.[0] ?? 'board');
    const [filters, setFilters] = useState<Filters>(NO_FILTERS);
    const [mineOnly, setMineOnly] = useState('');
    const [drafting, setDrafting] = useState<TaskDraft | null>(null);
    const [live, setLive] = useState(true);
    const [importing, setImporting] = useState(false);
    const [showFilters, setShowFilters] = useState(false);
    const busy = useRef(false);
    const latest = useRef(0);
    const version = useRef(-1);

    const load = useCallback(async () => {
        const request = ++latest.current;
        try {
            const next = await api.project(id);
            // Ignore answers that are out of date, or that would disturb a drag in progress.
            if (request !== latest.current || busy.current) return;
            version.current = next.project.version;
            setDetail(next);
            setMissing(false);
        } catch (error) {
            if ((error as { status?: number }).status === 404) setMissing(true);
            else oops(error);
        }
    }, [id]);

    useEffect(() => {
        const first = setTimeout(load, 0);
        return () => clearTimeout(first);
    }, [load, stamp]);

    // Changes made by other people: ask for the board's version number, fetch only when it moved.
    useEffect(() => {
        const every = setInterval(async () => {
            if (document.hidden || busy.current) return;
            try {
                const next = await api.version(id);
                setLive(true);
                if (next.version !== version.current) await load();
            } catch (error) {
                if ((error as { status?: number }).status === 404) setMissing(true);
                else setLive(false);
            }
        }, 4000);
        return () => clearInterval(every);
    }, [id, load]);

    const linked = search.get('task');
    useEffect(() => {
        if (!linked) return;
        openTask(linked);
        window.history.replaceState(null, '', `/project/${id}`);
    }, [linked, id, openTask]);

    if (missing) {
        return (
            <Empty title="Project not found">
                <p>It may have been deleted, or you are no longer part of it.</p>
                <Link href="/projects" className="btn">Back to projects</Link>
            </Empty>
        );
    }
    if (!detail) return <Spinner />;

    const { project, tasks, members, activity } = detail;
    const readOnly = project.role === 'viewer';
    const manage = project.role === 'owner' || project.role === 'admin';
    const filtering = isFiltering(filters) || Boolean(mineOnly);
    const visible = filtering ? new Set(tasks.filter((t) => matches(t, filters) && (!mineOnly || t.assignee === mineOnly)).map((t) => t._id)) : undefined;
    const tags = [...new Set(tasks.flatMap((t) => t.tags))].sort();
    const done = tasks.filter((t) => t.status === 'done').length;
    const setFilter = (patch: Partial<Filters>) => setFilters((current) => ({ ...current, ...patch }));

    const refresh = async () => {
        await reload();
        await load();
    };

    const move = async (taskId: string, status: Status, index: number) => {
        busy.current = true;
        latest.current += 1;
        setDetail((d) => d && { ...d, tasks: moveTask(d.tasks, taskId, status, index) });
        try {
            await api.moveTask(id, taskId, status, index);
        } catch (error) {
            oops(error);
        } finally {
            busy.current = false;
            await refresh();
        }
    };

    return (
        <>
            <p className="eyebrow"><Link href="/projects">Projects</Link> / {project.key}{project.archived && ' · archived'}</p>
            <div className="project-head">
                <div className="project-top">
                    <div className="project-name">
                        <i style={{ background: project.color }} aria-hidden="true">{project.key}</i>
                        <div>
                            <h1>{project.name}</h1>
                            {project.description && <p className="muted">{project.description}</p>}
                        </div>
                    </div>
                    <div className="head-side">
                        <button className="faces" onClick={() => setTab('team')} aria-label="Show the team">
                            {members.slice(0, 5).map((m) => <Avatar key={m._id} name={m.name} color={m.color} size={34} />)}
                        </button>
                        <span className="chip" title="Changes made by others appear here by themselves"><i className={live ? 'dot ok' : 'dot'} />{live ? 'Live' : 'Reconnecting'}</span>
                        <Link className="btn" href={`/project/${id}/report`}><Icon name="chart" size={15} /> Report</Link>
                        {!readOnly && <button className="btn" onClick={() => setImporting(true)}>Import CSV</button>}
                        <button className="btn" disabled={!tasks.length} onClick={() => downloadCsv(project.name, tasks, members)}><Icon name="download" size={15} /> Export CSV</button>
                    </div>
                </div>
                <div className="project-counts">
                    <span><b>{tasks.length - done}</b> open</span>
                    <span><b>{done}</b> done</span>
                    <span><b>{tasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < localToday()).length}</b> overdue</span>
                    <Progress done={done} total={tasks.length} color={project.color} />
                </div>
            </div>

            <div role="tablist" aria-label="Project views" className="tabs wide-tabs">
                {TABS.filter(([key]) => key !== 'settings' || manage).map(([key, label]) => (
                    <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>
                ))}
            </div>

            {(tab === 'board' || tab === '3d' || tab === 'due') && (
                <>
                    {!readOnly && <SmartAdd projectId={id} onAdded={refresh} onEdit={setDrafting} />}
                    {readOnly && <p className="note">You are a viewer here: open any task to read it and comment.</p>}
                    <div className="toolbar">
                        <input type="search" aria-label="Search tasks" placeholder="Search this board" value={filters.query} onChange={(e) => setFilter({ query: e.target.value })} />
                        <button type="button" className="btn filter-toggle" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)}><Icon name="settings" size={15} /> Filters</button>
                        <div className={showFilters ? 'filters open' : 'filters'}>
                        <select aria-label="Person" value={mineOnly} onChange={(e) => setMineOnly(e.target.value)}>
                            <option value="">Anyone</option>
                            {members.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}
                        </select>
                        <select aria-label="Priority" value={filters.priority} onChange={(e) => setFilter({ priority: e.target.value as Filters['priority'] })}>
                            <option value="">Any priority</option>
                            <option value="high">High</option>
                            <option value="medium">Medium</option>
                            <option value="low">Low</option>
                        </select>
                        <select aria-label="Tag" value={filters.tag} onChange={(e) => setFilter({ tag: e.target.value })}>
                            <option value="">Any tag</option>
                            {tags.map((tag) => <option key={tag} value={tag}>#{tag}</option>)}
                        </select>
                        <select aria-label="Due" value={filters.due} onChange={(e) => setFilter({ due: e.target.value as Filters['due'] })}>
                            <option value="">Any date</option>
                            <option value="overdue">Overdue</option>
                            <option value="week">Next 7 days</option>
                        </select>
                        </div>
                        {visible && <button className="btn ghost" onClick={() => { setFilters(NO_FILTERS); setMineOnly(''); }}>Clear ({visible.size} of {tasks.length})</button>}
                    </div>
                    {tab === '3d' ? (
                        <ProjectStacks tasks={visible ? tasks.filter((t) => visible.has(t._id)) : tasks} code={project.key} onOpen={(t) => openTask(t._id)} />
                    ) : tab === 'due' ? (
                        <Agenda tasks={visible ? tasks.filter((t) => visible.has(t._id)) : tasks} projects={[{ ...project, members }]} />
                    ) : (
                        <Board
                            tasks={tasks}
                            code={project.key}
                            members={members}
                            readOnly={readOnly}
                            visible={visible}
                            onMove={move}
                            onOpen={(t) => openTask(t._id)}
                            onAdd={(status) => setDrafting({ ...EMPTY_DRAFT, status })}
                            onDragging={(dragging) => {
                                busy.current = dragging;
                            }}
                        />
                    )}
                </>
            )}

            {tab === 'activity' && (
                <section className="panel">
                    <ul className="feed">
                        {activity.map((a) => (
                            <li key={a._id}>
                                <Avatar name={a.who} color={a.color} size={28} />
                                <span>
                                    <strong>{a.who}</strong> {a.task ? <button onClick={() => openTask(a.task!)}>{a.text}</button> : a.text}
                                    <small>{ago(a.at)}</small>
                                </span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {tab === 'team' && <Team detail={detail} onChange={refresh} onLeft={async () => { await reload(); router.push('/projects'); }} />}

            {tab === 'settings' && manage && (
                <div className="cols">
                    <section className="panel">
                        <h2 className="panel-title">Details</h2>
                        <ProjectFields
                            initial={project}
                            action="Save changes"
                            onSave={async (input) => {
                                await api.updateProject(id, input);
                                await refresh();
                                toast('Project saved');
                            }}
                        />
                    </section>
                    <section className="panel">
                        <h2 className="panel-title">Archive and delete</h2>
                        <p className="muted small">An archived project leaves your lists, calendar and figures but keeps its tasks.</p>
                        <button className="btn" onClick={() => api.updateProject(id, { archived: !project.archived }).then(refresh).catch(oops)}>
                            {project.archived ? 'Restore project' : 'Archive project'}
                        </button>
                        {project.role === 'owner' && (
                            <>
                                <p className="muted small">Deleting removes the board, its tasks and comments for everyone. It cannot be undone.</p>
                                <button className="btn danger" onClick={async () => {
                                    if (!confirm(`Delete “${project.name}” and all of its tasks?`)) return;
                                    try {
                                        await api.deleteProject(id);
                                        await reload();
                                        router.push('/projects');
                                        toast('Project deleted');
                                    } catch (error) {
                                        oops(error);
                                    }
                                }}>Delete project</button>
                            </>
                        )}
                    </section>
                </div>
            )}

            {importing && (
                <ImportTasks
                    projectId={id}
                    onClose={() => setImporting(false)}
                    onDone={(added) => {
                        setImporting(false);
                        toast(`${added} ${added === 1 ? 'task' : 'tasks'} added`);
                        void refresh();
                    }}
                />
            )}

            {drafting && (
                <NewTask
                    projects={[{ ...project, members }]}
                    projectId={project._id}
                    initial={drafting}
                    onClose={() => setDrafting(null)}
                    onSaved={() => {
                        setDrafting(null);
                        toast('Task created');
                        void refresh();
                    }}
                />
            )}
        </>
    );
}
