import type { NextConfig } from "next";
import { withSentryConfig } from '@sentry/nextjs/config'

const nextConfig: NextConfig = {
  /* config options here */
};

// R-35 (AP-24): Sentry build integration. Sourcemap upload stays OFF until
// the owner explicitly accepts it (plan R-35); `silent` keeps CI/build clean
// when no SENTRY_AUTH_TOKEN is present.
export default withSentryConfig(nextConfig, {
  sourcemaps: { upload: false },
  silent: true,
});
