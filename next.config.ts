import type { NextConfig } from 'next';
import { COLLECTION_REDIRECTS } from './src/lib/naming';

// Storefront comes in Phase 3. The sync job (scripts/) is not part of the
// Next.js app and never runs on Vercel.
const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Don't auto-generate AGENTS.md in the repo during `next dev`.
  agentRules: false,
  // Old collection URLs (before the 8 clothing categories) keep working.
  async redirects() {
    return Object.entries(COLLECTION_REDIRECTS).map(([from, to]) => ({
      source: `/coleccion/${from}`, destination: `/coleccion/${to}`, permanent: true,
    }));
  },
};

export default nextConfig;
