import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
    turbopack: { root: import.meta.dirname },
    poweredByHeader: false,
    // The local database ships its own WebAssembly, so it is loaded from node_modules, not bundled.
    serverExternalPackages: ['@electric-sql/pglite'],
    headers: async () => [
        {
            source: '/(.*)',
            headers: [
                { key: 'X-Content-Type-Options', value: 'nosniff' },
                { key: 'X-Frame-Options', value: 'DENY' },
                { key: 'Referrer-Policy', value: 'same-origin' },
                { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
            ],
        },
    ],
};

export default nextConfig;
