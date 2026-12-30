'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { type FormEvent, useEffect, useState, useSyncExternalStore } from 'react';
import { useAuth } from '@/context/Auth';
import { api } from '@/lib/api';
import { LogoMark } from './ui';

const HeroBoard = dynamic(() => import('@/three/HeroBoard'), { ssr: false });
const WIDE = '(min-width: 1001px)';

/** The 3D board is only worth downloading where its panel is shown. */
const useWide = () =>
    useSyncExternalStore(
        (changed) => {
            const query = window.matchMedia(WIDE);
            query.addEventListener('change', changed);
            return () => query.removeEventListener('change', changed);
        },
        () => window.matchMedia(WIDE).matches,
        () => false,
    );

/** Only paths inside the app, so a crafted link cannot send someone elsewhere after sign-in. */
const nextPath = () => {
    const next = new URLSearchParams(window.location.search).get('next') ?? '';
    return /^\/invite\/[A-Za-z0-9_-]+$/.test(next) ? next : '/dashboard';
};

export function AuthForm({ mode }: { mode: 'login' | 'register' | 'recover' }) {
    const { user } = useAuth();
    const wide = useWide();
    const creating = mode === 'register';
    const recovering = mode === 'recover';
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

    const submit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const get = (key: string) => String(form.get(key) ?? '');
        setError('');
        setBusy(true);
        try {
            if (creating) await api.register({ name: get('name'), email: get('email'), password: get('password') });
            else if (recovering) await api.recover({ email: get('email'), code: get('code'), password: get('password') });
            else await api.login({ email: get('email'), password: get('password') });
            window.location.assign(nextPath());
        } catch (err) {
            setError((err as Error).message);
            setBusy(false);
        }
    };

    return (
        <main className="auth">
            <section className="auth-art" aria-hidden="true">
                <Link href="/" className="brand" tabIndex={-1}><LogoMark /> TaskFlow</Link>
                {wide && <HeroBoard dark />}
                <h2>Everyone on the same board, each with the right amount of access.</h2>
            </section>
            <section className="auth-form">
                <div>
                    <Link href="/" className="brand"><LogoMark /> TaskFlow</Link>
                    <h1>{creating ? 'Create your account' : recovering ? 'Set a new password' : 'Sign in'}</h1>
                    <p className="muted">{creating ? 'Your boards are saved to your account.' : recovering ? 'Use the recovery code you made in Settings. TaskFlow sends no email.' : 'Pick up where you left off.'}</p>
                    {error && <p role="alert" className="alert">{error}</p>}
                    <form onSubmit={submit} className="form">
                        {creating && <label>Name<input name="name" required maxLength={50} autoComplete="name" /></label>}
                        <label>Email<input name="email" type="email" required maxLength={120} autoComplete="email" /></label>
                        {recovering && <label>Recovery code<input name="code" required maxLength={64} autoComplete="off" spellCheck={false} /></label>}
                        <label>{recovering ? 'New password' : 'Password'}
                            <input name="password" type={show ? 'text' : 'password'} required minLength={mode === 'login' ? undefined : 8} maxLength={128} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
                        </label>
                        <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password</label>
                        <button className="btn primary big" disabled={busy}>{busy ? 'Please wait…' : creating ? 'Create account' : recovering ? 'Set password and sign in' : 'Sign in'}</button>
                    </form>
                    {mode === 'login' && <p className="muted small"><Link href={`/recover${query}`} className="link">Forgot your password?</Link></p>}
                    <p className="muted small">
                        {creating ? 'Already have an account? ' : recovering ? 'Remembered it? ' : 'New here? '}
                        <Link href={`${mode === 'login' ? '/register' : '/login'}${query}`} className="link">{mode === 'login' ? 'Create account' : 'Sign in'}</Link>
                    </p>
                </div>
            </section>
        </main>
    );
}
