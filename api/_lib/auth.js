// HMAC-signed session cookie that ties a Steam ID to the browser for 30 days.
// The cookie is HttpOnly and Secure (on HTTPS), so it is not accessible to JS.
//
// Token: `{steamId}.{issuedAt}.{sid}.{hmac}`. The random sid lets logout
// revoke exactly this session: it goes on a deny list in Redis until the
// token would have expired anyway. Tokens from before sids existed
// (`{steamId}.{issuedAt}.{hmac}`) are still accepted until they expire.
//
// Exports: setSessionCookie, clearSessionCookie, getSessionSteamId (async),
// revokeSession, plus the login-state helpers used by the Steam OpenID flow.
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { getRedis } from './redis.js';
import { knownPath } from '../../src/shared/pagePaths.js';

const COOKIE_NAME = 'cs2-session';
const STATE_COOKIE = 'cs2-login-state';
const MAX_AGE_S = 30 * 24 * 60 * 60;
const STATE_MAX_AGE_S = 10 * 60;
const STEAM_ID_RE = /^\d{17}$/;
const SID_RE = /^[a-f0-9]{32}$/;

// A revocation check costs one Redis read, so each warm instance remembers
// the answer this long. A revoked cookie can keep working on another warm
// instance for at most this long.
const REVOKE_CACHE_MS = 10 * 60 * 1000;
const revokeCache = new Map();
const DENY_KEY = (sid) => `skinroi:sess-deny:${sid}`;
export const SESSION_LIFE_S = MAX_AGE_S;
// When the account was deleted (delete-account.js): sessions and pairing codes
// from before that no longer count.
export const sessionsBeforeKey = (steamId) => `skinroi:sess-before:${steamId}`;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error('SESSION_SECRET env var is not set');
  return s;
}

function hmac(payload) {
  return createHmac('sha256', secret()).update(payload).digest('hex');
}

export function safeEqual(a, b) {
  const x = Buffer.from(String(a ?? ''));
  const y = Buffer.from(String(b ?? ''));
  return x.length === y.length && timingSafeEqual(x, y);
}

export function signSession(steamId, now = Date.now()) {
  const sid = randomBytes(16).toString('hex');
  const payload = `${steamId}.${now}.${sid}`;
  return `${payload}.${hmac(payload)}`;
}

// { steamId, issuedAt, sid } for a valid, unexpired token, else null.
// Doesn't look at the deny list (see getSessionSteamId).
export function verifyToken(token, now = Date.now()) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3 && parts.length !== 4) return null;
  const sig = parts.pop();
  const [steamId, ts, sid = null] = parts;
  if (!STEAM_ID_RE.test(steamId) || !/^\d+$/.test(ts)) return null;
  if (sid !== null && !SID_RE.test(sid)) return null;
  if (!safeEqual(sig, hmac(parts.join('.')))) return null;
  const issuedAt = parseInt(ts, 10);
  if (now - issuedAt > MAX_AGE_S * 1000 || issuedAt - now > 60_000) return null;
  return { steamId, issuedAt, sid };
}

export function parseCookies(str = '') {
  return Object.fromEntries(
    String(str).split(';')
      .map(c => c.trim().split('='))
      .filter(([k]) => k)
      .map(([k, ...v]) => [k.trim(), v.join('=').trim()])
  );
}

function isSecure() {
  return (process.env.APP_URL || '').startsWith('https');
}

function cookie(name, value, maxAge) {
  return `${name}=${value}; HttpOnly; Path=/; Max-Age=${maxAge}; SameSite=Lax${isSecure() ? '; Secure' : ''}`;
}

// Adds a Set-Cookie header without dropping ones already set on `res`.
export function appendCookie(res, value) {
  const prev = res.getHeader?.('Set-Cookie');
  const list = prev == null ? [] : Array.isArray(prev) ? prev : [String(prev)];
  res.setHeader('Set-Cookie', [...list, value]);
}

export function setSessionCookie(res, steamId) {
  appendCookie(res, cookie(COOKIE_NAME, signSession(steamId), MAX_AGE_S));
}

export function clearSessionCookie(res) {
  appendCookie(res, cookie(COOKIE_NAME, '', 0));
}

