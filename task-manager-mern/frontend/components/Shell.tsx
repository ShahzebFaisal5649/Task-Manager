'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/context/Auth';
import { useWorkspace, WorkspaceProvider } from '@/context/Workspace';
import { api } from '@/lib/api';
import type { TaskDraft } from '@/lib/types';
import { EMPTY_DRAFT, NewTask, ProjectFields } from './Forms';
import { Icon } from './Icon';
import { TaskDrawer } from './TaskDrawer';
import { Avatar, LogoMark, Modal, setTheme, Spinner, toast, useTheme } from './ui';

const NAV = [
    ['/dashboard', 'Home', 'home'],
    ['/tasks', 'My tasks', 'check'],
    ['/projects', 'Projects', 'board'],
    ['/calendar', 'Calendar', 'calendar'],
    ['/insights', 'Insights', 'chart'],
    ['/notifications', 'Notifications', 'bell'],
    ['/settings', 'Settings', 'settings'],
] as const;

export function Shell({ children }: { children: ReactNode }) {
    const { user, loading } = useAuth();
    const router = useRouter();
    const [task, setTask] = useState<string | null>(null);
    const [draft, setDraft] = useState<{ projectId?: string; initial: TaskDraft } | null>(null);
    const [project, setProject] = useState(false);

    useEffect(() => {
        if (!loading && !user) router.replace('/login');
    }, [loading, user, router]);

    const closeTask = useCallback(() => setTask(null), []);
    const newTask = useCallback((projectId?: string, initial: TaskDraft = EMPTY_DRAFT) => setDraft({ projectId, initial }), []);
    const newProject = useCallback(() => setProject(true), []);

    if (!user) return <Spinner label="Opening your workspace" />;

    return (
        <WorkspaceProvider openTask={setTask} newTask={newTask} newProject={newProject}>
            <Frame>{children}</Frame>
            <Dialogs
                task={task}
                closeTask={closeTask}
                draft={draft}
                closeDraft={() => setDraft(null)}
                project={project}
                closeProject={() => setProject(false)}
            />
        </WorkspaceProvider>
    );
}

function Dialogs({
    task,
    closeTask,
    draft,
    closeDraft,
    project,
    closeProject,
}: {
    task: string | null;
    closeTask: () => void;
    draft: { projectId?: string; initial: TaskDraft } | null;
    closeDraft: () => void;
    project: boolean;
    closeProject: () => void;
}) {
    const { data, reload } = useWorkspace();
    const router = useRouter();
    return (
        <>
            {task && <TaskDrawer key={task} id={task} onClose={closeTask} />}
            {draft && data && (
                <NewTask
                    projects={data.projects}
                    projectId={draft.projectId}
                    initial={draft.initial}
                    onClose={closeDraft}
                    onSaved={() => {
                        closeDraft();
                        toast('Task created');
                        void reload();
                    }}
                />
            )}
            {project && (
                <Modal title="New project" onClose={closeProject}>
                    <ProjectFields
                        action="Create project"
                        onSave={async (input) => {
                            const made = await api.createProject(input);
                            closeProject();
                            await reload();
                            router.push(`/project/${made._id}`);
                        }}
                    />
                </Modal>
            )}
        </>
    );
}

