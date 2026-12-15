// TEMPORARY — Sentry symbolication end-to-end check. Delete after verifying
// the event's stack frames are readable (not minified) in Sentry.
export function GET(): never {
  throw new Error(`Sentry symbolication check ${Date.now()}`)
}