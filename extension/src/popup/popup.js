// Popup controller: the small window behind the extension icon.
// Four views: Access (the browser has switched off Steam or SkinROI), Connect
// (not paired yet), Status (paired: is it working, check now, the last 7 days
// and what became of each recent trade) and Settings (account, disconnect,
// developer options).

import { ALLOWED_BASE_URLS, DEFAULT_BASE_URL, EXT_VERSION, HAS_DEV_ADDRESSES, POLL_INTERVAL_MIN, isAllowedBaseUrl } from '../lib/config.js';
import {
  getPairing,
  savePairing,
  clearPairing,
  setBaseUrl,
  getActivity,
  getLastPoll,
  getRecentTrades,
  getTradeStatusCache,
  saveTradeStatusCache,
  getVerboseLogging,
  setVerboseLogging,
} from '../lib/storage.js';
import { claimCode, getTradeStatus, revokePairing } from '../lib/skinroi.js';
import { getSteamIdFromCookie } from '../lib/steam.js';
import { csfloatPausedUntil } from '../lib/csfloat.js';
import { hasSiteAccess, requestSiteAccess } from '../lib/access.js';

const STEAM_LOGIN_URL = 'https://steamcommunity.com/login/home/';
const DAY_MS = 24 * 60 * 60 * 1000;

const $ = (sel) => document.querySelector(sel);
const show = (el, on) => el.classList.toggle('hidden', !on);
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

let settingsOpen = false;
let paired = false;
let baseUrl = DEFAULT_BASE_URL;

const clock = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
// "14:05" today, "Nov 12" on other days.
const shortWhen = (t) => {
  const d = new Date(t);
  return d.toDateString() === new Date().toDateString()
    ? clock(t)
    : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
};
const ago = (t) => {
  const min = Math.round((Date.now() - t) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};

const openTab = (url) => chrome.tabs.create({ url });
// ?page= opens that page of the app (App.js reads it once).
const openSite = (page) => openTab(page ? `${baseUrl}/?page=${page}` : baseUrl);

// Portfolio values are kept in USD.
const usd = (v) => `$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const signedUsd = (v) => (Math.abs(v) < 0.005 ? usd(0) : `${v > 0 ? '+' : '−'}${usd(v)}`);
const pct = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v) < 10 ? Math.abs(v).toFixed(1) : Math.round(Math.abs(v))}%`;
const toneOf = (v) => (v == null || Math.abs(v) < 0.005 ? '' : v > 0 ? 'profit' : 'loss');
// "24m", "5h", "3d" since the trade: the row's meta line is short on room.
const shortAgo = (t) => {
  const min = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (min < 60) return `${Math.max(1, min)}m`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h}h` : `${Math.round(h / 24)}d`;
};
const holdLeft = (t) => {
  const left = t - Date.now();
  if (left <= 0) return null;
  const d = Math.floor(left / DAY_MS);
  return d > 0 ? `${d}d` : `${Math.max(1, Math.round(left / 3600000))}h`;
};

// ── Views ───────────────────────────────────────────────────────────────────

async function render() {
  const pairing = await getPairing();
  baseUrl = pairing.baseUrl || DEFAULT_BASE_URL;
  paired = !!(pairing.secret && pairing.steamId);

  const access = await hasSiteAccess(baseUrl);

  show($('#settings-view'), settingsOpen);
  show($('#access-view'), !settingsOpen && !access);
  show($('#connect-view'), !settingsOpen && access && !paired);
  show($('#status-view'), !settingsOpen && access && paired);
  $('#settings-toggle').setAttribute('aria-expanded', String(settingsOpen));
  $('#settings-toggle').title = settingsOpen ? 'Close settings' : 'Settings';
  $('#settings-toggle').setAttribute('aria-label', settingsOpen ? 'Close settings' : 'Settings');

  if (settingsOpen) return renderSettings(pairing);
  if (!access) return undefined;
  if (paired) return renderStatus(pairing);
  $('#code-input').focus();
  return undefined;
}

async function renderSettings({ steamId, pairedAt }) {
  show($('#account-block'), paired);
  $('#steam-id').textContent = steamId || '';
  $('#paired-at').textContent = pairedAt
    ? new Date(pairedAt).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' })
    : '—';
  show($('#unpair'), true);
  show($('#unpair-confirm'), false);
  show($('#base-url-field'), HAS_DEV_ADDRESSES);
  $('#base-url').value = baseUrl;
  $('#verbose-logging').checked = await getVerboseLogging();
  $('#version').textContent = `SkinROI Sync ${EXT_VERSION}`;
}

// What the status line says, worst problem first. `action` is a button that
// fixes it; without one the user only has to wait.
function statusFrom({ steamId, cookieSteamId, lastPoll, lastError }) {
  if (!cookieSteamId) {
    return {
      tone: 'warn',
      title: 'Sign in to Steam',
      detail: 'Trades can be read once this browser is signed in to Steam.',
      action: { label: 'Open Steam', url: STEAM_LOGIN_URL },
    };
  }
  if (cookieSteamId !== steamId) {
    return {
      tone: 'bad',
      title: 'Wrong Steam account',
      detail: 'This browser is signed in to another Steam account than the one connected to SkinROI. Nothing is synced until they match.',
      action: { label: 'Open Steam', url: STEAM_LOGIN_URL },
    };
  }
  if (lastPoll && !lastPoll.ok) {
    if (lastPoll.reason === 'push_failed') {
      return {
        tone: 'bad',
        title: "Can't reach SkinROI",
        detail: `${String(lastError || 'The last sync was not accepted').replace(/[.\s]+$/, '')}. Tried ${ago(lastPoll.at)}.`,
      };
    }
    if (lastPoll.reason === 'no_token') {
      return {
        tone: 'warn',
        title: 'Sign in to Steam again',
        detail: `Steam didn't give this browser access to your trades, which usually means the Steam session ran out. Open Steam, sign in, then press Check for trades now. Tried ${ago(lastPoll.at)}.`,
        action: { label: 'Open Steam', url: STEAM_LOGIN_URL },
      };
    }
    return {
      tone: 'warn',
      title: "Steam didn't answer",
      detail: `Tried ${ago(lastPoll.at)}. The next try is within ${POLL_INTERVAL_MIN} minutes.`,
    };
  }
  return {
    tone: 'ok',
    title: 'Syncing your trades',
    detail: lastPoll
      ? `Checked ${ago(lastPoll.at)}. Checks every ${POLL_INTERVAL_MIN} minutes.`
      : 'The first check starts within a minute.',
  };
}

