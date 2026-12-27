// Error reporting for the API functions. Off unless SENTRY_DSN is set in
// Vercel; then any error a handler throws is sent to Sentry (with the route
// and Vercel environment) before Vercel turns it into a 500.
// @sentry/node is only loaded when a DSN is set, so it costs nothing
// otherwise. Errors a handler catches itself and answers with a 500 aren't
// seen here; call reportError(err, { where }) in those spots if wanted.

import { rateLimit } from './rate-limit.js';

let sentryPromise = null;

function getSentry() {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return null;
  if (!sentryPromise) {
    sentryPromise = import('@sentry/node')
      .then((Sentry) => {
        Sentry.init({
          dsn,
          environment: process.env.VERCEL_ENV || 'development',
          tracesSampleRate: 0,
          sendDefaultPii: false,
        });
        return Sentry;
      })
      .catch(() => null);
  }
  return sentryPromise;
}

export async function reportError(err, context = {}) {
  const Sentry = await getSentry();
  if (!Sentry) return;
  Sentry.captureException(err, { tags: context });
  await Sentry.flush(2000).catch(() => {});
}

// Wraps a Vercel handler: errors are reported, then answered as JSON
// { error } with a 500. Re-throwing would make Vercel answer with its plain
// text page ("A server error has occurred"), which the extension and site
// can't parse, so the real cause (often Redis: quota reached or database
// suspended) never showed up anywhere.
// Every wrapped route also gets a per-IP ceiling (in memory, no Redis cost):
// far above what the site and extension send, low enough to stop a loop.
const ROUTE_LIMIT_PER_MIN = 120;

// Every address under /skins or /u counts as one route: a made-up address must
// not come with a limit of its own.
function routeOf(url) {
  const path = String(url || '').split('?')[0];
  return path.startsWith('/api/') ? path : `/${path.split('/')[1] || ''}`;
}

export function withSentry(handler) {
  return async function sentryHandler(req, res) {
    if (!rateLimit(req, res, `route:${routeOf(req?.url)}`, { limit: ROUTE_LIMIT_PER_MIN })) {
      return undefined;
    }
    try {
      return await handler(req, res);
    } catch (err) {
      const route = String(req?.url || '').split('?')[0];
      console.error(`[api] ${req?.method} ${route} failed:`, err);
      await reportError(err, { route, method: req?.method });
      if (res && !res.headersSent) {
        return res.status(500).json({ error: serverErrorText(err) });
      }
      return undefined;
    }
  };
}

// A short, safe description of what failed: the category and a hint, never
// the raw error text (it can carry hostnames, keys or stack details; the full
// error goes to the logs and Sentry). Errors thrown on purpose with
// `err.expose = true` keep their message.
export function serverErrorText(err) {
  const msg = String(err?.message || err || 'unknown error');
  if (err?.expose) return msg.slice(0, 160);
  if (/max (daily |monthly )?(request|bandwidth)|limit exceeded|plan limit|ERR max/i.test(msg)) {
    return 'SkinROI database unavailable: usage limit reached';
  }
  if (/upstash|redis/i.test(msg)) return 'SkinROI database unavailable';
  return 'SkinROI server error';
}
