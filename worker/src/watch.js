// The listing watch: reads the newest CSFloat listings with the owner's
// filters and alerts when one is cheap against Buff163, against the next
// cheapest CSFloat listing, or close to the top buy order
// (src/shared/listingWatch.js has the rules and the default filters).
//
// A message goes out the moment a rule hits, with what is known by then. What
// comes in later (the buy order, usually seconds after) is edited into it,
// never sent as a second one. Per round:
//   1. one call for the 50 newest listings;
//   2. new ones are checked against Buff163 at once (prices come from SkinROI
//      and are cached here, no CSFloat call). With a min liquidity set, items
//      under it are dropped here, before they cost a lookup;
//   3. side by side, as each has its own CSFloat budget: CSFloat's "similar
//      items" for the next lowest price, the buy orders, the price history of
//      announced items (their trend, part of the score) and how earlier alerts
//      turned out (followup.js).
// A listing that has waited is checked again before it is announced: it may
// have sold (a fourth budget, a very big one).
//
// No network or clock of its own: everything comes in through createWatch(),
// so the tests run without CSFloat. watch-main.js wires up the real things.

import { STEAM_IMG, normalizeCsfloatListings } from '../../api/_lib/snipes/csfloat.js';
import { itemKey } from '../../api/_lib/snipes/normalize.js';
import { liquidityScore } from '../../src/shared/liquidity.js';
import { DEFAULT_WATCH_SETTINGS, cleanWatchSettings, floatRange, watchReasons } from '../../src/shared/listingWatch.js';
import { csfloatListingsPath } from './config.js';
import { createFollowUp } from './followup.js';
import { CsfloatPausedError } from './gate.js';
import { NotPairedError } from './skinroi.js';
import { memoryStore } from './state.js';
import { alertScore, priceTrend } from '../../src/utils/watchProfit.js';

const MIN = 60 * 1000;
// Older listings in the first answer aren't news (they have been up for
// anyone to buy), so they are only remembered.
const NEW_FOR_MS = 15 * MIN;
// A listing still waiting for its lookups after this long is let go.
const WAIT_MAX_MS = 10 * MIN;
const SEEN_MAX = 3000;
// Buff163 / YouPin prices: used up to 6 h, asked for again after 3 h, and
// after 10 min when there was no price. At most one call per 75 s, which is
// also how often the server can ask SteamDT.
const REF_USE_MS = 6 * 60 * MIN;
const REF_REFRESH_MS = 3 * 60 * MIN;
const REF_EMPTY_MS = 10 * MIN;
// Sooner with a min liquidity set: without prices the score is unknown and the
// listing can't be announced.
const REF_EMPTY_LIQUIDITY_MS = 2 * MIN;
const REF_CALL_GAP_MS = 75 * 1000;
const REF_BATCH = 100;
// An item's cheapest listings are trusted for this long.
const LOWEST_USE_MS = 5 * MIN;
// A buy order read for one copy is shown for the next ones in its float range
// for this long, with its age, until theirs is read. It never triggers the rule.
const ORDER_KEEP_MS = 48 * 60 * MIN;
// SkinROI hears from the program at least this often (status on the page).
const CHECK_IN_MS = 5 * MIN;
// An item's price trend, read once a day at most.
const TREND_KEEP_MS = 24 * 60 * MIN;
const ORDERS_OFF_MS = 60 * MIN;
// A check that a listing is still for sale counts for this long.
const CHECK_USE_MS = 15 * 1000;
// Lookups of each kind per round, 4 s apart, so the next feed call isn't late.
const LOOKUPS_PER_ROUND = 4;

const rowsOf = (json) => (Array.isArray(json) ? json : json?.data || []);

export function watchFeedPath(s) {
  const params = new URLSearchParams({
    category: '1',
    sort_by: 'most_recent',
    max_float: String(s.maxFloat),
    min_price: String(Math.round(s.minPrice * 100)),
    max_price: String(Math.round(s.maxPrice * 100)),
    type: 'buy_now',
    limit: '50',
  });
  return `${csfloatListingsPath}?${params}`;
}

