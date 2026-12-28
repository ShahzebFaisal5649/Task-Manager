'use client';

import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { oops } from '@/components/ui';
import { api } from '@/lib/api';
import type { Overview, Task } from '@/lib/types';

interface Workspace {
    data: Overview | null;
    reload: () => Promise<void>;
    /** Changes whenever anything was saved here, so open screens fetch again. */
    stamp: number;
    openTask: (id: string) => void;
    newTask: (projectId?: string) => void;
    newProject: () => void;
}

const WorkspaceContext = createContext<Workspace | null>(null);

export function useWorkspace() {
    const value = useContext(WorkspaceContext);
    if (!value) throw new Error('useWorkspace must be used within WorkspaceProvider');
    return value;
}

export function WorkspaceProvider({
    children,
    openTask,
    newTask,
    newProject,
}: Pick<Workspace, 'openTask' | 'newTask' | 'newProject'> & { children: ReactNode }) {
    const [data, setData] = useState<Overview | null>(null);
    const [stamp, setStamp] = useState(0);
    const latest = useRef(0);
    const seen = useRef('');

    const fetchOverview = useCallback(async () => {
        const request = ++latest.current;
        try {
            const next = await api.overview();
            const text = JSON.stringify(next);
            if (request === latest.current && text !== seen.current) {
                seen.current = text;
                setData(next);
            }
        } catch (error) {
            if ((error as { status?: number }).status === 401) window.location.assign('/login');
            else oops(error);
        }
    }, []);

    const reload = useCallback(async () => {
        setStamp((n) => n + 1);
        await fetchOverview();
    }, [fetchOverview]);

    useEffect(() => {
        const refresh = () => void fetchOverview();
        const first = setTimeout(refresh, 0);
        const every = setInterval(() => !document.hidden && refresh(), 30_000);
        window.addEventListener('focus', refresh);
        return () => {
            clearTimeout(first);
            clearInterval(every);
            window.removeEventListener('focus', refresh);
        };
    }, [fetchOverview]);

    return <WorkspaceContext.Provider value={{ data, reload, stamp, openTask, newTask, newProject }}>{children}</WorkspaceContext.Provider>;
}

/** Tasks that still count: archived projects are kept out of the day-to-day screens. */
export function liveTasks(data: Overview): Task[] {
    const archived = new Set(data.projects.filter((p) => p.archived).map((p) => p._id));
    return data.tasks.filter((t) => !archived.has(t.project));
}
