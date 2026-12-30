'use client';

import { type FormEvent, useState } from 'react';
import { Avatar, oops, setTheme, toast, useTheme } from '@/components/ui';
import { useAuth } from '@/context/Auth';
import { useWorkspace } from '@/context/Workspace';
import { api } from '@/lib/api';
import { PROJECT_COLORS } from '@/lib/colors';

export default function Settings() {
    const { user, setUser, logout } = useAuth();
    const { reload } = useWorkspace();
    const theme = useTheme();
    const [color, setColor] = useState(user!.color);
    const [code, setCode] = useState('');

    const submit = (work: (form: FormData) => Promise<void>, clear = false) => async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = e.currentTarget;
        try {
            await work(new FormData(form));
            if (clear) form.reset();
        } catch (error) {
            oops(error);
        }
    };

    const download = async () => {
        try {
            const data = await api.exportData();
            const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = 'taskflow-export.json';
            link.click();
            URL.revokeObjectURL(url);
        } catch (error) {
            oops(error);
        }
    };

    return (
        <>
            <div className="page-head"><div><p className="eyebrow">Your account</p><h1>Settings</h1></div></div>
            <div className="settings">
                <section className="panel setting">
                    <header><h2><Avatar name={user!.name} color={color} size={36} /> Profile</h2><p>How your name and picture appear to the people you work with.</p></header>
                    <div>
                    <form className="form" onSubmit={submit(async (f) => {
                        setUser(await api.updateMe({ name: String(f.get('name')), title: String(f.get('title')), color }));
                        await reload();
                        toast('Profile saved');
                    })}>
                        <label>Name<input name="name" required maxLength={50} defaultValue={user!.name} /></label>
                        <label>Job title<input name="title" maxLength={60} defaultValue={user!.title} /></label>
                        <label>Email<input value={user!.email} readOnly /></label>
                        <fieldset>
                            <legend>Avatar colour</legend>
                            <div className="swatches">
                                {PROJECT_COLORS.map(([value, name]) => <button key={value} type="button" aria-label={name} aria-pressed={color === value} onClick={() => setColor(value)} style={{ background: value }} />)}
                            </div>
                        </fieldset>
                        <button className="btn primary">Save profile</button>
                    </form>
                    </div>
                </section>
                <section className="panel setting">
                    <header><h2>Password</h2><p>TaskFlow sends no email. A recovery code is the only way back in if you forget your password, so make one and keep it somewhere safe.</p></header>
                    <div>
                    <form className="form" onSubmit={submit(async (f) => {
                        await api.changePassword({ current: String(f.get('current')), next: String(f.get('next')) });
                        toast('Password changed. Other devices were signed out.');
                    }, true)}>
                        <label>Current password<input name="current" type="password" required autoComplete="current-password" /></label>
                        <label>New password<input name="next" type="password" required minLength={8} maxLength={128} autoComplete="new-password" /></label>
                        <button className="btn primary">Change password</button>
                    </form>
                    <h3>Recovery code</h3>
                    <p className="muted small">{user!.hasRecoveryCode ? 'You have a code. It works once; making a new one replaces it.' : 'You have no recovery code yet.'}</p>
                    {code && <p className="note" role="status"><strong style={{ fontFamily: 'monospace', fontSize: 18, letterSpacing: 1 }}>{code}</strong><br />Save it now. It is not shown again.</p>}
                    <form className="form" onSubmit={submit(async (f) => {
                        const made = await api.recoveryCode(String(f.get('password')));
                        setCode(made.code);
                        setUser({ ...user!, hasRecoveryCode: true });
                    }, true)}>
                        <label>Your password<input name="password" type="password" required autoComplete="current-password" /></label>
                        <button className="btn">{user!.hasRecoveryCode ? 'Make a new code' : 'Create a recovery code'}</button>
                    </form>
                    </div>
                </section>
                <section className="panel setting">
                    <header><h2>Appearance and devices</h2><p>Theme, other sessions and a copy of your data.</p></header>
                    <div>
                    <div role="group" aria-label="Theme" className="segmented">
                        <button aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>Light</button>
                        <button aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>Dark</button>
                    </div>
                    <div className="actions">
                        <button className="btn" onClick={() => api.signOutOthers().then((r) => toast(r.ended ? `Signed out ${r.ended} other ${r.ended === 1 ? 'session' : 'sessions'}` : 'No other sessions were open')).catch(oops)}>Sign out other devices</button>
                        <button className="btn" onClick={logout}>Sign out</button>
                    </div>
                    <h3>Your data</h3>
                    <p className="muted small">A JSON copy of your profile, your notifications, your comments, and the projects you belong to with their tasks and activity.</p>
                    <button className="btn" onClick={download}>Download my data</button>
                    </div>
                </section>
                <section className="panel setting risk">
                    <header><h2>Delete account</h2><p>Projects only you belong to are deleted. Shared projects pass to the most senior person left. This cannot be undone.</p></header>
                    <div>
                    <form className="form" onSubmit={submit(async (f) => {
                        if (!confirm('Delete your account for good?')) return;
                        await api.deleteAccount(String(f.get('password')));
                        window.location.assign('/');
                    })}>
                        <label>Your password<input name="password" type="password" required autoComplete="current-password" /></label>
                        <button className="btn danger">Delete my account</button>
                    </form>
                    </div>
                </section>
            </div>
        </>
    );
}