// Raw CSFloat rows → listings the rules can use. Rows outside the filters are
// dropped here too, in case CSFloat ignores a parameter.
export function toWatchListings(rows, s) {
  const raw = new Map((rows || []).filter((r) => r?.id).map((r) => [r.id, r]));
  return normalizeCsfloatListings(rows)
    .map((l) => {
      const r = raw.get(l.listingId);
      const appraisal = r.reference?.predicted_price || r.reference?.base_price;
      return {
        id: String(l.listingId),
        name: l.name,
        phase: l.phase,
        key: itemKey(l.name, l.phase),
        paintIndex: r.item.paint_index ?? null,
        priceUsd: l.priceUsd,
        float: l.float,
        paintSeed: l.paintSeed,
        stickers: l.stickers.length,
        // Their pictures, for the card in the Discord message.
        applied: [...(r.item.stickers || []), ...(r.item.keychains || [])]
          .filter((x) => x.icon_url)
          .slice(0, 6)
          .map((x) => ({ image: STEAM_IMG + x.icon_url, wear: x.wear || 0 })),
        image: l.image,
        listedAt: l.listedAt,
        // CSFloat's own estimate for this copy; only decides who is looked up first.
        appraisalUsd: appraisal > 0 ? appraisal / 100 : null,
        steamVolume: l.marketInfo.steamVolume,
        auction: r.type === 'auction',
      };
    })
    .filter((l) => !l.auction && l.priceUsd >= s.minPrice && l.priceUsd <= s.maxPrice &&
      (l.float == null || l.float <= s.maxFloat));
}

