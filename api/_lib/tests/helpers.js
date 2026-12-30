// Test helpers for the API: an in-memory stand-in for Upstash Redis (so no
// test ever reaches a real database) and minimal Vercel req/res objects.
import { setRedisForTests } from '../redis.js';
import { resetRateLimitsForTests } from '../rate-limit.js';
import { resetAuthCachesForTests } from '../auth.js';
import { resetCsmForTests } from '../csm/store.js';
import { resetCatalogueForTests } from '../snipes/catalogue.js';

process.env.SESSION_SECRET = 'test-session-secret';
process.env.APP_URL = 'https://www.skinroi.com';

export class FakeRedis {
  constructor() {
    this.data = new Map();
    this.calls = [];
  }
  log(cmd, ...args) { this.calls.push([cmd, ...args]); }
  writes() { return this.calls.filter(([c]) => ['set', 'mset', 'del', 'incr', 'incrby', 'hincrby', 'hset', 'pfadd', 'sadd', 'expire'].includes(c)); }
  async get(k) { this.log('get', k); return this.data.has(k) ? this.data.get(k) : null; }
  async set(k, v, opts = {}) {
    this.log('set', k, v, opts);
    if (opts.nx && this.data.has(k)) return null;
    this.data.set(k, v);
    return 'OK';
  }
  async del(...keys) { this.log('del', ...keys); let n = 0; for (const k of keys) if (this.data.delete(k)) n += 1; return n; }
  async mset(obj) { this.log('mset', obj); for (const [k, v] of Object.entries(obj)) this.data.set(k, v); return 'OK'; }
  async mget(...keys) { this.log('mget', ...keys); return keys.map((k) => (this.data.has(k) ? this.data.get(k) : null)); }
  async incr(k) { this.log('incr', k); const v = Number(this.data.get(k) || 0) + 1; this.data.set(k, v); return v; }
  async incrby(k, n) { this.log('incrby', k, n); const v = Number(this.data.get(k) || 0) + n; this.data.set(k, v); return v; }
  async exists(k) { this.log('exists', k); return this.data.has(k) ? 1 : 0; }
  async hincrby(k, f, n) { this.log('hincrby', k, f, n); const h = this.data.get(k) || {}; h[f] = (h[f] || 0) + n; this.data.set(k, h); return h[f]; }
  async hset(k, obj) { this.log('hset', k, obj); this.data.set(k, { ...this.data.get(k), ...obj }); return Object.keys(obj).length; }
  async hsetnx(k, f, v) { this.log('hsetnx', k, f, v); const h = this.data.get(k) || {}; if (f in h) return 0; this.data.set(k, { ...h, [f]: v }); return 1; }
  async hgetall(k) { this.log('hgetall', k); return this.data.get(k) || null; }
  async hget(k, f) { this.log('hget', k, f); return this.data.get(k)?.[f] ?? null; }
  async hmget(k, ...f) { this.log('hmget', k, ...f); const h = this.data.get(k) || {}; return f.some((x) => x in h) ? Object.fromEntries(f.map((x) => [x, h[x] ?? null])) : null; }
  async hlen(k) { this.log('hlen', k); return Object.keys(this.data.get(k) || {}).length; }
  async hdel(k, ...f) { this.log('hdel', k, ...f); const h = { ...this.data.get(k) }; f.forEach((x) => delete h[x]); if (this.data.has(k)) this.data.set(k, h); return f.length; }
  async pfadd(k, v) { this.log('pfadd', k, v); const s = this.data.get(k) || new Set(); const had = s.has(v); s.add(v); this.data.set(k, s); return had ? 0 : 1; }
  async sadd(k, ...v) { this.log('sadd', k, ...v); const s = this.data.get(k) || new Set(); let n = 0; for (const x of v) if (!s.has(x)) { s.add(x); n += 1; } this.data.set(k, s); return n; }
  async srem(k, ...v) { this.log('srem', k, ...v); let n = 0; for (const x of v) if (this.data.get(k)?.delete(x)) n += 1; return n; }
  async smembers(k) { this.log('smembers', k); return [...(this.data.get(k) || [])]; }
  async zadd(k, ...args) {
    this.log('zadd', k, ...args);
    const opts = 'score' in args[0] ? {} : args.shift();
    const z = this.data.get(k) || new Map();
    for (const { score, member } of args) if (!opts.xx || z.has(member)) z.set(member, score);
    if (z.size) this.data.set(k, z);
    return null;
  }
  async zrange(k, from, to, opts = {}) {
    this.log('zrange', k, from, to, opts);
    const rows = [...(this.data.get(k) || new Map())].sort((a, b) => a[1] - b[1]);
    if (opts.byScore) return rows.filter(([, s]) => s >= from && s <= to).map(([m]) => m);
    return opts.withScores ? rows.flat() : rows.map(([m]) => m);
  }
  async zrem(k, ...members) { this.log('zrem', k, ...members); members.forEach((m) => this.data.get(k)?.delete(m)); return members.length; }
  async zmscore(k, members) { this.log('zmscore', k, members); return members.map((m) => this.data.get(k)?.get(m) ?? null); }
  async strlen(k) { this.log('strlen', k); return this.data.has(k) ? JSON.stringify(this.data.get(k)).length : 0; }
  async expire(k) { this.log('expire', k); return 1; }
  async scan() { this.log('scan'); return ['0', []]; }
  multi() { return this.pipeline(); }
  pipeline() {
    const ops = [];
    const p = new Proxy({}, {
      get: (_, name) => {
        if (name === 'exec') return async () => { const out = []; for (const [n, a] of ops) out.push(await this[n](...a)); return out; };
        return (...args) => { ops.push([name, args]); return p; };
      },
    });
    return p;
  }
}

export function freshEnv() {
  const redis = new FakeRedis();
  setRedisForTests(redis);
  resetRateLimitsForTests();
  resetAuthCachesForTests();
  resetCsmForTests();
  resetCatalogueForTests();
  return redis;
}

let ipCounter = 0;
export function req({ method = 'GET', query = {}, body, headers = {}, url = '/api/test', ip } = {}) {
  ipCounter += 1;
  return {
    method,
    query,
    body,
    url,
    headers: { 'x-forwarded-for': ip || `10.0.${Math.floor(ipCounter / 250)}.${ipCounter % 250}`, ...headers },
  };
}

export function res() {
  const r = {
    statusCode: 200,
    headers: {},
    body: undefined,
    headersSent: false,
    redirectedTo: null,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; return this; },
    getHeader(k) { return this.headers[k.toLowerCase()]; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; this.headersSent = true; return this; },
    send(b) { this.body = b; this.headersSent = true; return this; },
    end() { this.headersSent = true; return this; },
    redirect(c, to) { this.statusCode = c; this.redirectedTo = to; this.headersSent = true; return this; },
  };
  return r;
}

export function cookieFrom(r, name) {
  const list = [].concat(r.getHeader('Set-Cookie') || []);
  const hit = list.map(String).find((c) => c.startsWith(`${name}=`));
  return hit ? hit.split(';')[0].slice(name.length + 1) : null;
}
