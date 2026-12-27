// Tells an app that has been open since before a deploy that there is a new
// version. The page's main script has a name made from its content, so a
// different name in a fresh index.html means a new version. Never reloads by
// itself: something may be half typed or not saved yet.
const MAIN_RE = /\/static\/js\/main\.[0-9a-z]+\.js/;
const CHECK_GAP_MS = 10 * 60 * 1000;

export const mainScript = (html) => MAIN_RE.exec(html)?.[0] || null;

const runningScript = () => mainScript([...document.scripts].map((s) => s.src).join('\n'));

// Looks when the app comes back on screen, at most every 10 min. Returns the
// function that stops it. The dev server has no such script name, so nothing
// happens there.
export function watchForNewVersion(onNew, { now = Date.now, running = runningScript() } = {}) {
  if (!running) return undefined;
  let last = now();
  const check = async () => {
    if (document.visibilityState !== 'visible' || now() - last < CHECK_GAP_MS) return;
    last = now();
    try {
      const res = await fetch('/', { cache: 'no-store' });
      const latest = res.ok ? mainScript(await res.text()) : null;
      if (latest && latest !== running) onNew();
    } catch { /* offline: next time */ }
  };
  document.addEventListener('visibilitychange', check);
  return () => document.removeEventListener('visibilitychange', check);
}
