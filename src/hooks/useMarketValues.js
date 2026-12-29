// The price of every item on the public markets (GET /api/items?skinPrices=all),
// for Import Inventory. Fetched once per page load; null until it is there, and
// if it can't be had the page just shows no values.
import { useEffect, useState } from 'react';
import { demoFeed } from '../utils/marketValue';

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || '';
let request = null;

const load = () => (request ||= fetch(`${BASE}/api/items?skinPrices=all`)
  .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
  .catch(() => { request = null; return null; }));

export function useMarketValues(demo, rows) {
  const [feed, setFeed] = useState(() => (demo ? demoFeed(rows) : null));
  useEffect(() => {
    if (demo) return undefined;
    let mounted = true;
    load().then((data) => { if (mounted && data) setFeed(data); });
    return () => { mounted = false; };
  }, [demo]);
  return feed;
}
