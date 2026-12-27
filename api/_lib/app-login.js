// Steam sign-in from the installed iPhone app. iOS may show Steam's page in a
// Safari sheet that doesn't share the app's cookies, so the callback can't see
// which browser started the sign-in. Such a callback signs nobody in: it shows
// a 6-digit code, and the app trades the code plus its own login-state cookie
// for the session.
//
// Why a code the person types: without it, anyone could send a friend a Steam
// link from their own sign-in and be let in as that friend.
import { randomInt } from 'crypto';
import { getRedis } from './redis.js';
import { safeEqual } from './auth.js';

const KEY = (state) => `skinroi:app-login:${state}`;
const TRIES_KEY = (state) => `skinroi:app-login-tries:${state}`;
const STATE_RE = /^[a-f0-9]{32}$/;
const START_TTL_S = 10 * 60; // as long as the login-state cookie
const CODE_TTL_S = 5 * 60;
const MAX_TRIES = 5;

export async function startAppLogin(state) {
  await getRedis().set(KEY(state), { waiting: true }, { ex: START_TTL_S });
}

export async function isAppLogin(state) {
  if (!STATE_RE.test(state)) return false;
  return !!(await getRedis().get(KEY(state)))?.waiting;
}

// Steam confirmed `steamId` for this sign-in. Returns the code to show.
export async function finishAppLogin(state, steamId) {
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  await getRedis().set(KEY(state), { steamId, code: `c${code}` }, { ex: CODE_TTL_S });
  return code;
}

// { steamId } once, for the right code from the browser that started; else { error }.
export async function claimAppLogin(state, code) {
  const gone = { error: 'That code has expired. Sign in again.' };
  if (!state) return gone;
  const redis = getRedis();
  const row = await redis.get(KEY(state));
  if (!row?.steamId) return gone;
  const tries = await redis.incr(TRIES_KEY(state));
  if (tries === 1) await redis.expire(TRIES_KEY(state), START_TTL_S);
  if (tries > MAX_TRIES) {
    await redis.del(KEY(state));
    return gone;
  }
  if (!safeEqual(`c${code}`, row.code)) return { error: 'Wrong code. Check it and try again.' };
  // Whoever deletes it gets it, so a code works once.
  return (await redis.del(KEY(state))) ? { steamId: row.steamId } : gone;
}

export const codePage = (code) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>SkinROI sign-in code</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 80vh; display: grid; place-content: center; gap: 12px; padding: 24px; text-align: center; font: 16px/1.5 system-ui, sans-serif; }
  h1 { margin: 0; font-size: 18px; font-weight: 600; }
  p { margin: 0 auto; max-width: 30ch; }
  .code { font: 600 44px/1.3 ui-monospace, monospace; letter-spacing: 0.12em; user-select: all; -webkit-user-select: all; }
  .small { font-size: 14px; opacity: 0.7; }
</style>
</head>
<body>
<h1>Your sign-in code</h1>
<p class="code">${code}</p>
<p>Close this page and type the code in the SkinROI app.</p>
<p class="small">Never give it to anyone. If someone sent you here, close the page.</p>
</body>
</html>
`;