async function renderStatus({ steamId }) {
  const [cookieSteamId, lastPoll, activity, pausedUntil] = await Promise.all([
    getSteamIdFromCookie(),
    getLastPoll(),
    getActivity(),
    csfloatPausedUntil(),
  ]);
  const lastError = activity.find((e) => e.kind === 'error')?.message || '';
  const status = statusFrom({ steamId, cookieSteamId, lastPoll, lastError });

  $('#status-dot').className = `dot ${status.tone}`;
  $('#status-title').textContent = status.title;
  $('#status-detail').textContent = status.detail;

  // A problem the user can fix gets the filled button; checking again comes second.
  const actionBtn = $('#status-action');
  show(actionBtn, !!status.action);
  if (status.action) {
    actionBtn.textContent = status.action.label;
    actionBtn.onclick = () => openTab(status.action.url);
  }
  actionShown = !!status.action;

  const note = $('#csfloat-note');
  show(note, !!pausedUntil);
  if (pausedUntil) {
    note.textContent = `CSFloat asked us to slow down, so its prices and listings are paused until ${clock(pausedUntil)}. Trades still sync.`;
  }

  renderProblems(activity);
  await renderTrades(activity);
}

// ── Recent trades ───────────────────────────────────────────────────────────

const STATUS_FRESH_MS = 30 * 1000;
const STEAM_IMG = 'https://community.akamai.steamstatic.com/economy/image/';
const WEARS = { 'Factory New': 'FN', 'Minimal Wear': 'MW', 'Field-Tested': 'FT', 'Well-Worn': 'WW', 'Battle-Scarred': 'BS' };
const MARKETS = {
  csfloat: 'CSFloat', youpin: 'Youpin', buff163: 'Buff163', dmarket: 'DMarket', skinport: 'Skinport', csmoney: 'CS.MONEY',
};
const ICONS = new Set(['csfloat', 'youpin', 'buff163', 'dmarket', 'skinport', 'csmoney']);
const SVG_NS = 'http://www.w3.org/2000/svg';
let actionShown = false;
let statusLoading = false;
// Set after Check now: ask SkinROI again even if the last answer is fresh.
let forceStatus = false;

