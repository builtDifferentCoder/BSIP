import type { NextConfig } from 'next';

const config: NextConfig = {
  // Keep the project's checked-in AGENTS.md under project control.
  agentRules: false,
  // The development debug channel relies on a live websocket during hydration.
  experimental: { agentUpgrade: false, reactDebugChannel: false },
  outputFileTracingIncludes: {
    '/apply/image-worker': ['./node_modules/browser-image-compression/dist/browser-image-compression.js'],
  },
};

export default config;
