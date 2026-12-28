'use client';

import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { LogoMark } from './Logo';

export function AppHeader() {
    const { user, logout } = useAuth();
    return (
        <header className="sticky top-0 z-30 border-b border-white/10 bg-ink/80 backdrop-blur-xl">
            <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
                <Link href="/dashboard" className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
                    <LogoMark />
                    TaskFlow
                </Link>
                <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-500/30 text-sm font-semibold">
                        {user?.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="hidden text-sm text-slate-300 sm:block">{user?.name}</span>
                    <button onClick={logout} className="btn-ghost">Sign out</button>
                </div>
            </div>
        </header>
    );
}