function splitName(name = '') {
  const m = name.match(/^(.*) \((Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)$/);
  return m ? { base: m[1], wear: WEARS[m[2]] } : { base: name, wear: null };
}

const iconSrc = (url) => {
  if (!url) return '';
  // Only Steam's own pictures.
  if (/^https?:/.test(url)) return /^https:\/\/[a-z0-9.-]+\.steamstatic\.com\//.test(url) ? url : '';
  return `${STEAM_IMG}${url}/96fx96f`;
};

function arrow(incoming, swap) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '3');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', swap ? 'M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4' : incoming ? 'M17 7 7 17M17 17H7V7' : 'M7 17 17 7M7 7h10v10');
  svg.appendChild(path);
  return svg;
}

// The items the backend took in lately, newest first. Older builds logged
// pushes without asset ids; those still show, just without a status.
function tradeRows(recent, activity) {
  if (recent.length > 0) return recent;
  const rows = [];
  for (const entry of activity) {
    if (entry.kind !== 'push' || !Array.isArray(entry.items)) continue;
    for (const item of entry.items) rows.push({ ...item, at: entry.at });
  }
  return rows.slice(0, 30);
}

const rowKey = (r) => (r.assetid ? `${r.type}:${r.assetid}` : null);

// Colour of the corner badge: blue for an added item, green / red by a sale's
// profit, amber while it waits for the user, grey otherwise (Trades' Recent activity).
function badgeColor(st) {
  if (!st) return 'var(--neutral-badge)';
  if (st.status === 'waiting') return 'var(--warn)';
  if (st.status === 'added') return 'var(--added)';
  if (st.status === 'sold') {
    const tone = toneOf(st.profit);
    return tone ? `var(--${tone})` : 'var(--neutral-badge)';
  }
  return 'var(--neutral-badge)';
}

function sideFor(st, loading) {
  const side = el('span', 'side');
  if (!st) {
    if (loading) side.append(el('span', 'skeleton'), el('span', 'skeleton short'));
    return side;
  }
  switch (st.status) {
    case 'waiting':
      side.append(el('span', 'pill waiting', 'Waiting'), el('span', 'side-sub', 'in Trades'));
      break;
    case 'added': {
      side.append(el('span', 'side-main', st.cost != null ? usd(st.cost) : '—'));
      if (st.unrealized != null) {
        const sub = el('span', `side-sub mono ${toneOf(st.unrealized)}`, signedUsd(st.unrealized));
        sub.title = `Worth ${usd(st.value)} now: the lowest CSFloat listing after its fee`;
        side.append(sub);
      } else {
        side.append(el('span', 'side-sub', st.swap ? 'cost' : 'bought for'));
      }
      break;
    }
    case 'sold':
      if (st.swap && !st.profit) {
        side.append(el('span', 'pill quiet', 'Swapped'));
      } else if (st.profit != null) {
        const main = el('span', `side-main ${toneOf(st.profit)}`, signedUsd(st.profit));
        main.title = st.swap ? 'Profit on the swap' : 'Profit after the marketplace\'s sell fee';
        side.append(main, el('span', 'side-sub mono', st.profitPercent != null ? pct(st.profitPercent) : 'sold'));
      } else {
        side.append(el('span', 'side-main', st.salePrice != null ? usd(st.salePrice) : 'Sold'), el('span', 'side-sub', 'no cost'));
      }
      break;
    case 'unsold':
      side.append(el('span', 'pill quiet', 'Not marked sold'));
      break;
    case 'skipped':
      side.append(el('span', 'pill quiet', 'Skipped'));
      break;
    default:
      side.append(el('span', 'pill quiet', 'Not in SkinROI'));
  }
  return side;
}

