'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/Icon';
import { Empty, oops, Spinner } from '@/components/ui';
import { useWorkspace } from '@/context/Workspace';
import { api } from '@/lib/api';
import { ago } from '@/lib/dates';
import type { Notice } from '@/lib/types';

export default function Notifications() {
    const { reload, data } = useWorkspace();
    const router = useRouter();
    const [list, setList] = useState<Notice[] | null>(null);

    const load = useCallback(() => api.notifications().then(setList).catch(oops), []);
    useEffect(() => void load(), [load, data?.unread]);

    const read = async (id?: string) => {
        await api.markRead(id).catch(oops);
        await load();
        await reload();
    };

    if (!list) return <Spinner />;
    return (
        <>
            <div className="page-head">
                <div><p className="eyebrow">Assignments, comments and team changes</p><h1>Notifications</h1></div>
                <button className="btn" disabled={!list.some((n) => !n.read)} onClick={() => read()}>Mark all read</button>
            </div>
            {!list.length ? (
                <Empty title="Nothing new"><p>You are told here when someone assigns you a task, comments on your work or finishes something you added.</p></Empty>
            ) : (
                <ul className="notices">
                    {list.map((n) => (
                        <li key={n._id} className={n.read ? '' : 'unread'}>
                            <button onClick={async () => { if (!n.read) await read(n._id); if (n.link) router.push(n.link); }}>
                                <i aria-hidden="true"><Icon name={/comment/i.test(n.title) ? 'comment' : /finish|done|complet/i.test(n.title) ? 'check' : /assign/i.test(n.title) ? 'tasks' : 'users'} /></i>
                                <strong>{n.title}</strong>
                                {n.body && <span>{n.body}</span>}
                                <small>{ago(n.at)}</small>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
}
