// Shared Upstash Redis client factory. Cached at the module level so warm
// serverless instances reuse the same TCP connection between invocations.
//
// Dev database: when DEV_REDIS_REST_URL / DEV_REDIS_REST_TOKEN are set and
// this isn't production (VERCEL_ENV is "development" under `vercel dev`,
// "preview" on preview deploys), everything goes to that database instead of
// the production one. Local testing then neither eats the production free
// plan's quota nor overwrites the real portfolio. Set the two variables in the
// Vercel project for Development (and Preview) only, so `vercel env pull`
// brings them and production never sees them.

import { Redis } from '@upstash/redis';

let _client = null;

// { url, token, dev } for the database this instance should use, or null.
export function redisConfig(env = process.env) {
  if (env.VERCEL_ENV !== 'production' && env.DEV_REDIS_REST_URL && env.DEV_REDIS_REST_TOKEN) {
    return { url: env.DEV_REDIS_REST_URL, token: env.DEV_REDIS_REST_TOKEN, dev: true };
  }
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || env.STORAGE_KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || env.STORAGE_KV_REST_API_TOKEN;
  return url && token ? { url, token, dev: false } : null;
}

// Tests swap in an in-memory fake so they never reach a real database.
export function setRedisForTests(client) {
  _client = client;
}

export function getRedis() {
  if (_client) return _client;
  const config = redisConfig();
  if (!config) {
    throw new Error(
      'Upstash Redis env vars missing — expected UPSTASH_REDIS_REST_URL/TOKEN ' +
        'or KV_REST_API_URL/TOKEN. Configure via Vercel → Storage → Upstash.'
    );
  }
  if (config.dev) console.log('[redis] using the dev database (DEV_REDIS_REST_URL)');
  _client = new Redis({ url: config.url, token: config.token });
  return _client;
}
