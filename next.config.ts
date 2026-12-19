import type { NextConfig } from 'next';

const config: NextConfig = {
  distDir: process.env.NODE_ENV === 'development'
    ? process.env.MAHAVIRAA_RESULTS_LOCAL === 'true' ? '.next/results-local'
      : process.env.MAHAVIRAA_RESULTS_BROWSER_CHECKS === '1' ? '.next/results-browser'
      : process.env.MAHAVIRAA_RESULTS_DEMO === 'true' ? '.next/results-preview' : '.next'
    : '.next',
  poweredByHeader: false,
  outputFileTracingIncludes: { '/api/results': ['./public/results/result.png'] },
  async headers() {
    return [
      { source: '/results/result.png', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
      { source: '/:path*', headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
      ] },
      { source: '/api/:path*', headers: [
        { key: 'X-Robots-Tag', value: 'noindex, nofollow, nosnippet' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
      ] },
    ];
  },
};

export default config;
