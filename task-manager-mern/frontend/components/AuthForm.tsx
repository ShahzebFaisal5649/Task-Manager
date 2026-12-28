'use client';

import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { LogoMark } from './Logo';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
    const { login, register } = useAuth();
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
            <section className="relative hidden flex-col justify-between overflow-hidden border-r border-white/10 bg-gradient-to-br from-indigo-600/30 via-ink to-cyan-500/15 p-12 lg:flex">
                <div className="flex items-center gap-2.5 text-lg font-bold">
                    <LogoMark /> TaskFlow
                </div>
                <div className="max-w-md">
                    <h2 className="text-4xl font-bold leading-tight tracking-tight">Write it like you would say it.</h2>
                    <p className="mt-4 text-slate-300">
                        “Send the invoice on Friday, urgent #finance” becomes a task with a due date, priority and tag.
                        Then drag it across your board.
                    </p>
                </div>
                <p className="text-sm text-slate-400">Drag and drop · Live updates · Plain-English tasks</p>
            </section>

            <section className="flex items-center justify-center px-4 py-10">
                <div className="w-full max-w-sm">
                    <div className="mb-6 lg:hidden"><LogoMark size={44} /></div>
                    <h1 className="text-2xl font-bold tracking-tight">{creating ? 'Create your account' : 'Welcome back'}</h1>
                    <p className="mt-1 mb-6 text-sm text-slate-400">
                        {creating ? 'Start organising in under a minute.' : 'Sign in to your TaskFlow account.'}
                    </p>
                    {error && (
                        <p role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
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
                        <label className="flex items-center gap-2 text-sm text-slate-400">
                            <input type="checkbox" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />
                            Show password
                        </label>
                        <button type="submit" disabled={busy} className="btn-primary w-full">
                            {busy ? 'Please wait…' : creating ? 'Create account' : 'Sign in'}
                        </button>
                    </form>
                    <p className="mt-6 text-center text-sm text-slate-400">
                        {creating ? 'Already have an account? ' : 'New here? '}
                        <Link href={creating ? '/login' : '/register'} className="font-medium text-indigo-300 hover:underline">
                            {creating ? 'Sign in' : 'Create account'}
                        </Link>
                    </p>
                </div>
            </section>
        </main>
    );
}
