// The best few deals for Home, with the filters the user has on Snipes. The deal list is the
// biggest thing in Redis, so Home reads it once and keeps the answer 10 minutes: whoever wants
// it live opens Snipes. Without an account Home shows the demo's example deals.
import { useEffect, useMemo, useState } from "react";
import { buildDemoSnipes } from "../utils/demoSnipes";
import { DEMO_SNIPE_FILTERS, loadSnipeFilters, selectSnipes, snipeCurrency } from "../utils/snipes";
import { dealKey, loadMarks } from "../utils/snipeMarks";

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || "";
const KEEP_MS = 10 * 60 * 1000;
let kept = null; // { at, steamId, deals }

const fresh = (steamId) => (kept?.steamId === steamId && Date.now() - kept.at < KEEP_MS ? kept.deals : null);

// `ready` false waits, so the portfolio comes first. deals is null until there is an answer.
export function useTopSnipes({ steamId = null, ready = true, rates = null, limit = 4 }) {
  const [deals, setDeals] = useState(() => (steamId ? fresh(steamId) : null));
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!steamId || !ready) return undefined;
    const have = fresh(steamId);
    if (have) { setDeals(have); return undefined; }
    let alive = true;
    fetch(`${BASE}/api/snipes`, { credentials: "include" })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((json) => {
        kept = { at: Date.now(), steamId, deals: json.deals || [] };
        if (alive) { setDeals(kept.deals); setError(false); }
      })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [steamId, ready]);

  const top = useMemo(() => {
    if (!steamId) return selectSnipes(buildDemoSnipes(), DEMO_SNIPE_FILTERS).slice(0, limit);
    if (!deals) return null;
    const { hidden } = loadMarks();
    return selectSnipes(deals, loadSnipeFilters(), { rate: rates?.[snipeCurrency()] || 1 })
      .filter((d) => !hidden[dealKey(d)])
      .slice(0, limit);
  }, [steamId, deals, rates, limit]);

  return { top, error: error && !deals };
}