function Frame({ children }: { children: ReactNode }) {
    const { user, logout } = useAuth();
    const { data, newTask, newProject } = useWorkspace();
    const path = usePathname();
    const theme = useTheme();
    const [menu, setMenu] = useState(false);
    const [palette, setPalette] = useState(false);
    const [seenPath, setSeenPath] = useState(path);
    if (seenPath !== path) {
        setSeenPath(path);
        setMenu(false);
    }

    useEffect(() => {
        const keys = (e: globalThis.KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setPalette((open) => !open);
            }
        };
        window.addEventListener('keydown', keys);
        return () => window.removeEventListener('keydown', keys);
    }, []);

    const unread = data?.unread ?? 0;
    const here = (href: string) => path === href || (href === '/projects' && path.startsWith('/project/'));
    const addTask = () => newTask(path.startsWith('/project/') ? path.split('/')[2] : undefined);

    return (
        <div className="shell">
            <a href="#main" className="skip">Skip to content</a>
            <aside className={menu ? 'side open' : 'side'}>
                <Link href="/dashboard" className="brand"><LogoMark /> TaskFlow</Link>
                <nav aria-label="Main">
                    {NAV.map(([href, label, icon]) => (
                        <Link key={href} href={href} aria-current={here(href) ? 'page' : undefined}>
                            <Icon name={icon} /> {label}
                            {href === '/notifications' && unread > 0 && <b>{unread}</b>}
                        </Link>
                    ))}
                </nav>
                <div className="side-projects">
                    <div className="split">
                        <h2>Projects</h2>
                        <button className="icon-btn small" onClick={newProject} aria-label="New project"><Icon name="plus" size={15} /></button>
                    </div>
                    {data?.projects.filter((p) => !p.archived).slice(0, 8).map((p) => (
                        <Link key={p._id} href={`/project/${p._id}`} aria-current={path === `/project/${p._id}` ? 'page' : undefined}>
                            <i style={{ background: p.color }} />
                            <span>{p.name}</span>
                        </Link>
                    ))}
                </div>
                <div className="me">
                    <Avatar name={user!.name} color={user!.color} size={32} />
                    <span><strong>{user!.name}</strong><small>{user!.email}</small></span>
                    <button className="icon-btn" onClick={logout} aria-label="Sign out" title="Sign out"><Icon name="out" /></button>
                </div>
            </aside>
            {menu && <button className="scrim" aria-label="Close menu" onClick={() => setMenu(false)} />}

            <div className="main">
                <header className="top">
                    <Link href="/dashboard" className="brand"><LogoMark size={28} /> TaskFlow</Link>
                    <button className="search-btn" onClick={() => setPalette(true)} aria-label="Search tasks and projects">
                        <Icon name="search" size={16} /> <span>Search tasks and projects</span> <kbd>Ctrl K</kbd>
                    </button>
                    <button className="icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}>
                        <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
                    </button>
                    <Link href="/notifications" className="icon-btn bell" aria-label={`Notifications, ${unread} unread`}>
                        <Icon name="bell" />
                        {unread > 0 && <b />}
                    </Link>
                    <button className="btn primary new-task" onClick={addTask}>
                        <Icon name="plus" size={16} /> New task
                    </button>
                </header>
                <main id="main" key={path} className="page">{children}</main>
            </div>
            <nav className="tabbar" aria-label="Quick">
                <Link href="/dashboard" aria-current={here('/dashboard') ? 'page' : undefined}><Icon name="home" size={21} />Home</Link>
                <Link href="/tasks" aria-current={here('/tasks') ? 'page' : undefined}><Icon name="check" size={21} />Tasks</Link>
                <button className="fab" onClick={addTask} aria-label="New task"><Icon name="plus" size={24} /></button>
                <Link href="/projects" aria-current={here('/projects') ? 'page' : undefined}><Icon name="board" size={21} />Projects</Link>
                <button onClick={() => setMenu(true)} aria-label="Open menu"><Icon name="menu" size={21} />More</button>
            </nav>
            {palette && <Palette onClose={() => setPalette(false)} />}
        </div>
    );
}

function Palette({ onClose }: { onClose: () => void }) {
    const { data, openTask, newTask, newProject } = useWorkspace();
    const router = useRouter();
    const theme = useTheme();
    const [query, setQuery] = useState('');
    const [at, setAt] = useState(0);
    const q = query.trim().toLowerCase();

    const actions: { kind: string; label: string; run: () => void }[] = [
        { kind: 'Action', label: 'New task', run: () => newTask() },
        { kind: 'Action', label: 'New project', run: newProject },
        { kind: 'Action', label: `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`, run: () => setTheme(theme === 'dark' ? 'light' : 'dark') },
        ...NAV.map(([href, label]) => ({ kind: 'Go to', label, run: () => router.push(href) })),
        ...(data?.projects ?? []).map((p) => ({ kind: 'Project', label: p.name, run: () => router.push(`/project/${p._id}`) })),
        ...(q ? data?.tasks ?? [] : []).map((t) => {
            const p = data!.projects.find((x) => x._id === t.project);
            return { kind: 'Task', label: `${p?.key}-${t.number} ${t.title}`, run: () => openTask(t._id) };
        }),
    ];
    const found = actions.filter((a) => a.label.toLowerCase().includes(q)).slice(0, 10);

    const choose = (index: number) => {
        const item = found[index];
        if (!item) return;
        onClose();
        item.run();
    };
    const keys = (e: KeyboardEvent) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setAt((n) => (n + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % Math.max(1, found.length));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            choose(at);
        }
    };

    return (
        <Modal title="Search" onClose={onClose}>
            <input autoFocus aria-label="Search" placeholder="Type a task, a project or a command" value={query} onChange={(e) => { setQuery(e.target.value); setAt(0); }} onKeyDown={keys} />
            <ul className="results">
                {found.map((item, i) => (
                    <li key={`${item.kind}-${item.label}-${i}`}>
                        <button className={i === at ? 'on' : ''} onClick={() => choose(i)} onMouseEnter={() => setAt(i)}>
                            <span>{item.label}</span>
                            <small>{item.kind}</small>
                        </button>
                    </li>
                ))}
                {!found.length && <li className="muted pad">Nothing matches.</li>}
            </ul>
        </Modal>
    );
}
