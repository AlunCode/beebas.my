import type { NextConfig } from "next";
import { withSentryConfig } from '@sentry/nextjs/config'
import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./i18n/request.ts')

const nextConfig: NextConfig = {
  /* config options here */
};

// R-35 (AP-24): Sentry build integration. Source map upload ACCEPTED by the
// owner 2026-12-15 (AP-24 follow-up decision): client source maps upload to
// Sentry during build and are removed from the build output afterwards
// (`delete`). Requires SENTRY_AUTH_TOKEN at build time — set in the Vercel
// env (Preview + Production), never committed. `org`/`project` are required
// by the bundler plugin's credential check (no DSN inference; without them
// the upload is silently skipped — found the hard way).
//
// `sourcemaps.assets`: explicit upload targets for BOTH output trees —
// verified workaround for getsentry/sentry-javascript#21962 (Turbopack
// upload patterns vs Next 16/Vercel's auto-enabled `static/immutable`
// layout: maps deleted without ever being uploaded, entirely silently).
// Observed on our Vercel builds: releases created, 0 files attached.
export default withSentryConfig(withNextIntl(nextConfig), {
  org: 'aluncode',
  project: 'beebas',
  sourcemaps: {
    upload: true,
    delete: true,
    assets: ['.next/server', '.next/static'],
  },
  silent: true,
});
