// Rough prices for trades without a CSFloat price, to tell which are under the
// limit in Settings (utils/ignoredTrades.js). Asked only while a limit is set,
// each name at most once a day, and kept in this browser.
import { useEffect, useMemo, useState } from 'react';
import { DEMO_TRADE_PRICES } from '../utils/demoTrades';

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || '';
const KEY = 'skinroi-trade-prices';
const KEEP_MS = 24 * 60 * 60 * 1000;
const PER_CALL = 40; // MAX_REFS in api/_lib/sell-prices.js

// { [name]: [usd or null, fetched at] }, without the ones that are too old.
function load() {
  try {
    const now = Date.now();
    return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(KEY) || '{}')).filter(([, row]) => now - row[1] < KEEP_MS));
  } catch { return {}; }
}

export function useTradePrices({ enabled, demo = false, pending }) {
  const [rows, setRows] = useState(load);
  // The list is a new array on every poll; the same names must not ask again.
  const wanted = enabled && !demo
    ? JSON.stringify([...new Set(pending.filter((e) => e.csfloatPrice == null).map((e) => e.marketHashName))].sort())
    : '[]';

  useEffect(() => {
    let alive = true;
    (async () => {
      const known = load();
      const missing = JSON.parse(wanted).filter((name) => !(name in known));
      for (let i = 0; i < missing.length && alive; i += PER_CALL) {
        const names = missing.slice(i, i + PER_CALL);
        const res = await fetch(`${BASE}/api/items?sellPrices=1&refs=${encodeURIComponent(JSON.stringify(names))}`);
        if (!res.ok) return; // those trades stay on the page
        const { usd } = await res.json();
        const at = Date.now();
        const next = { ...load(), ...Object.fromEntries(names.map((name) => [name, [usd[name] ?? null, at]])) };
        try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* full or blocked */ }
        if (alive) setRows((prev) => ({ ...prev, ...next }));
      }
    })().catch(() => {});
    return () => { alive = false; };
  }, [wanted]);

  return useMemo(
    () => (demo ? DEMO_TRADE_PRICES : Object.fromEntries(Object.entries(rows).map(([name, [usd]]) => [name, usd]))),
    [demo, rows],
  );
}