function tradeRow(row, st, loading) {
  const incoming = row.type === 'incoming';
  const name = row.marketHashName || 'Unknown item';
  const { base, wear } = splitName(name);
  const li = el('li');
  const btn = el('button', 'trade');
  btn.type = 'button';
  btn.title = name;
  btn.addEventListener('click', () => openSite(st?.status === 'waiting' ? 'trades' : st?.status === 'added' || st?.status === 'sold' ? 'portfolio' : 'trades'));

  const thumb = el('span', 'thumb');
  const img = el('span', 'thumb-img');
  const src = iconSrc(row.iconUrl);
  if (src) {
    const pic = el('img');
    pic.src = src;
    pic.alt = '';
    pic.loading = 'lazy';
    img.appendChild(pic);
  }
  const badge = el('span', 'badge');
  badge.style.backgroundColor = badgeColor(st);
  badge.appendChild(arrow(incoming, st?.swap));
  badge.title = `${incoming ? 'Received' : 'Sent'}${st?.swap ? ' in a swap' : ''}`;
  thumb.append(img, badge);

  const main = el('span', 'main');
  main.appendChild(el('span', 'name', base));
  const meta = el('span', 'meta');
  const bits = [];
  const float = typeof row.floatValue === 'number' ? row.floatValue.toFixed(4) : null;
  if (st?.pattern) {
    // Fade % or blue %, worked out by SkinROI from the paint seed. The line is
    // too short for all three, so wear and float are on hover then.
    const pattern = el('span', '', st.pattern);
    pattern.title = [wear, float && `float ${float}`].filter(Boolean).join(', ');
    bits.push(pattern);
  } else {
    if (wear) bits.push(el('span', '', wear));
    // A swap's own words take the float's room.
    if (float && !st?.swap) bits.push(el('span', 'mono', float));
  }
  const at = row.detectedAt ? new Date(row.detectedAt).getTime() : row.at;
  const when = el('span', '', shortAgo(Number.isNaN(at) ? row.at : at));
  when.title = new Date(Number.isNaN(at) ? row.at : at).toLocaleString();
  bits.push(when);
  const hold = st?.holdEndsAt ? holdLeft(st.holdEndsAt) : null;
  if (hold) {
    const h = el('span', '', `hold ${hold}`);
    h.title = 'Steam trade protection: can\'t be traded or sold until then';
    bits.push(h);
  }
  bits.forEach((b, i) => {
    if (i > 0) meta.appendChild(el('span', 'sep', '·'));
    meta.appendChild(b);
  });
  const market = st?.platform && String(st.platform).toLowerCase();
  if (market && (st.status === 'added' || st.status === 'sold')) {
    if (ICONS.has(market)) {
      const icon = el('img', 'market');
      icon.src = `markets/${market}.webp`;
      icon.alt = MARKETS[market];
      icon.title = st.status === 'sold' ? `Sold on ${MARKETS[market]}` : `Bought on ${MARKETS[market]}`;
      meta.prepend(icon);
    }
  }
  if (st?.swap) {
    // Before the rest, so it is never the part that gets cut off.
    const swap = el('span', 'swap', incoming ? 'Swapped in' : 'Swapped out');
    meta.prepend(swap, el('span', 'sep', '·'));
  }
  if (st?.auto) {
    const bolt = el('span', 'bolt', '⚡');
    bolt.title = 'Done automatically from your CSFloat trades';
    meta.prepend(bolt);
  }
  main.appendChild(meta);

  btn.append(thumb, main, sideFor(st, loading));
  li.appendChild(btn);
  return li;
}

function renderStats(summary) {
  const waiting = summary?.waiting;
  const w = $('#waiting-count');
  w.textContent = waiting != null ? String(waiting) : '–';
  w.classList.toggle('waiting', waiting > 0);
  const p = $('#profit-7d');
  p.textContent = summary ? signedUsd(summary.profit) : '–';
  p.className = `stat-value mono ${summary ? toneOf(summary.profit) : ''}`;
  $('#profit-label').textContent = summary ? `Profit, ${summary.days} days` : 'Profit, 7 days';
  $('#profit-7d').title = summary ? `${summary.sold} sold in the last ${summary.days} days, after sell fees` : '';
  $('#holding-count').textContent = summary?.holding != null ? String(summary.holding) : '–';

  const open = $('#open-site');
  const review = !actionShown && waiting > 0;
  open.classList.toggle('primary', review);
  open.textContent = review ? `Review ${waiting} waiting trade${waiting === 1 ? '' : 's'}` : 'Open SkinROI';
  open.onclick = () => openSite(review ? 'trades' : null);
}

