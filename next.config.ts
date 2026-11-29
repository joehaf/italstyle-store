import type { NextConfig } from 'next';

// Storefront comes in Phase 3. The sync job (scripts/) is not part of the
// Next.js app and never runs on Vercel.
const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Don't auto-generate AGENTS.md in the repo during `next dev`.
  agentRules: false,
};

export default nextConfig;