// `fresh` skips a remembered "still fine".
async function isRevoked({ steamId, issuedAt, sid }, fresh) {
  const id = sid || `${steamId}.${issuedAt}`;
  const hit = revokeCache.get(id);
  if (hit && (hit.revoked || !fresh) && Date.now() - hit.at < REVOKE_CACHE_MS) return hit.revoked;
  let revoked = false;
  try {
    const [denied, before] = await getRedis().mget(DENY_KEY(id), sessionsBeforeKey(steamId));
    revoked = !!denied || issuedAt <= Number(before || 0);
  } catch (err) {
    // Redis down: keep the site usable rather than logging everyone out.
    console.warn('[auth] revocation check failed:', err?.message || err);
    return false;
  }
  if (revokeCache.size > 5000) revokeCache.clear();
  revokeCache.set(id, { revoked, at: Date.now() });
  return revoked;
}

// The signed-in Steam ID, or null. Async because a logged-out session's id
// is checked against the deny list. A request that saves something always asks
// Redis, so a browser still open on a deleted account can't bring it back.
export async function getSessionSteamId(req, { fresh = !['GET', 'HEAD', undefined].includes(req?.method) } = {}) {
  const session = verifyToken(parseCookies(req?.headers?.cookie)[COOKIE_NAME] || null);
  if (!session) return null;
  if (await isRevoked(session, fresh)) return null;
  return session.steamId;
}

// Logout: this cookie's session stops working everywhere, not only in this
// browser (a copied cookie is useless afterwards).
export async function revokeSession(req) {
  const session = verifyToken(parseCookies(req?.headers?.cookie)[COOKIE_NAME] || null);
  if (!session?.sid) return false;
  const ttl = Math.max(60, Math.ceil((session.issuedAt + MAX_AGE_S * 1000 - Date.now()) / 1000));
  await getRedis().set(DENY_KEY(session.sid), 1, { ex: ttl });
  revokeCache.set(session.sid, { revoked: true, at: Date.now() });
  return true;
}

// ── Login state (stops login CSRF) ──────────────────────────────────────────
// /api/auth/steam puts a random state in a short-lived cookie and in the
// OpenID return_to URL (which Steam signs). The callback only accepts a
// response whose return_to carries the same state as this browser's cookie.

export function newLoginState() {
  return randomBytes(16).toString('hex');
}

// `source` and `campaign` (where the visitor came from, for the owner's
// sign-ups-per-source count) and `next` (the page to come back to) ride along in
// the same cookie: "{state}.{src}.{cmp}.{next}". The first two are short
// [a-z0-9_-] labels, never anything about the person; next is one of the app's
// own addresses without its slash, so a sign-in can't be sent to another site.
const LABEL_RE = /^[a-z0-9_-]{0,32}$/;

export function setLoginStateCookie(res, state, { source = '', campaign = '', next = '/' } = {}) {
  const src = LABEL_RE.test(source) ? source : '';
  const cmp = LABEL_RE.test(campaign) ? campaign : '';
  const page = knownPath(next).slice(1);
  const value = [state, src, cmp, page].join('.').replace(/\.+$/, '');
  appendCookie(res, cookie(STATE_COOKIE, value, STATE_MAX_AGE_S));
}

export function clearLoginStateCookie(res) {
  appendCookie(res, cookie(STATE_COOKIE, '', 0));
}

function loginCookieParts(req) {
  return String(parseCookies(req?.headers?.cookie)[STATE_COOKIE] || '').split('.');
}

export function getLoginState(req) {
  const [v] = loginCookieParts(req);
  return SID_RE.test(v) ? v : null;
}

// { source, campaign } saved by /api/auth/steam, '' when unknown.
export function getLoginSource(req) {
  const [, src = '', cmp = ''] = loginCookieParts(req);
  return {
    source: LABEL_RE.test(src) ? src : '',
    campaign: LABEL_RE.test(cmp) ? cmp : '',
  };
}

// The page the sign-in was started on, "/" when unknown.
export function getLoginNext(req) {
  return knownPath(`/${loginCookieParts(req)[3] || ''}`);
}

export function resetAuthCachesForTests() {
  revokeCache.clear();
}

// The site's own origin, as Steam sees it in OpenID return_to / realm.
export function appBaseUrl() {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
}
