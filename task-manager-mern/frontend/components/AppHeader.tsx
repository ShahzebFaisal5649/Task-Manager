'use client';

import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { resetDemo } from '@/lib/demo';
import { LogoMark } from './Logo';

export function AppHeader() {
    const { user, logout, demo } = useAuth();
    return (
        <header className="sticky top-0 z-30 border-b border-line bg-surface">
            {demo && (
                <div className="flex flex-wrap items-center justify-center gap-x-3 bg-ink px-4 py-1.5 text-center text-xs text-white">
                    <span>Demo mode: invented sample data, saved only in this browser.</span>
                    <button
                        className="cursor-pointer underline underline-offset-2"
                        onClick={() => {
                            resetDemo();
                            window.location.reload();
                        }}
                    >
                        Reset sample data
                    </button>
                </div>
            )}
            <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
                <Link href="/dashboard" className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
                    <LogoMark />
                    TaskFlow
                </Link>
                <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-sm font-semibold text-white">
                        {user?.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="hidden text-sm text-muted sm:block">{user?.name}</span>
                    <button onClick={logout} className="btn-ghost">{demo ? 'Leave demo' : 'Sign out'}</button>
                </div>
            </div>
        </header>
    );
}
