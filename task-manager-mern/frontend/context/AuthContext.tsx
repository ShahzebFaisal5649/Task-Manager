'use client';

import { useRouter } from 'next/navigation';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { api, token } from '@/lib/api';
import { DEMO_USER, isDemo, startDemo, stopDemo } from '@/lib/demo';
import type { User } from '@/lib/types';

interface Auth {
    user: User | null;
    loading: boolean;
    login: (email: string, password: string) => Promise<void>;
    register: (name: string, email: string, password: string) => Promise<void>;
    logout: () => void;
    demo: boolean;
    tryDemo: () => void;
}

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [demo, setDemo] = useState(false);
    const router = useRouter();

    useEffect(() => {
        const restore = async () => {
            if (isDemo()) {
                setDemo(true);
                setUser(DEMO_USER);
            } else if (token.get()) {
                try {
                    setUser(await api.me());
                } catch (error) {
                    // Keep the session through network hiccups; drop it only when the server rejects it.
                    if ((error as { status?: number }).status === 401) token.clear();
                }
            }
            setLoading(false);
        };
        void restore();
    }, []);

    const start = useCallback(
        ({ token: value, ...profile }: User & { token: string }) => {
            token.set(value);
            setUser(profile);
            router.push('/dashboard');
        },
        [router],
    );

    // Signing in for real ends any demo first, so the request reaches the server.
    const leaveDemo = () => {
        stopDemo();
        setDemo(false);
    };
    const login = async (email: string, password: string) => {
        leaveDemo();
        start(await api.login({ email, password }));
    };
    const register = async (name: string, email: string, password: string) => {
        leaveDemo();
        start(await api.register({ name, email, password }));
    };
    const tryDemo = () => {
        startDemo();
        setDemo(true);
        setUser(DEMO_USER);
        router.push('/dashboard');
    };
    const logout = () => {
        if (demo) leaveDemo();
        else token.clear();
        setUser(null);
        router.push('/login');
    };

    return <AuthContext.Provider value={{ user, loading, login, register, logout, demo, tryDemo }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const value = useContext(AuthContext);
    if (!value) throw new Error('useAuth must be used within AuthProvider');
    return value;
}

/** For pages that need a signed-in user: sends everyone else to the login page. */
export function useRequireUser() {
    const { user, loading } = useAuth();
    const router = useRouter();
    useEffect(() => {
        if (!loading && !user) router.replace('/login');
    }, [loading, user, router]);
    return user;
}
