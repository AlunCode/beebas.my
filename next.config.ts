import type { NextConfig } from "next";
import { withSentryConfig } from '@sentry/nextjs/config'

const nextConfig: NextConfig = {
  /* config options here */
};

// R-35 (AP-24): Sentry build integration. Source map upload ACCEPTED by the
// owner 2026-12-15 (AP-24 follow-up decision): client source maps upload to
// Sentry during build and are removed from the build output afterwards
// (`delete`). Requires SENTRY_AUTH_TOKEN at build time — set in the Vercel
// env (Preview + Production), never committed. `org`/`project` are required
// by the bundler plugin's credential check (no DSN inference; without them
// the upload is silently skipped — found the hard way). `silent` keeps
// CI/build clean when the token is absent (CI builds without it skip the
// upload).
export default withSentryConfig(nextConfig, {
  org: 'aluncode',
  project: 'beebas',
  sourcemaps: { upload: true, delete: true },
  silent: true,
});
