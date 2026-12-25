// Fetches a Steam user's display name and avatar URL from the public profile
// XML endpoint and caches the result in Redis. After 24 hours it is read again,
// but the sign-in check waits for this, so a slow Steam only holds it up briefly:
// the saved profile is used and the next visit tries again.
import { getRedis } from './redis.js';

const FRESH_MS = 24 * 60 * 60 * 1000;
const PROFILE_TTL = 30 * 86400; // how long a profile is kept, in seconds
const REFRESH_WAIT_MS = 400;

function redisOrNull() {
  try { return getRedis(); } catch { return null; }
}

// Pulls the avatar + name out of either the ?xml=1 response or the normal
// profile HTML. Steam sometimes drops the CDATA wrapper or serves the HTML
// page instead of XML, so both shapes are accepted.
export function parseProfile(text) {
  const tag = (name) =>
    text.match(new RegExp(`<${name}>\\s*(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?\\s*</${name}>`))?.[1]?.trim() || null;
  const avatarUrl =
    tag('avatarFull') ||
    tag('avatarMedium') ||
    text.match(/<link rel="image_src" href="([^"]+)"/)?.[1] ||
    text.match(/<meta property="og:image" content="([^"]+)"/)?.[1] ||
    null;
  const personaName =
    tag('steamID') ||
    text.match(/<span class="actual_persona_name">([^<]+)<\/span>/)?.[1] ||
    null;
  return { avatarUrl, personaName };
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  return res.ok ? res.text() : '';
}

async function fetchFromSteam(steamId) {
  const base = `https://steamcommunity.com/profiles/${steamId}`;
  try {
    const profile = parseProfile(await fetchText(`${base}/?xml=1`));
    if (profile.avatarUrl) return profile;
    // XML gave nothing usable: try the regular profile page.
    const fromHtml = parseProfile(await fetchText(`${base}/`));
    return {
      avatarUrl: fromHtml.avatarUrl,
      personaName: profile.personaName || fromHtml.personaName,
    };
  } catch {
    return { avatarUrl: null, personaName: null };
  }
}

export async function getProfile(steamId, now = Date.now()) {
  const redis = redisOrNull();
  const key = `skinroi:profile:${steamId}`;

  const cached = redis ? await redis.get(key).catch(() => null) : null;
  const saved = cached && { avatarUrl: cached.avatarUrl, personaName: cached.personaName };
  if (saved && now - (cached.at || 0) < FRESH_MS) return saved;

  const refresh = fetchFromSteam(steamId).then(async (profile) => {
    if (!profile.avatarUrl) return saved || profile;
    if (redis) await redis.set(key, { ...profile, at: now }, { ex: PROFILE_TTL }).catch(() => {});
    return profile;
  });
  if (!saved) return refresh;

  let timer;
  const wait = new Promise((resolve) => { timer = setTimeout(resolve, REFRESH_WAIT_MS, saved); });
  return Promise.race([refresh, wait]).finally(() => clearTimeout(timer));
}
