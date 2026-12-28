import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
    turbopack: { root: import.meta.dirname },
    poweredByHeader: false,
};

export default nextConfig;
