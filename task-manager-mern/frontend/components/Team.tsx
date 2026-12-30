'use client';

import { type FormEvent, useState } from 'react';
import { useAuth } from '@/context/Auth';
import { api } from '@/lib/api';
import { formatDue } from '@/lib/dates';
import type { ProjectDetail, Role } from '@/lib/types';
import { Icon } from './Icon';
import { Avatar, oops, toast } from './ui';

export const ROLE_HELP: Record<Role, string> = {
    owner: 'Everything, including deleting the project',
    admin: 'Edit the project and manage the team',
    member: 'Create, edit, move and delete tasks',
    viewer: 'Read and comment',
};

export function Team({ detail, onChange, onLeft }: { detail: ProjectDetail; onChange: () => Promise<void>; onLeft: () => void }) {
    const { user } = useAuth();
    const { project, members, invites } = detail;
    const manage = project.role === 'owner' || project.role === 'admin';
    const [link, setLink] = useState('');
    const [busy, setBusy] = useState(false);

    const act = async (work: () => Promise<unknown>) => {
        try {
            await work();
            await onChange();
        } catch (error) {
            oops(error);
        }
    };

    const invite = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        setBusy(true);
        await act(async () => {
            const { token } = await api.invite(project._id, { email: String(form.get('email')), role: String(form.get('role')) });
            setLink(`${window.location.origin}/invite/${token}`);
        });
        setBusy(false);
    };

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(link);
            toast('Link copied');
        } catch {
            toast('Select the link and copy it', true);
        }
    };

    return (
        <div className="cols">
            <section className="panel">
                <h2 className="panel-title">People <span className="muted">{members.length}</span></h2>
                <ul className="people">
                    {members.map((m) => (
                        <li key={m._id}>
                            <Avatar name={m.name} color={m.color} size={36} />
                            <span><strong>{m.name}{m._id === user!._id && ' (you)'}</strong><small>{[m.title, m.email].filter(Boolean).join(' · ')}</small></span>
                            {manage && (m.role !== 'owner' || project.role === 'owner') ? (
                                <select aria-label={`Role of ${m.name}`} value={m.role} onChange={(e) => act(() => api.setRole(project._id, m._id, e.target.value))}>
                                    {project.role === 'owner' && <option value="owner">Owner</option>}
                                    <option value="admin">Admin</option>
                                    <option value="member">Member</option>
                                    <option value="viewer">Viewer</option>
                                </select>
                            ) : (
                                <span className="chip">{m.role}</span>
                            )}
                            {m._id === user!._id ? (
                                <button className="btn ghost" onClick={async () => {
                                    if (!confirm(`Leave “${project.name}”?`)) return;
                                    try {
                                        await api.removeMember(project._id, m._id);
                                        onLeft();
                                    } catch (error) {
                                        oops(error);
                                    }
                                }}>Leave</button>
                            ) : manage ? (
                                <button className="icon-btn small" aria-label={`Remove ${m.name}`} onClick={() => confirm(`Remove ${m.name} from this project?`) && act(() => api.removeMember(project._id, m._id))}><Icon name="close" size={15} /></button>
                            ) : <span />}
                        </li>
                    ))}
                </ul>
                <dl className="roles">
                    {(Object.keys(ROLE_HELP) as Role[]).map((r) => <div key={r}><dt>{r}</dt><dd>{ROLE_HELP[r]}</dd></div>)}
                </dl>
            </section>

            {manage ? (
                <section className="panel">
                    <h2 className="panel-title">Invite someone</h2>
                    <p className="muted small">You get a private link to send them yourself. TaskFlow does not send email. The link works only for the address you enter, once, for 7 days.</p>
                    <form onSubmit={invite} className="form">
                        <label>Their email (only this account can use the link)<input name="email" type="email" required maxLength={120} /></label>
                        <label>Role
                            <select name="role" defaultValue="member">
                                <option value="admin">Admin</option>
                                <option value="member">Member</option>
                                <option value="viewer">Viewer</option>
                            </select>
                        </label>
                        <button className="btn primary" disabled={busy}><Icon name="link" size={15} /> Create invite link</button>
                    </form>
                    {link && (
                        <div className="invite-link">
                            <input readOnly aria-label="Invite link" value={link} onFocus={(e) => e.target.select()} />
                            <button className="btn" onClick={copy}>Copy</button>
                        </div>
                    )}
                    {invites.length > 0 && (
                        <>
                            <h3>Waiting to be used</h3>
                            <ul className="pending">
                                {invites.map((i) => (
                                    <li key={i._id}>
                                        <span>{i.email || 'Anyone with the link'} <small className="muted">{i.role}, until {formatDue(i.expiresAt.slice(0, 10))}</small></span>
                                        <button className="btn ghost" onClick={() => act(() => api.revokeInvite(project._id, i._id))}>Withdraw</button>
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                </section>
            ) : (
                <section className="panel"><h2 className="panel-title">Invitations</h2><p className="muted">Ask an owner or admin to invite people.</p></section>
            )}
        </div>
    );
}
