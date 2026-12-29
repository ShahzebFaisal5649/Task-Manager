'use client';

import Link from 'next/link';
import { type CSSProperties, type FormEvent, type PointerEvent, useEffect, useState } from 'react';
import { useAuth } from '@/context/Auth';
import { api } from '@/lib/api';
import { LogoMark } from './ui';

/** Only paths inside the app, so a crafted link cannot send someone elsewhere after sign-in. */
const nextPath = () => {
    const next = new URLSearchParams(window.location.search).get('next') ?? '';
    return /^\/invite\/[A-Za-z0-9_-]+$/.test(next) ? next : '/dashboard';
};

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
    const { user } = useAuth();
    const creating = mode === 'register';
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [show, setShow] = useState(false);
    const [query, setQuery] = useState('');

    useEffect(() => {
        const read = setTimeout(() => setQuery(window.location.search), 0);
        return () => clearTimeout(read);
    }, []);
    useEffect(() => {
        if (user) window.location.replace(nextPath());
    }, [user]);

    // The stack of cards leans towards the pointer.
    const lean = (e: PointerEvent<HTMLElement>) => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const box = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - box.left) / box.width - 0.5;
        const y = (e.clientY - box.top) / box.height - 0.5;
        e.currentTarget.style.setProperty('--ry', `${-16 + x * 22}deg`);
        e.currentTarget.style.setProperty('--rx', `${14 - y * 16}deg`);
    };

    const submit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const get = (key: string) => String(form.get(key) ?? '');
        setError('');
        setBusy(true);
        try {
            if (creating) await api.register({ name: get('name'), email: get('email'), password: get('password') });
            else await api.login({ email: get('email'), password: get('password') });
            window.location.assign(nextPath());
        } catch (err) {
            setError((err as Error).message);
            setBusy(false);
        }
    };

    return (
        <main className="auth">
            <section className="auth-art" aria-hidden="true" onPointerMove={lean}>
                <Link href="/" className="brand" tabIndex={-1}><LogoMark /> TaskFlow</Link>
                <div className="auth-stack">
                    {[['Book the venue', 'high', 'Done'], ['Send the invitations', 'high', 'In progress'], ['Confirm the caterer', 'medium', 'In review'], ['Print the name badges', 'low', 'To do']].map(([title, priority, stage], i) => (
                        <div key={title} style={{ animationDelay: `${i * 120}ms`, marginLeft: i * 26, '--z': `${i * 26}px` } as CSSProperties}>
                            <span className={`priority ${priority}`}>{priority}</span>
                            <strong>{title}</strong>
                            <small>{stage}</small>
                        </div>
                    ))}
                </div>
                <h2>Everyone on the same board, each with the right amount of access.</h2>
            </section>
            <section className="auth-form">
                <div>
                    <Link href="/" className="brand"><LogoMark /> TaskFlow</Link>
                    <h1>{creating ? 'Create your account' : 'Sign in'}</h1>
                    <p className="muted">{creating ? 'Your boards are saved to your account.' : 'Pick up where you left off.'}</p>
                    {error && <p role="alert" className="alert">{error}</p>}
                    <form onSubmit={submit} className="form">
                        {creating && <label>Name<input name="name" required maxLength={50} autoComplete="name" /></label>}
                        <label>Email<input name="email" type="email" required maxLength={120} autoComplete="email" /></label>
                        <label>Password
                            <input name="password" type={show ? 'text' : 'password'} required minLength={creating ? 8 : undefined} maxLength={128} autoComplete={creating ? 'new-password' : 'current-password'} />
                        </label>
                        <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password</label>
                        <button className="btn primary big" disabled={busy}>{busy ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}</button>
                    </form>
                    <p className="muted small">
                        {creating ? 'Already have an account? ' : 'New here? '}
                        <Link href={`${creating ? '/login' : '/register'}${query}`} className="link">{creating ? 'Sign in' : 'Create account'}</Link>
                    </p>
                </div>
            </section>
        </main>
    );
}
