// A Snipes deal's price history on the two markets it compares
// (GET /api/snipes?trend=1). Each lookup costs CSMarketAPI credits, so it is asked
// for only while a row is open, and answers are kept here for an hour.
import { useEffect, useState } from "react";
import { buildDemoTrend } from "../utils/demoSnipes";

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || "";
const KEEP_MS = 60 * 60 * 1000;
const cache = new Map(); // query -> { at, promise }

function load(query) {
  const hit = cache.get(query);
  if (hit && Date.now() - hit.at < KEEP_MS) return hit.promise;
  const promise = fetch(`${BASE}/api/snipes?${query}`, { credentials: "include" })
    .then(async (r) => {
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
      return data;
    })
    .catch((e) => { cache.delete(query); throw e; });
  cache.set(query, { at: Date.now(), promise });
  return promise;
}

// -> { trend, error, loading }. While another period loads, `trend` is still the old one.
export function useDealTrend(deal, days) {
  const { name, phase, market, refMarket, example } = deal;
  const [state, setState] = useState({ trend: null, error: null, loading: true });
  // The example deals keep the prices they were opened with.
  const [pricesUsd] = useState([deal.priceUsd, deal.ref.priceUsd]);
  useEffect(() => {
    if (example) {
      setState({ trend: buildDemoTrend({ name, markets: [market, refMarket], pricesUsd, days }), error: null, loading: false });
      return undefined;
    }
    const query = new URLSearchParams({ trend: "1", name, markets: `${market},${refMarket}`, days });
    if (phase) query.set("phase", phase);
    let alive = true;
    setState((s) => ({ ...s, error: null, loading: true }));
    load(query.toString())
      .then((trend) => alive && setState({ trend, error: null, loading: false }))
      .catch((e) => alive && setState({ trend: null, error: e.message, loading: false }));
    return () => { alive = false; };
  }, [name, phase, market, refMarket, example, pricesUsd, days]);
  return state;
}
