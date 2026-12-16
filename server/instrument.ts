// Loaded before the server (node --import) so Sentry can hook in early.
// Error tracking is on only when SENTRY_DSN is set.
import * as Sentry from '@sentry/node'

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV ?? 'development',
    tracesSampleRate: 0.1,
  })
}
