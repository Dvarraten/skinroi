// Which page is open, kept in the address bar: every page has its own address
// (utils/routes.js), the browser's Back and Forward move between pages, a
// reload stays on the page, and Back returns to where the page was scrolled.
import { useCallback, useEffect, useRef, useState } from 'react';
import { openEntry, watchPages } from '../utils/overlayHistory';
import { pageFromLocation, pathFor } from '../utils/routes';

// Scroll position per history entry, for this page load. The pages' scroll
// container carries data-page-scroll (components/PageHeader.jsx).
const positions = new Map();
const RESTORE_MS = 1500;
let lastEntry = 0;
const newEntry = () => { lastEntry = Math.max(Date.now(), lastEntry + 1); return lastEntry; };
const entryId = () => window.history.state?.entry ?? 0;

// Scrolls the page back once its content is tall enough (lists grow as they
// are scrolled). Stops when it got there, or when the user scrolls.
function restoreScroll(top) {
  const until = Date.now() + RESTORE_MS;
  let stopped = false;
  const stop = () => { stopped = true; };
  const events = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
  events.forEach((e) => window.addEventListener(e, stop, { once: true, passive: true }));
  const step = () => {
    const el = document.querySelector('[data-page-scroll]');
    if (!stopped && el) el.scrollTop = top;
    if (!stopped && Date.now() < until && (!el || Math.abs(el.scrollTop - top) > 2)) {
      requestAnimationFrame(step);
      return;
    }
    events.forEach((e) => window.removeEventListener(e, stop));
  };
  requestAnimationFrame(step);
}

export function usePageRoute() {
  const [page, setPage] = useState(() => pageFromLocation(window.location));
  const pageRef = useRef(page);

  useEffect(() => {
    // Give the first entry its page's address (?page=trades becomes /trades),
    // keeping other parameters such as utm tags.
    const params = new URLSearchParams(window.location.search);
    params.delete('page');
    params.delete('landing'); // App.js has read it; a reload shows the app
    const rest = params.toString();
    window.history.replaceState(
      { ...window.history.state, entry: entryId() || newEntry() }, '',
      `${pathFor(pageRef.current)}${rest ? `?${rest}` : ''}${window.location.hash}`,
    );

    const onPop = () => {
      const top = positions.get(entryId()) || 0;
      pageRef.current = pageFromLocation(window.location);
      setPage(pageRef.current);
      restoreScroll(top);
    };
    const onScroll = (e) => {
      if (e.target?.hasAttribute?.('data-page-scroll')) positions.set(entryId(), e.target.scrollTop);
    };
    const stopWatching = watchPages(entryId(), onPop);
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      stopWatching();
      document.removeEventListener('scroll', onScroll, { capture: true });
    };
  }, []);

  // `replace` swaps the current entry instead of adding one (a redirect).
  const navigate = useCallback((next, { replace = false } = {}) => {
    const target = next || null;
    if (target === pageRef.current) return;
    pageRef.current = target;
    const el = document.querySelector('[data-page-scroll]');
    if (el) positions.set(entryId(), el.scrollTop);
    openEntry(newEntry(), pathFor(target), replace);
    setPage(target);
  }, []);

  return [page, navigate];
}
