// Error reporting for the API functions. Off unless SENTRY_DSN is set in
// Vercel; then any error a handler throws is sent to Sentry (with the route
// and Vercel environment) before Vercel turns it into a 500.
// @sentry/node is only loaded when a DSN is set, so it costs nothing
// otherwise. Errors a handler catches itself and answers with a 500 aren't
// seen here; call reportError(err, { where }) in those spots if wanted.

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
export function withSentry(handler) {
  return async function sentryHandler(req, res) {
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

// A short, safe description of what failed. Redis errors get a plain hint,
// since that is what broke when the free Upstash plan ran out.
export function serverErrorText(err) {
  const msg = String(err?.message || err || 'unknown error');
  if (/max (daily |monthly )?(request|bandwidth)|limit exceeded|plan limit|ERR max|upstash|redis/i.test(msg)) {
    return `SkinROI database unavailable: ${msg.slice(0, 160)}`;
  }
  return `SkinROI server error: ${msg.slice(0, 160)}`;
}
