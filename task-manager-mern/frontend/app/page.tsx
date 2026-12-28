'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Spinner } from '@/components/Logo';
import { useAuth } from '@/context/AuthContext';

export default function Home() {
    const router = useRouter();
    const { user, loading } = useAuth();

    useEffect(() => {
        if (!loading) router.replace(user ? '/dashboard' : '/login');
    }, [user, loading, router]);

    return <Spinner />;
}
