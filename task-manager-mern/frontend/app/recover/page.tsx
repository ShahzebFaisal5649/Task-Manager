import type { Metadata } from 'next';
import { AuthForm } from '@/components/AuthForm';

export const metadata: Metadata = { title: 'Set a new password · TaskFlow' };

export default function RecoverPage() {
    return <AuthForm mode="recover" />;
}
