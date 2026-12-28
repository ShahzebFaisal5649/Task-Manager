import type { Metadata } from 'next';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from '@/context/AuthContext';
import '@fontsource/schibsted-grotesk/400.css';
import '@fontsource/schibsted-grotesk/500.css';
import '@fontsource/schibsted-grotesk/600.css';
import '@fontsource/schibsted-grotesk/700.css';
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
                    toastOptions={{ style: { background: '#16191f', color: '#fff', borderRadius: 6 } }}
                />
            </body>
        </html>
    );
}
