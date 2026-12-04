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
// `windowMs`, false once it is over.
export function hit(key, limit, windowMs, now = Date.now()) {
  let b = buckets.get(key);
  if (!b || now - b.start >= windowMs) {
    if (buckets.size >= MAX_KEYS) {
      for (const [k, v] of buckets) if (now - v.start >= v.windowMs) buckets.delete(k);
      if (buckets.size >= MAX_KEYS) buckets.clear();
    }
    b = { start: now, count: 0, windowMs };
    buckets.set(key, b);
  }
  b.count += 1;
  return b.count <= limit;
}

// Answers 429 and returns false when the caller's IP is over the limit for
// this bucket name; otherwise returns true and the handler goes on.
export function rateLimit(req, res, name, { limit, windowMs = 60_000 }) {
  if (hit(`${name}:${clientIp(req)}`, limit, windowMs)) return true;
  res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
  res.status(429).json({ error: 'Too many requests. Try again in a minute.' });
  return false;
}

export function resetRateLimitsForTests() {
  buckets.clear();
}
