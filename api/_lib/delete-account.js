// Delete account (Settings): erases everything SkinROI has saved for a Steam ID.
// DELETE /api/auth/me, for the signed-in account only.
//
// A new key that holds something about one user must be added to accountKeys, or
// it is left behind. `npm run test:api` fails when a key in the code isn't known.
//
// What is left afterwards:
//   skinroi:sess-before:{steamId}  the time of the deletion, 30 days: sign-ins from
//                                  before it stop working, so another browser or the
//                                  extension can't save the old data again
//   backup:{day}:…                 the daily backups, which run out after 30 days
//                                  (backup:latest:… has no end date, so it goes now)
//   daily totals                   can't be traced to an account
import { SESSION_LIFE_S, clearSessionCookie, getSessionSteamId, sessionsBeforeKey } from './auth.js';
import { ACCOUNTS_CACHE, PORTFOLIOS } from './accounts.js';
import { TO_FORGET, forgetBackups } from './backup.js';
import { extSecretKey } from './extension-store.js';
import { rateLimit } from './rate-limit.js';
import { getRedis } from './redis.js';
import { serverErrorText } from './sentry.js';
import { JOINED, SEEN, USERS } from './stats.js';

const DAY_MS = 86400000;
const WATCH_DAYS = 46; // CSFloat Watch keeps a day's alerts for 45 days

// Every key that belongs to one account by its Steam ID.
export function accountKeys(id, now = Date.now()) {
  const days = Array.from({ length: WATCH_DAYS }, (_, i) => new Date(now - i * DAY_MS).toISOString().slice(0, 10));
  return [
    `skinroi:items:${id}`,
    `skinroi:items-ver:${id}`,
    `cs2-tracker:items:${id}`, // from before the rename; would be moved back on the next sign-in
    `skinroi:valuehist:${id}`,
    `skinroi:settings:${id}`,
    `skinroi:sync:${id}:state`,
    `skinroi:sellprices:${id}`,
    `skinroi:profile:${id}`,
    `skinroi:ext-info:${id}`,
    `skinroi:conn:${id}`,
    `skinroi:csfloat:trades:${id}`,
    `skinroi:csfloat:trades-fail:${id}`,
    `skinroi:csfloat:trades-info:${id}`,
    `skinroi:steaminv:${id}`,
    `skinroi:steaminv-ext:${id}`,
    `skinroi:pub:${id}`,
    `skinroi:stats:acct:${id}`,
    `skinroi:stats:visit:${id}`,
    `skinroi:watch:cfg:${id}`,
    `skinroi:watch:log:${id}`,
    `skinroi:watch:limits:${id}`,
    `skinroi:watch:undercut:${id}`,
    `skinroi:watch:stall:${id}`,
    ...days.map((day) => `skinroi:watch:day:${id}:${day}`),
  ];
}

export async function deleteAccount(steamId, now = Date.now()) {
  const id = String(steamId);
  const redis = getRedis();
  const [ext, collection] = await redis.mget(`skinroi:ext-info:${id}`, `skinroi:pub:${id}`);
  const keys = accountKeys(id, now);
  if (ext?.secret) keys.push(extSecretKey(ext.secret));
  if (collection?.name) {
    keys.push(`skinroi:pub-page:${collection.name}`);
    if (String(await redis.get(`skinroi:pub-name:${collection.name}`)) === id) keys.push(`skinroi:pub-name:${collection.name}`);
  }
  // One transaction: either everything goes or, on an error, nothing has changed
  // and the user can try again.
  await redis.multi()
    .set(sessionsBeforeKey(id), now, { ex: SESSION_LIFE_S })
    .del(...keys, ACCOUNTS_CACHE)
    .srem(USERS, id)
    .zrem(JOINED, id)
    .zrem(SEEN, id)
    .hdel(PORTFOLIOS, id)
    .sadd(TO_FORGET, id)
    .exec();
  await forgetBackups(id);
}

export async function handleDeleteAccount(req, res) {
  if (!rateLimit(req, res, 'delete-account', { limit: 5 })) return undefined;
  const steamId = await getSessionSteamId(req);
  if (!steamId) return res.status(401).json({ error: 'not authenticated' });
  try {
    await deleteAccount(steamId);
  } catch (err) {
    console.error('[account] delete failed:', err);
    return res.status(503).json({ error: serverErrorText(err) });
  }
  clearSessionCookie(res);
  return res.json({ ok: true });
}
