// The Settings page follows the account: settings come with the portfolio (GET
// /api/items) and a change is saved to the server a moment later, so computer
// and phone match. Theme and Hide amounts belong to the screen in front of you
// and stay in this browser. Guests and the demo keep everything local.
import { useEffect, useRef, useState } from 'react';

const SYNCED = ['cnyForChinaMarkets', 'youpinDefaultOnTrades', 'csfloatAutoSync', 'defaultSellPlatform', 'fees', 'balanceAdjust', 'minTradeUsd', 'minTradeBy'];
const SAVE_AFTER_MS = 1500;

// Returns true once this browser has the account's settings (always for guests).
// `remote`: undefined until the account has answered, null when it has none yet.
export function useSettingsSync({ steamId, remote, settingsState, currency, setCurrency }) {
  const { settings, mergeSettings } = settingsState;
  const local = JSON.stringify({ ...Object.fromEntries(SYNCED.map((k) => [k, settings[k]])), currency });
  const saved = useRef(null); // the settings the server has, as `local`
  const ready = useRef(false);
  const [appliedFor, setAppliedFor] = useState(null);

  useEffect(() => { ready.current = false; saved.current = null; }, [steamId]);

  // The account's settings win over this browser's when they arrive.
  useEffect(() => {
    if (!steamId || remote === undefined) return;
    ready.current = true;
    setAppliedFor(steamId);
    if (!remote) return; // first time: the effect below saves this browser's
    const { currency: remoteCurrency, ...rest } = remote;
    const known = Object.fromEntries(SYNCED.filter((k) => k in rest).map((k) => [k, rest[k]]));
    // Money, not a preference: an account without one doesn't take over this browser's.
    known.balanceAdjust = rest.balanceAdjust ?? null;
    mergeSettings(known);
    if (remoteCurrency) setCurrency(remoteCurrency);
    const mine = JSON.parse(local);
    saved.current = JSON.stringify({ ...mine, ...known, currency: remoteCurrency || mine.currency });
  }, [steamId, remote]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!steamId || !ready.current || local === saved.current) return undefined;
    const timer = setTimeout(() => {
      fetch('/api/items?settings=1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: JSON.parse(local) }),
      })
        .then((r) => { if (r.ok) saved.current = local; })
        .catch(() => {}); // saved with the next change
    }, SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [steamId, remote, local]);

  return !steamId || appliedFor === steamId;
}
