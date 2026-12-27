// Rarity and float range per skin, from public/skins.json (18 KB
// zipped, written by scripts/build-skin-facts.js). Loaded once, when the first
// card asks for it.
import { useEffect, useState } from 'react';
import { skinFacts } from '../shared/skinFacts';

export { RARITIES, WEAR_BANDS, floatColor, floatStep, skinFacts, skinName } from '../shared/skinFacts';

let table = null;
let loading = null;

export function loadTable() {
  loading = loading || fetch(`${process.env.PUBLIC_URL || ''}/skins.json`)
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((data) => { table = data; return data; })
    // Offline: the next card that mounts tries again.
    .catch(() => { loading = null; return null; });
  return loading;
}

export function useSkinFacts(itemName) {
  const [, setLoaded] = useState(!!table);
  useEffect(() => {
    if (table) return undefined;
    let alive = true;
    loadTable().then((data) => { if (alive && data) setLoaded(true); });
    return () => { alive = false; };
  }, []);
  return skinFacts(table, itemName);
}
