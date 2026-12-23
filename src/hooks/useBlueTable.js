// The blue % table (src/shared/blueTable.js, 90 KB) for patternPercent. It is
// its own file in the build, fetched the first time something on screen needs
// it: null until then, and always null while `needed` is false.
import { useEffect, useState } from 'react';

let table = null;
let loading = null;

export function useBlueTable(needed) {
  const [, setLoaded] = useState(!!table);
  useEffect(() => {
    if (!needed || table) return undefined;
    let alive = true;
    loading = loading || import('../shared/blueTable').then((m) => { table = m.BLUE_TABLE; });
    loading
      .then(() => { if (alive) setLoaded(true); })
      // Offline or a new deploy: the next item that needs it tries again.
      .catch(() => { loading = null; });
    return () => { alive = false; };
  }, [needed]);
  return needed ? table : null;
}
