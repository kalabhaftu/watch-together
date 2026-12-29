import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  serverExternalPackages: ['webtorrent'],
  webpack(config, { isServer }) {
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      '.js': ['.ts', '.tsx', '.js'],
    };
    if (!isServer) config.resolve.mainFields = ['browser', 'module', 'main'];
    return config;
  },
  async rewrites() {
    // Production terminates WebSocket upgrades at the reverse proxy.
    if (process.env.NODE_ENV !== 'development') return [];
    const api = new URL(process.env.API_URL || 'http://127.0.0.1:3001');
    if (!['http:', 'https:'].includes(api.protocol) || api.username || api.password || api.search || api.hash) return [];
    return [{ source: '/socket.io/:path*', destination: `${api.origin}/socket.io/:path*` }];
  },
};

export default nextConfig;
