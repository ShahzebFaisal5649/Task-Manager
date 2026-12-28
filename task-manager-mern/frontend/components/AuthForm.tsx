'use client';

import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { LogoMark } from './Logo';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
    const { login, register, tryDemo } = useAuth();
    const creating = mode === 'register';
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const submit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const get = (key: string) => String(form.get(key) ?? '');
        setError('');
        if (creating && get('password') !== get('confirm')) return setError('Passwords do not match');
        setBusy(true);
        try {
            if (creating) await register(get('name'), get('email'), get('password'));
            else await login(get('email'), get('password'));
        } catch (err) {
            setError((err as Error).message);
            setBusy(false);
        }
    };

    const type = showPassword ? 'text' : 'password';

    return (
        <main className="grid min-h-dvh lg:grid-cols-2">
            <section className="hidden flex-col justify-between gap-10 bg-ink p-12 text-white lg:flex">
                <div className="flex items-center gap-2.5 text-lg font-bold">
                    <LogoMark /> TaskFlow
                </div>
                <div className="max-w-md">
                    <h2 className="text-4xl font-bold leading-tight tracking-tight">A task board that reads your sentences.</h2>
                    <p className="mt-4 text-white/80">
                        “Send the invoice on Friday, urgent #finance” becomes a task with a due date, priority and tag.
                        Then drag it across your board.
                    </p>
                </div>
                <dl className="max-w-md border-t border-white/30 text-sm">
                    {[
                        ['You type', 'Send the invoice on Friday, urgent #finance'],
                        ['Title', 'Send the invoice'],
                        ['Due', 'the coming Friday'],
                        ['Priority', 'high'],
                        ['Tag', 'finance'],
                    ].map(([term, value]) => (
                        <div key={term} className="grid grid-cols-[6rem_1fr] border-b border-white/15 py-2">
                            <dt className="text-white/60">{term}</dt>
                            <dd>{value}</dd>
                        </div>
                    ))}
                </dl>
            </section>

            <section className="flex items-center justify-center px-4 py-10">
                <div className="w-full max-w-sm">
                    <div className="mb-6 lg:hidden"><LogoMark size={44} /></div>
                    <h1 className="text-2xl font-bold tracking-tight">{creating ? 'Create your account' : 'Welcome back'}</h1>
                    <p className="mt-1 mb-6 text-sm text-muted">
                        {creating ? 'Start organising in under a minute.' : 'Sign in to your TaskFlow account.'}
                    </p>
                    {error && (
                        <p role="alert" className="mb-4 rounded border border-danger bg-surface p-3 text-sm text-danger">
                            {error}
                        </p>
                    )}
                    <form onSubmit={submit} className="space-y-4">
                        {creating && (
                            <label className="label">
                                Name
                                <input name="name" className="input" required maxLength={50} autoComplete="name" />
                            </label>
                        )}
                        <label className="label">
                            Email
                            <input name="email" type="email" className="input" required autoComplete="email" />
                        </label>
                        <label className="label">
                            Password
                            <input name="password" type={type} className="input" required minLength={creating ? 6 : undefined} maxLength={72} autoComplete={creating ? 'new-password' : 'current-password'} />
                        </label>
                        {creating && (
                            <label className="label">
                                Confirm password
                                <input name="confirm" type={type} className="input" required autoComplete="new-password" />
                            </label>
                        )}
                        <label className="flex items-center gap-2 text-sm text-muted">
                            <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />
                            Show password
                        </label>
                        <button type="submit" disabled={busy} className="btn-primary w-full">
                            {busy ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}
                        </button>
                    </form>
                    <p className="mt-6 text-center text-sm text-muted">
                        {creating ? 'Already have an account? ' : 'New here? '}
                        <Link href={creating ? '/login' : '/register'} className="font-semibold text-accent underline">
                            {creating ? 'Sign in' : 'Create account'}
                        </Link>
                    </p>
                    <div className="mt-8 border-t border-line pt-5">
                        <button type="button" className="btn-secondary w-full" onClick={tryDemo}>Open the demo board</button>
                        <p className="mt-2 text-xs text-muted">No account needed. Sample data that stays in this browser.</p>
                    </div>
                </div>
            </section>
        </main>
    );
}
