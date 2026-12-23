// How the alerts turned out: whether each announced listing sold, how fast and
// for how much, and which ones the watch's own account bought. SkinROI gets the
// records for the Results and Daily tabs on the CSFloat watch page.
//
// Every alert is asked about again for a week, often at first (CHECK_AT). CSFloat
// says when a listing sold, so a check that comes late (the computer was off)
// still gives the right time. Purchases are read only after an alert has sold:
// a trade's contract_id is the listing's id. What the main account bought is
// matched by the server and the page instead.
//
// Like watch.js: no network or clock of its own.

import { csfloatListingsPath } from './config.js';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const CHECK_AT = [MIN, 3 * MIN, 8 * MIN, 20 * MIN, 45 * MIN, 90 * MIN, 3 * HOUR, 6 * HOUR, 12 * HOUR,
  DAY, 2 * DAY, 3 * DAY, 4 * DAY, 5 * DAY, 6 * DAY, 7 * DAY];
const KEEP_MS = 8 * DAY;
const CHECKS_PER_ROUND = 5;
const TRADES_RETRY_MS = 10 * MIN;
const TRADE_STATES = ['queued', 'pending', 'verified'];

// The first check that was not made yet, from the time of the last one.
export function nextCheckAt(r) {
  const age = (r.checkedAt || r.foundAt) - r.foundAt;
  const step = CHECK_AT.find((ms) => ms > age);
  return step == null ? Infinity : r.foundAt + step;
}

// store: { read(), write(obj) }, its own file.
export function createFollowUp({ checkFetch, tradesFetch, store, now = Date.now, log = () => {} }) {
  const saved = store.read();
  const records = new Map(Object.entries(saved.records || {}));
  const unsent = new Set((saved.unsent || []).filter((id) => records.has(id)));
  let tradesDueAt = saved.tradesDueAt || null;
  let dirty = false;

  const put = (r) => {
    records.set(r.id, r);
    unsent.add(r.id);
    dirty = true;
  };

  // A new alert, or one the watch has learned more about.
  function add(alert) {
    const { image, ...rest } = alert;
    put({ state: 'listed', ...records.get(alert.id), ...rest });
  }

  async function check(r) {
    const res = await checkFetch(`${csfloatListingsPath}/${r.id}`);
    const row = res.ok ? await res.json() : null;
    if (!row && res.status !== 404) return;
    // The watch may have added to it meanwhile.
    r = records.get(r.id) || r;
    const next = { ...r, checkedAt: now() };
    if (row?.state === 'sold') {
      next.state = 'sold';
      next.soldAt = Date.parse(row.sold_at) || now();
      next.soldUsd = row.price > 0 ? row.price / 100 : r.priceUsd;
      tradesDueAt = tradesDueAt ?? now();
    } else if (!row || (row.state && row.state !== 'listed')) {
      next.state = 'gone';
    }
    if (next.state !== r.state) put(next);
    else {
      records.set(r.id, next);
      dirty = true;
    }
  }

  async function readTrades() {
    // Moved first, so a failure waits before the next try.
    tradesDueAt = now() + TRADES_RETRY_MS;
    dirty = true;
    for (const state of TRADE_STATES) {
      const res = await tradesFetch(`/api/v1/me/trades?role=buyer&state=${state}&limit=100&page=0`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      for (const t of (await res.json())?.trades || []) {
        const r = records.get(String(t?.contract_id ?? t?.contract?.id));
        if (!r || r.boughtAt) continue;
        put({
          ...r,
          boughtAt: Date.parse(t.created_at) || r.soldAt || now(),
          boughtUsd: t.contract?.price > 0 ? t.contract.price / 100 : r.soldUsd ?? r.priceUsd,
        });
        log(`bought: ${r.name}`);
      }
    }
    tradesDueAt = null;
  }

  return {
    add,
    // Alerts from before this program kept track, from SkinROI's own list.
    seed(alerts) {
      for (const a of alerts || []) if (!records.has(a.id) && now() - a.foundAt < KEEP_MS) add(a);
    },
    get empty() { return records.size === 0; },
    // A few checks per round. Never throws.
    async run() {
      const t = now();
      for (const [id, r] of records) {
        if (t - r.foundAt <= KEEP_MS || unsent.has(id)) continue;
        records.delete(id);
        dirty = true;
      }
      try {
        const due = [...records.values()].filter((r) => r.state === 'listed' && nextCheckAt(r) <= t)
          .sort((a, b) => b.foundAt - a.foundAt).slice(0, CHECKS_PER_ROUND);
        for (const r of due) await check(r);
        if (tradesDueAt != null && tradesDueAt <= now()) await readTrades();
      } catch (err) {
        log(`follow-up: ${err.message || err}`);
      }
    },
    // Records SkinROI doesn't have in their latest form.
    pending: () => [...unsent].slice(0, 200).map((id) => records.get(id)),
    sent(list) {
      for (const r of list) if (records.get(r.id) === r) { unsent.delete(r.id); dirty = true; }
    },
    save() {
      if (!dirty) return;
      dirty = false;
      store.write({ records: Object.fromEntries(records), unsent: [...unsent], tradesDueAt });
    },
  };
}
