// In-memory rate limiting, kept per warm serverless instance. It costs no
// Redis commands (the free Upstash plan is the tight budget here), so it
// stops simple scripted loops but not a large distributed attack: that is
// what the Vercel Firewall rule in front of /api/* is for.

const buckets = new Map();
const MAX_KEYS = 5000;

export function clientIp(req) {
  const h = req?.headers || {};
  const first = (v) => (Array.isArray(v) ? v[0] : v || '');
  const fwd = first(h['x-forwarded-for']).split(',')[0].trim();
  return fwd || first(h['x-real-ip']).trim() || req?.socket?.remoteAddress || 'unknown';
}

// Fixed window counter. Returns true while `key` is under `limit` calls per
// `windowMs`, false once it is over. `cost` counts one call as more (bytes, say);
// 0 only asks.
export function hit(key, limit, windowMs, now = Date.now(), cost = 1) {
  let b = buckets.get(key);
  if (!b || now - b.start >= windowMs) {
    if (buckets.size >= MAX_KEYS) {
      for (const [k, v] of buckets) if (now - v.start >= v.windowMs) buckets.delete(k);
      if (buckets.size >= MAX_KEYS) buckets.clear();
    }
    b = { start: now, count: 0, windowMs };
    buckets.set(key, b);
  }
  b.count += cost;
  return b.count <= limit;
}

// Answers 429 and returns false when the caller's IP is over the limit for
// this bucket name; otherwise returns true and the handler goes on.
export function rateLimit(req, res, name, { limit, windowMs = 60_000 }) {
  return hit(`${name}:${clientIp(req)}`, limit, windowMs) || tooMany(res, windowMs);
}

// The same per account, for what one account could use up for everyone (an
// account can call from many addresses).
export function accountLimit(res, name, steamId, { limit, windowMs = 60_000 }) {
  return hit(`${name}:${steamId}`, limit, windowMs) || tooMany(res, windowMs);
}

function tooMany(res, windowMs) {
  res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
  res.status(429).json({ error: 'Too many requests. Try again in a minute.' });
  return false;
}

// Upstash's free plan has 10 GB a month for the whole site, and a portfolio can
// be 4.5 MB, so each account has a share an hour. A normal one uses a few MB.
// Handlers ask dataLeft before they read or save something big, and countData
// afterwards.
const DATA_PER_HOUR = 300 * 1024 * 1024;
const HOUR_MS = 60 * 60 * 1000;

export function dataLeft(res, steamId) {
  if (hit(`data:${steamId}`, DATA_PER_HOUR, HOUR_MS, Date.now(), 0)) return true;
  res.setHeader('Retry-After', '600');
  res.status(429).json({ error: 'This account has moved too much data. Try again in an hour.' });
  return false;
}

export function countData(steamId, value) {
  const bytes = JSON.stringify(value ?? null).length;
  hit(`data:${steamId}`, DATA_PER_HOUR, HOUR_MS, Date.now(), bytes);
}

export function resetRateLimitsForTests() {
  buckets.clear();
}
