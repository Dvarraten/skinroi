// A page in its own file, downloaded when it is needed. `preload()` fetches it
// ahead of time, so opening the page doesn't have to wait.
import { createElement, lazy, useState } from 'react';

const RELOAD_KEY = 'skinroi-chunk-reload';
const RELOAD_GAP_MS = 60_000;

// A new deploy removes the old files, so a tab that was open during it can ask
// for one that is gone. A reload gets the new version; once a minute at most,
// so being offline can't put the page in a loop.
export function reloadForNewVersion(err, now = Date.now(), reload = () => window.location.reload()) {
  let last = 0;
  try { last = Number(sessionStorage.getItem(RELOAD_KEY)) || 0; } catch { throw err; }
  if (now - last < RELOAD_GAP_MS) throw err;
  try { sessionStorage.setItem(RELOAD_KEY, String(now)); } catch { throw err; }
  reload();
  return new Promise(() => {}); // keeps the placeholder up until the reload
}

export function lazyPage(load) {
  let Loaded = null;
  const get = () => load().then((m) => { Loaded = m.default; return m; });
  const Lazy = lazy(() => get().catch(reloadForNewVersion));
  // Once the file is here the page renders straight away. lazy() alone would
  // still show the placeholder first, and React keeps that up for 300 ms. The
  // choice is kept in state so a page that is open never remounts.
  function Page(props) {
    const [Component] = useState(() => Loaded || Lazy);
    return createElement(Component, props);
  }
  Page.preload = () => get().catch(() => {});
  return Page;
}

// Runs when the browser has nothing better to do.
export function whenIdle(fn) {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(fn, { timeout: 5000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(fn, 1500);
  return () => clearTimeout(id);
}
