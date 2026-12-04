// YouPin / CSFloat sell prices for the items the user owns, shown on Home.
// CSFloat comes from the SkinROI extension, YouPin from SteamDT on the
// server; this only reads them back. Logged-in users only (guests have no
// extension pairing).
//
// Prices refresh at most once a day (YouPin 24 h on the server, CSFloat 48 h
// in the extension), so this asks once on load, then hourly while the tab is
// visible, plus once a few seconds after the set of owned items changes (so
// a new item gets its price without waiting an hour).
import { useCallback, useEffect, useRef, useState } from "react";

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || "";
const POLL_MS = 60 * 60 * 1000;
// Portfolio saves are debounced 1.5 s; ask after the save has landed.
const OWNED_CHANGE_DELAY_MS = 5000;

// ownedKey: a string that changes when the owned items change, or null while
// the portfolio is still loading.
export function useSellPrices(enabled, ownedKey = null) {
  // null until the first answer, so Home doesn't warn "none yet" before it has asked.
  const [data, setData] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`${BASE}/api/items?sellPrices=1`, { credentials: "include" });
      if (!res.ok) return;
      const json = await res.json();
      setData({ prices: json.prices || {}, status: json.status || {} });
    } catch {
      // Offline or backend hiccup: keep what we have; prices age out on their own.
    }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    refresh();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, POLL_MS);
    return () => clearInterval(id);
  }, [enabled, refresh]);

  // Owned items changed (bought, sold, deleted): ask again once it's saved.
  const lastOwnedRef = useRef(null);
  useEffect(() => {
    if (!enabled || ownedKey == null) return undefined;
    const prev = lastOwnedRef.current;
    lastOwnedRef.current = ownedKey;
    if (prev === null || prev === ownedKey) return undefined;
    const id = setTimeout(refresh, OWNED_CHANGE_DELAY_MS);
    return () => clearTimeout(id);
  }, [enabled, ownedKey, refresh]);

  return enabled ? data : null;
}
