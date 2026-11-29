import type { NextConfig } from 'next';

// Storefront comes in Phase 3. The sync job (scripts/) is not part of the
// Next.js app and never runs on Vercel.
const nextConfig: NextConfig = {
  reactStrictMode: true,
};

export default nextConfig;