// store: { read(), write(obj) } keeps settings, seen ids and prices between runs.
// notify: { enabled, send(alert) → message id, update(id, alert) } (discord.js).
export function createWatch({ csfetch, similarFetch = csfetch, ordersFetch = csfetch, checkFetch = csfetch, trendFetch = csfetch, tradesFetch = csfetch, skinroi, notify, store, resultsStore = memoryStore(), now = Date.now, log = () => {} }) {
  const saved = store.read();
  let settings = cleanWatchSettings(saved.settings || DEFAULT_WATCH_SETTINGS);
  const seen = new Set(saved.seen || []);
  const refs = new Map(Object.entries(saved.refs || {}));
  const orders = new Map(Object.entries(saved.orders || {})); // item key + float range → { usd, at }
  const trends = new Map(Object.entries(saved.trends || {})); // item key → { pct, at }, pct null = too few sales
  const followUp = createFollowUp({ checkFetch, tradesFetch, store: resultsStore, now, log });
  let wantsHistory = followUp.empty;
  let trendOffUntil = 0;
  const lowest = new Map(); // item key + float range → { rows: [{ id, priceUsd }], at }
  const waiting = new Map(); // listing id → listing being checked
  let limits = saved.limits || []; // rate limits SkinROI hasn't heard of yet
  const outbox = new Map(); // listing id → alert the page doesn't have yet
  const startedAt = now();
  let round = 0;
  let checked = 0;
  let skipped = 0;
  let account = null;
  let discordError = null;
  let priceError = null;
  let lastCheckIn = 0;
  let lastRefCall = 0;
  let similarOffUntil = 0;
  let judging = Promise.resolve();
  let ordersOffUntil = 0;
  let ordersError = null;
  let gone = 0; // sold before they were announced, this round

  const save = () => store.write({
    settings,
    seen: [...seen].slice(-SEEN_MAX),
    limits,
    orders: Object.fromEntries([...orders].filter(([, o]) => now() - o.at < ORDER_KEEP_MS)),
    trends: Object.fromEntries([...trends].filter(([, e]) => now() - e.at < TREND_KEEP_MS)),
    refs: Object.fromEntries([...refs].filter(([, r]) => now() - r.at < REF_USE_MS)),
  });

  const buffRef = (l) => {
    const r = refs.get(l.key);
    return r && now() - r.at < REF_USE_MS ? r : null;
  };
  const score = (l, r = buffRef(l)) => (r ? liquidityScore({ ...r, csfloat: { steamVolume: l.steamVolume } }) : null);
  // Against the min liquidity: true, false, or null while the prices the score
  // is counted from are missing.
  const liquidEnough = (l) => {
    if (!settings.minLiquidity) return true;
    const r = buffRef(l);
    if (!r?.buff163 && !r?.youpin) return null;
    return score(l, r) >= settings.minLiquidity;
  };
  const rangeKey = (l) => `${l.key}|${floatRange(l.float)?.label || ''}`;
  const lowestFor = (l) => {
    const e = lowest.get(rangeKey(l));
    return e && now() - e.at < LOWEST_USE_MS ? e : null;
  };
  // The cheapest other listing of the same item in the same float range, or null.
  const nextUsd = (l) => {
    const others = (lowestFor(l)?.rows || []).filter((r) => r.id !== l.id).map((r) => r.priceUsd);
    return others.length ? Math.min(...others) : null;
  };

  // Price over the best known value: the lower, the sooner it is looked up.
  const ratio = (l) => {
    const values = [l.appraisalUsd, buffRef(l)?.buff163?.askUsd, nextUsd(l)].filter((v) => v > 0);
    return values.length ? l.priceUsd / Math.max(...values) : 1;
  };

  // Dearer than everything it is compared with: not worth a call.
  const promising = (l) => (l.alertedAt || liquidEnough(l)) && ratio(l) <= 1;
  const wantsSimilar = (l) => settings.nextOn && !l.similarTried && now() >= similarOffUntil && promising(l);
  const wantsOrders = (l) => {
    if (l.ordersTried || now() < ordersOffUntil) return false;
    // For the message.
    if (l.alertedAt) return true;
    if (!settings.orderOn || !promising(l)) return false;
    // Only the cheapest copy can be near the buy orders.
    const next = nextUsd(l);
    return next == null || l.priceUsd <= next;
  };
  const trendOf = (l) => {
    const e = trends.get(l.key);
    return e && now() - e.at < TREND_KEEP_MS ? e : null;
  };
  // Only for the message and its score, so never before it is sent.
  const wantsTrend = (l) => l.alertedAt && !l.trendTried && now() >= trendOffUntil && !trendOf(l);
  const best = (wants) => [...waiting.values()].filter(wants)
    .sort((a, b) => !!b.alertedAt - !!a.alertedAt || ratio(a) - ratio(b))[0];

  // One at a time: an edit has to wait for its message to be sent.
  function judge(l) {
    const run = judging.then(() => judgeNow(l));
    judging = run.catch(() => {});
    return run;
  }

  async function judgeNow(l) {
    // One already announced keeps its message up to date.
    if (!l.alertedAt && !liquidEnough(l)) return;
    const r = buffRef(l);
    const prices = { buffUsd: r?.buff163?.askUsd ?? null, nextUsd: nextUsd(l), nextRange: floatRange(l.float)?.label ?? null, orderUsd: l.orderUsd ?? null };
    let reasons = watchReasons(l.priceUsd, prices, settings);
    if (!reasons.length) return;
    const first = !l.alertedAt;
    if (first) {
      if (!(await stillListed(l))) return;
      // The seller may have changed the price meanwhile.
      reasons = watchReasons(l.priceUsd, prices, settings);
      if (!reasons.length) return;
    }
    // Not read yet: the last one seen for such a copy, in the message only.
    const old = l.ordersRead ? null : orders.get(rangeKey(l));
    if (old && now() - old.at < ORDER_KEEP_MS) {
      prices.orderUsd = old.usd;
      prices.orderAt = old.at;
    }
    // Nothing new since the last time it was sent.
    const trendPct = trendOf(l)?.pct ?? null;
    const facts = JSON.stringify([prices, r?.youpin?.askUsd, trendPct]);
    if (!first && facts === l.sentFacts) return;
    l.sentFacts = facts;
    l.alertedAt = l.alertedAt || now();
    const alert = {
      id: l.id, name: l.name, phase: l.phase, priceUsd: l.priceUsd, float: l.float, paintSeed: l.paintSeed,
      stickers: l.stickers, image: l.image, listedAt: l.listedAt, foundAt: l.alertedAt,
      ...prices,
      youpinUsd: r?.youpin?.askUsd ?? null,
      liquidity: score(l, r),
      trendPct,
      reasons,
    };
    alert.score = alertScore(alert)?.score ?? null;
    outbox.set(l.id, alert);
    followUp.add(alert);
    if (first) log(`ALERT $${l.priceUsd.toFixed(2)} ${l.name} https://csfloat.com/item/${l.id}`);
    if (!notify.enabled) return;
    const message = { ...alert, applied: l.applied };
    try {
      if (first) l.messageId = await notify.send(message);
      else if (l.messageId) await notify.update(l.messageId, message);
      discordError = null;
    } catch (err) {
      discordError = err.message || String(err);
      log(`notification failed: ${discordError}`);
    }
  }

  const markSent = (sent) => { limits = limits.filter((l) => !sent.includes(l)); };

  // Sends alerts and status, and fetches the prices that are missing or old.
  async function checkIn() {
    const t = now();
    const due = new Map();
    if ((settings.buffOn || settings.minLiquidity) && t - lastRefCall >= REF_CALL_GAP_MS) {
      for (const l of waiting.values()) {
        const r = refs.get(l.key);
        const maxAge = r?.buff163 || r?.youpin ? REF_REFRESH_MS
          : settings.minLiquidity ? REF_EMPTY_LIQUIDITY_MS : REF_EMPTY_MS;
        if (!r || t - r.at >= maxAge) due.set(l.key, { name: l.name, phase: l.phase });
        if (due.size >= REF_BATCH) break;
      }
    }
    const statusDue = limits.length > 0 || t - lastCheckIn >= CHECK_IN_MS;
    if (!due.size && !outbox.size && !statusDue) return;
    if (due.size) lastRefCall = t;
    const sent = [...outbox.values()];
    const sentLimits = limits;
    const body = { items: [...due.values()], alerts: sent, limits: sentLimits };
    const results = statusDue ? followUp.pending() : [];
    if (results.length) body.results = results;
    if (wantsHistory) body.history = true;
    if (statusDue || sent.length) {
      body.status = { account, checked, skipped, startedAt, discord: !!notify.enabled, error: discordError || ordersError || priceError };
    }
    let answer;
    try {
      answer = await skinroi.watchCheckIn(body);
    } catch (err) {
      if (err instanceof NotPairedError) throw err;
      // Alerts stay in the outbox; Discord already has them.
      log(`SkinROI: ${err.message || err}`);
      return;
    }
    if (body.status) lastCheckIn = t;
    markSent(sentLimits);
    followUp.sent(results);
    if (wantsHistory) followUp.seed(answer.history);
    wantsHistory = false;
    for (const a of sent) if (outbox.get(a.id) === a) outbox.delete(a.id);
    settings = cleanWatchSettings(answer.settings);
    priceError = answer.warning || null;
    for (const [key, r] of Object.entries(answer.refs || {})) refs.set(key, { ...r, at: t });
    if (due.size) for (const l of waiting.values()) if (due.has(l.key)) await judge(l);
  }

  // Raw CSFloat rows → the buy-now copies in the listing's own float range.
  const comparable = (l, rows) => normalizeCsfloatListings(rows.filter((r) => r?.type !== 'auction'))
    .filter((r) => r.name === l.name && r.phase === l.phase && floatRange(r.float)?.label === floatRange(l.float)?.label)
    .map((r) => ({ id: String(r.listingId), priceUsd: r.priceUsd }));

  // The next lowest price from CSFloat's "similar items". Never throws.
  async function readSimilar(l) {
    l.similarTried = true;
    try {
      const res = await similarFetch(`${csfloatListingsPath}/${l.id}/similar`);
      if (!res.ok) return;
      const rows = comparable(l, rowsOf(await res.json()));
      if (rows.some((r) => r.id !== l.id)) lowest.set(rangeKey(l), { rows, at: now() });
    } catch (err) {
      // Rate limited: this one can be tried again after the pause.
      if (err instanceof CsfloatPausedError) {
        l.similarTried = false;
        similarOffUntil = err.until;
      }
      log(`similar items: ${err.message || err}`);
    }
  }

  // Asks CSFloat whether the listing is still for sale and takes over a changed
  // price. Sold or taken down: it is dropped, → false. When CSFloat doesn't
  // answer it counts as for sale.
  async function stillListed(l) {
    if (!waiting.has(l.id)) return false;
    if (now() - (l.checkedAt || 0) < CHECK_USE_MS) return true;
    try {
      const res = await checkFetch(`${csfloatListingsPath}/${l.id}`);
      const row = res.ok ? await res.json() : null;
      if (res.status === 404 || (row?.state && row.state !== 'listed')) {
        gone += 1;
        waiting.delete(l.id);
        return false;
      }
      if (row?.price > 0) l.priceUsd = row.price / 100;
      if (row) l.checkedAt = now();
    } catch (err) {
      log(`listing check: ${err.message || err}`);
    }
    return true;
  }

  // The highest buy order this very listing could be sold to. Never throws:
  // a listing is worth announcing without it.
  async function readOrders(l) {
    l.ordersTried = true;
    try {
      // Answers for sold listings too, so stillListed() is what notices those.
      const res = await ordersFetch(`${csfloatListingsPath}/${l.id}/buy-orders?limit=10`);
      if (res.status === 400 || res.status === 404) return;
      if (!res.ok) {
        ordersOffUntil = now() + ORDERS_OFF_MS;
        ordersError = /vpn/i.test(await res.text())
          ? 'CSFloat hides buy orders from this network (it thinks it is a VPN). That rule is off for an hour.'
          : `CSFloat buy orders HTTP ${res.status}, that rule is off for an hour`;
        log(ordersError);
        return;
      }
      const prices = rowsOf(await res.json()).map((o) => o?.price).filter((p) => p > 0);
      l.orderUsd = prices.length ? Math.max(...prices) / 100 : null;
      l.ordersRead = true;
      if (l.orderUsd) orders.set(rangeKey(l), { usd: l.orderUsd, at: now() });
      else orders.delete(rangeKey(l));
      ordersError = null;
    } catch (err) {
      // Rate limited: this one can be tried again after the pause.
      if (err instanceof CsfloatPausedError) {
        l.ordersTried = false;
        ordersOffUntil = err.until;
      }
      log(`buy orders: ${err.message || err}`);
    }
  }

  // How the item's price has moved on CSFloat. Never throws.
  async function readTrend(l) {
    l.trendTried = true;
    try {
      const paint = l.phase && l.paintIndex ? `?paint_index=${l.paintIndex}` : '';
      const res = await trendFetch(`/api/v1/history/${encodeURIComponent(l.name)}/graph${paint}`);
      if (!res.ok) return;
      trends.set(l.key, { pct: priceTrend(await res.json(), now()), at: now() });
    } catch (err) {
      if (err instanceof CsfloatPausedError) trendOffUntil = err.until;
      log(`price history: ${err.message || err}`);
    }
  }

  // Looks up the most promising listings of those that want it. → how many.
  async function pass(wants, read) {
    let n = 0;
    for (; n < LOOKUPS_PER_ROUND; n += 1) {
      const l = best(wants);
      if (!l) break;
      await read(l);
      for (const other of [...waiting.values()]) if (other.key === l.key) await judge(other);
    }
    return n;
  }

  async function readFeed() {
    const res = await csfetch(watchFeedPath(settings));
    if (!res.ok) throw new Error(`CSFloat listings HTTP ${res.status}`);
    const rows = toWatchListings(rowsOf(await res.json()), settings);
    const t = now();
    const fresh = rows.filter((l) => !seen.has(l.id));
    if (round > 1 && rows.length >= 50 && fresh.length === rows.length) {
      log('every listing was new, some may have been missed between two checks');
    }
    for (const l of fresh) {
      seen.add(l.id);
      if (l.listedAt && t - l.listedAt > NEW_FOR_MS) continue;
      checked += 1;
      // Just read from CSFloat, so it is for sale right now.
      waiting.set(l.id, { ...l, addedAt: t, checkedAt: t });
      const e = lowestFor(l);
      if (e && !e.rows.some((r) => r.id === l.id)) e.rows.push({ id: l.id, priceUsd: l.priceUsd });
    }
    while (seen.size > SEEN_MAX) seen.delete(seen.values().next().value);
    return waiting.size ? fresh.length : 0;
  }

  // One round: the feed, prices, then as many lookups as fit before the next
  // feed call. Returns a line for the log.
  async function runRound() {
    round += 1;
    gone = 0;
    const fresh = await readFeed();
    await checkIn();
    for (const l of [...waiting.values()]) await judge(l);

    // Trends and old alerts go along: they must never make the next feed late.
    const [lookups, firstOrders] = await Promise.all([
      pass(wantsSimilar, readSimilar), pass(wantsOrders, readOrders), pass(wantsTrend, readTrend), followUp.run(),
    ]);
    // Buy orders for the messages sent since. Their trend is read next round.
    const orderReads = firstOrders + await pass((l) => l.alertedAt && wantsOrders(l), readOrders);

    // Done with, or waited too long.
    for (const l of [...waiting.values()]) {
      const needsPrice = (settings.buffOn && !buffRef(l)) || (!l.alertedAt && liquidEnough(l) === null);
      // A short pause is worth waiting for.
      const soon = (until) => until > now() && until - now() < WAIT_MAX_MS && promising(l);
      const lookup = wantsSimilar(l) || wantsOrders(l) || wantsTrend(l) ||
        (settings.nextOn && !l.similarTried && soon(similarOffUntil)) || (settings.orderOn && !l.ordersTried && soon(ordersOffUntil));
      if (!lookup && !needsPrice) waiting.delete(l.id);
      else if (now() - l.addedAt > WAIT_MAX_MS) {
        if (lookup && !l.alertedAt) skipped += 1;
        waiting.delete(l.id);
      }
    }
    if (outbox.size) await checkIn();
    save();
    followUp.save();
    return `${fresh} new, ${lookups} compared, ${orderReads} buy orders, ${waiting.size} waiting${gone ? `, ${gone} already sold` : ''}`;
  }

  return {
    runRound,
    checkIn,
    // The signed-in CSFloat account, for the page. null when signed out.
    async readAccount() {
      const res = await csfetch('/api/v1/me');
      const me = res.ok ? await res.json() : null;
      account = me?.user?.username || me?.user?.steam_id || null;
      return account;
    },
    // CSFloat made us stop (gate.js onLimit). Kept on disk until SkinROI has it.
    noteLimit({ path, ...event }) {
      const call = /buy-orders/.test(path) ? 'orders' : /\/similar$/.test(path) ? 'lowest' : /listings\/[^/?]+$/.test(path) ? 'check' : /\/history\//.test(path) ? 'trend' : /\/me\/trades/.test(path) ? 'trades' : /\/me$/.test(path) ? 'account' : 'feed';
      limits = [...limits, { ...event, call }].slice(-20);
      save();
      log(`CSFloat ${event.kind === '429' ? 'refused a call (429)' : 'quota used up'}, ${event.calls10m} calls in the last 10 min`);
    },
    // Tells the page why nothing is coming in (e.g. a CSFloat pause). A new
    // rate limit is told at once, the rest every 5 minutes.
    async report({ error = null, pausedUntil = null }) {
      if (!limits.length && now() - lastCheckIn < CHECK_IN_MS) return;
      const sentLimits = limits;
      const answer = await skinroi.watchCheckIn({
        alerts: [...outbox.values()],
        limits: sentLimits,
        status: { account, checked, skipped, startedAt, discord: !!notify.enabled, error, pausedUntil },
      });
      outbox.clear();
      markSent(sentLimits);
      save();
      lastCheckIn = now();
      settings = cleanWatchSettings(answer.settings);
    },
    settings: () => settings,
  };
}
