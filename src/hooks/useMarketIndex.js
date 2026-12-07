// CS2 market index for the Analytics chart (GET /api/snipes?market=1, public
// and CDN-cached; see api/_lib/market-index.js). null while loading, false
// when it couldn't be loaded.
import { useEffect, useState } from "react";

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || "";

export function useMarketIndex() {
  const [data, setData] = useState(null);
  useEffect(() => {
    let cancelled = false;
    fetch(`${BASE}/api/snipes?market=1`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => { if (!cancelled) setData(Array.isArray(json?.rows) && json.rows.length ? json : false); })
      .catch(() => { if (!cancelled) setData(false); });
    return () => { cancelled = true; };
  }, []);
  return data;
}
