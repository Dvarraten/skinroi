// The user's CSFloat purchases with price, float and date, for Import inventory
// (cached 5 min on the server). Empty without a CSFloat key.
import { useEffect, useState } from 'react';

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || '';

export function useCsfloatBought(enabled) {
  const [bought, setBought] = useState([]);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    fetch(`${BASE}/api/inventory/state?csfloatDetails=1`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => { if (!cancelled && Array.isArray(json?.csfloatBought)) setBought(json.csfloatBought); })
      .catch(() => {}); // the prices are typed by hand then
    return () => { cancelled = true; };
  }, [enabled]);
  return bought;
}
