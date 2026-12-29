import type { Metadata, Viewport } from 'next';
import { Toaster } from '@/components/ui';
import { AuthProvider } from '@/context/Auth';
import '@fontsource/schibsted-grotesk/400.css';
import '@fontsource/schibsted-grotesk/500.css';
import '@fontsource/schibsted-grotesk/600.css';
import '@fontsource/schibsted-grotesk/700.css';
import '@fontsource/schibsted-grotesk/800.css';
import './globals.css';

export const metadata: Metadata = {
    title: 'TaskFlow',
    description: 'Team task boards with drag and drop, deadlines, roles and plain-English task entry',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

// Runs before the first paint so a dark-theme reader never sees a white flash.
const THEME = `try{var t=localStorage.getItem('taskflow:theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return (
        <html lang="en" suppressHydrationWarning>
            <head>
                <script dangerouslySetInnerHTML={{ __html: THEME }} />
            </head>
            <body>
                <AuthProvider>{children}</AuthProvider>
                <Toaster />
            </body>
        </html>
    );
}
