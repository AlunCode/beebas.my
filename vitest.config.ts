import { defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
  test: {
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['lib/calculator/**'],
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
      // R-37: `server-only` throws outside Next's react-server condition,
      // which vitest doesn't set. Production behaviour stays covered by the
      // build (a 'use client' import of admin.ts fails it — verified) and
      // the post-build bundle guard.
      'server-only': path.resolve(__dirname, 'test/server-only-stub.mjs'),
    },
  },
})
