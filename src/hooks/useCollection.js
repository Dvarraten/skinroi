// The signed-in user's public collection settings (api/_lib/collection.js).
// `collection` is undefined while loading and null when there is none yet.
import { useCallback, useEffect, useState } from "react";

const URL = "/api/items?collection=1";

async function answer(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data.collection;
}

export function useCollection(signedIn) {
  const [collection, setCollection] = useState(undefined);
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    if (!signedIn) return undefined;
    let alive = true;
    fetch(URL).then(answer)
      .then((c) => { if (alive) setCollection(c || null); })
      .catch((e) => { if (alive) setLoadError(e.message); });
    return () => { alive = false; };
  }, [signedIn]);

  const save = useCallback(async (next) => {
    const saved = await fetch(URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    }).then(answer);
    setCollection(saved);
    return saved;
  }, []);

  return { collection, loadError, save };
}