function drawTrades(rows, cache, loading) {
  const byKey = new Map((cache?.results || []).map((r) => [r.key, r]));
  const ul = $('#activity');
  ul.replaceChildren();
  $('#recent-count').textContent = rows.length > 0 ? `last ${rows.length}` : '';
  if (rows.length === 0) {
    const li = el('li', 'empty');
    li.append(
      el('p', 'empty-title', 'No trades yet'),
      el('p', 'empty-text', `A trade you accept on Steam shows up here within ${POLL_INTERVAL_MIN} minutes.`),
    );
    ul.appendChild(li);
  }
  for (const row of rows) {
    const key = rowKey(row);
    ul.appendChild(tradeRow(row, key ? byKey.get(key) : null, loading && !!key));
  }
  renderStats(cache?.summary);
}

async function renderTrades(activity) {
  const [recent, cache] = await Promise.all([getRecentTrades(), getTradeStatusCache()]);
  const rows = tradeRows(recent, activity);
  const keys = rows.filter(rowKey).map((r) => ({
    type: r.type, assetid: r.assetid, name: r.marketHashName, detectedAt: r.detectedAt,
  }));
  const known = new Set((cache?.results || []).map((r) => r.key));
  const stale = forceStatus || !cache || Date.now() - cache.at > STATUS_FRESH_MS || keys.some((k) => !known.has(`${k.type}:${k.assetid}`));
  drawTrades(rows, cache, stale);
  if (!stale || statusLoading) return;

  statusLoading = true;
  forceStatus = false;
  const note = $('#status-error');
  try {
    const fresh = await getTradeStatus(keys);
    await saveTradeStatusCache(fresh);
    show(note, false);
    drawTrades(rows, { ...fresh, at: Date.now() }, false);
  } catch {
    note.textContent = cache
      ? `Couldn't reach SkinROI. Showing what it said ${ago(cache.at)}.`
      : "Couldn't reach SkinROI, so it's unknown what happened to these trades.";
    show(note, true);
    drawTrades(rows, cache, false);
  } finally {
    statusLoading = false;
  }
}

// Errors from the last 24 hours, with repeats of the same message folded into
// one line. Closed by default: the status line already names what matters.
function renderProblems(list) {
  const cutoff = Date.now() - DAY_MS;
  const seen = new Map();
  for (const entry of list) {
    if (entry.kind !== 'error' || entry.at < cutoff) continue;
    const message = entry.message || 'Error';
    const hit = seen.get(message);
    if (hit) hit.count += 1;
    else seen.set(message, { message, count: 1, at: entry.at });
  }
  const problems = [...seen.values()];
  const box = $('#problems');
  show(box, problems.length > 0);
  if (problems.length === 0) return;
  const total = problems.reduce((sum, p) => sum + p.count, 0);
  $('#problems-count').textContent = `${total} problem${total === 1 ? '' : 's'} in the last 24 hours`;
  const ul = $('#problems-list');
  ul.replaceChildren();
  for (const p of problems) {
    const li = el('li');
    li.append(el('span', '', p.count > 1 ? `${p.message} (${p.count} times)` : p.message), el('span', '', shortWhen(p.at)));
    ul.appendChild(li);
  }
}

// ── Connect ─────────────────────────────────────────────────────────────────

// Keeps the field as XXXX-XXXX whatever is typed or pasted.
function formatCode(raw) {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}
const codeComplete = (value) => /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(value);

async function pair() {
  const input = $('#code-input');
  const button = $('#pair');
  const error = $('#pair-error');
  if (!codeComplete(input.value) || button.dataset.busy) return;
  show(error, false);
  button.dataset.busy = '1';
  button.disabled = true;
  button.textContent = 'Connecting…';
  try {
    const result = await claimCode(input.value);
    await savePairing({ secret: result.secret, steamId: result.steamId });
    input.value = '';
    // Check right away so the status line has something to say.
    chrome.runtime.sendMessage({ type: 'runPollNow' }, () => { void chrome.runtime.lastError; render(); });
    await render();
  } catch (e) {
    error.textContent = pairErrorText(e);
    show(error, true);
    input.select();
  } finally {
    delete button.dataset.busy;
    button.textContent = 'Connect';
    button.disabled = !codeComplete(input.value);
  }
}

