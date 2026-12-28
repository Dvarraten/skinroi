// Account settings that follow the user between devices (the Settings page):
// skinroi:settings:{steamId}. GET /api/items returns them with the portfolio,
// so reading them costs no extra command; POST /api/items?settings=1 saves
// { settings }. The last save wins. Theme and Hide amounts stay per browser.
import { getSessionSteamId } from './auth.js';
import { getRedis } from './redis.js';

export const settingsKey = (steamId) => `skinroi:settings:${steamId}`;

const FLAGS = ['cnyForChinaMarkets', 'youpinDefaultOnTrades', 'csfloatAutoSync'];
const MARKET_RE = /^[a-z0-9]{2,20}$/;
const MAX_FEES = 40;

// Only known settings with sensible values are stored.
export function cleanSettings(raw) {
  const out = {};
  for (const k of FLAGS) if (typeof raw?.[k] === 'boolean') out[k] = raw[k];
  if (MARKET_RE.test(raw?.defaultSellPlatform || '')) out.defaultSellPlatform = raw.defaultSellPlatform;
  if (/^[A-Z]{3}$/.test(raw?.currency || '')) out.currency = raw.currency;
  if (raw?.balanceAdjust === null || (Number.isFinite(raw?.balanceAdjust) && Math.abs(raw.balanceAdjust) < 1e9)) {
    out.balanceAdjust = raw.balanceAdjust;
  }
  if (raw?.minTradeUsd === null || (Number.isFinite(raw?.minTradeUsd) && raw.minTradeUsd > 0 && raw.minTradeUsd <= 1e6)) {
    out.minTradeUsd = raw.minTradeUsd;
  }
  if (['item', 'trade'].includes(raw?.minTradeBy)) out.minTradeBy = raw.minTradeBy;
  if (raw?.fees && typeof raw.fees === 'object') {
    out.fees = Object.fromEntries(Object.entries(raw.fees)
      .filter(([m, v]) => MARKET_RE.test(m) && v !== '' && v != null && Number(v) >= 0 && Number(v) <= 100)
      .slice(0, MAX_FEES)
      .map(([m, v]) => [m, Number(v)]));
  }
  return out;
}

export async function handleSettings(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const steamId = await getSessionSteamId(req);
  if (!steamId) return res.status(401).json({ error: 'not authenticated' });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method not allowed' });
  }
  const settings = cleanSettings(req.body?.settings);
  if (!Object.keys(settings).length) return res.status(400).json({ error: 'settings missing' });
  await getRedis().set(settingsKey(steamId), settings);
  return res.json({ ok: true, settings });
}
