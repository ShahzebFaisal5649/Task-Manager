import type { Metadata } from 'next';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from '@/context/AuthContext';
import './globals.css';

export const metadata: Metadata = {
    title: 'TaskFlow',
    description: 'Kanban task manager with drag and drop, live updates and plain-English task creation',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return (
        <html lang="en">
            <body>
                <AuthProvider>{children}</AuthProvider>
                <Toaster
                    position="bottom-right"
                    toastOptions={{ style: { background: '#171a2b', color: '#fff', border: '1px solid #ffffff1a' } }}
                />
            </body>
        </html>
    );
}