function pairErrorText(e) {
  const message = String(e?.message || '');
  if (/failed to fetch|networkerror/i.test(message)) return "Couldn't reach SkinROI. Check your connection and try again.";
  if (/already_claimed/i.test(message)) return 'That code has already been used. Generate a new one on SkinROI.';
  if (/invalid|expired|not found|unknown/i.test(message)) return 'That code is wrong or has expired. Generate a new one on SkinROI.';
  return message || 'Connecting failed. Try a new code.';
}

$('#code-input').addEventListener('input', (e) => {
  const input = e.target;
  input.value = formatCode(input.value);
  show($('#pair-error'), false);
  $('#pair').disabled = !codeComplete(input.value);
  // A pasted code is complete at once: connect without another click.
  if (e.inputType === 'insertFromPaste' && codeComplete(input.value)) pair();
});
$('#pair-form').addEventListener('submit', (e) => { e.preventDefault(); pair(); });
$('#allow-access').addEventListener('click', () => { requestSiteAccess().then(render, render); });
$('#open-site-connect').addEventListener('click', () => openSite(null));

// ── Status ──────────────────────────────────────────────────────────────────

function pollResultText(response) {
  if (!response?.ok) return 'The check failed. Try again in a moment.';
  const r = response.result || {};
  if (r.skipped === 'in_flight') return 'A check is already running.';
  if (r.skipped === 'not_logged_in_to_steam') return 'Sign in to Steam first.';
  if (r.skipped === 'no_access') return 'Allow access to Steam and SkinROI first.';
  if (r.skipped === 'steam_id_mismatch') return 'This browser is on another Steam account.';
  if (r.skipped === 'push_failed') return "Couldn't send the trades to SkinROI.";
  if (r.skipped === 'no_token') return 'Steam wants you to sign in again. Open Steam, sign in, then try again.';
  if (r.skipped) return "Steam didn't answer. Try again in a moment.";
  const n = r.accepted || 0;
  return n > 0 ? `${n} new trade${n === 1 ? '' : 's'} sent to SkinROI.` : 'No new trades.';
}

$('#poll-now').addEventListener('click', () => {
  const button = $('#poll-now');
  const result = $('#poll-result');
  button.disabled = true;
  button.classList.add('busy');
  $('#poll-label').textContent = 'Checking…';
  result.textContent = '';
  chrome.runtime.sendMessage({ type: 'runPollNow' }, async (response) => {
    void chrome.runtime.lastError;
    forceStatus = true;
    await render();
    button.disabled = false;
    button.classList.remove('busy');
    $('#poll-label').textContent = 'Check now';
    result.textContent = pollResultText(response);
  });
});
$('#stat-waiting').addEventListener('click', () => openSite('trades'));

// ── Settings ────────────────────────────────────────────────────────────────

$('#settings-toggle').addEventListener('click', () => {
  settingsOpen = !settingsOpen;
  render();
});

$('#unpair').addEventListener('click', () => {
  show($('#unpair'), false);
  show($('#unpair-confirm'), true);
});
$('#unpair-no').addEventListener('click', () => {
  show($('#unpair'), true);
  show($('#unpair-confirm'), false);
});
$('#unpair-yes').addEventListener('click', async () => {
  // Without a connection it is only forgotten here; the site can still revoke it.
  const wait = new Promise((r) => { setTimeout(r, 4000); });
  await Promise.race([revokePairing().catch(() => {}), wait]);
  await clearPairing();
  settingsOpen = false;
  await render();
});

$('#base-url-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = $('#base-url').value.trim().replace(/\/+$/, '');
  if (!url) return;
  if (!isAllowedBaseUrl(url)) {
    $('#base-url-saved').textContent = `Not allowed. Use one of: ${ALLOWED_BASE_URLS.join(', ')}`;
    return;
  }
  await setBaseUrl(url);
  baseUrl = url;
  $('#base-url-saved').textContent = 'Saved.';
});

$('#verbose-logging').addEventListener('change', async (e) => {
  await setVerboseLogging(e.target.checked);
});

render();
