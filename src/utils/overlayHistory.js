// Lets the browser's Back button close an open popup instead of leaving the
// page. While popups are open, one history entry per popup sits on top of the
// page's own ("overlay" in its state is how many), with the same address.
//   - Back takes one away, and the newest popup closes.
//   - A popup closed any other way has its entry taken away here.
//   - Opening a page while a popup is up reuses the popup's entry.
// Every change of the address goes through this file, so the page's own entries
// (hooks/usePageRoute.js) and the popups' never get mixed up.

const popups = []; // close functions, oldest first
const waiting = []; // page changes held back while the browser is stepping back
let stepping = false;
let stepTimer = null;
let scheduled = false;
let onPage = null;
let current = null; // the page entry's id

// How long a step back may take before we stop waiting for it.
const STEP_TIMEOUT_MS = 600;

const state = () => window.history.state || {};
const depth = () => state().overlay || 0;

// The prototype's method, past the wrapper Vercel Analytics puts on
// history.pushState to count page views: opening a menu is not one.
const pushEntry = (data) => window.History.prototype.pushState.call(window.history, data, '');

function settle() {
  scheduled = false;
  if (stepping) return;
  const extra = depth() - popups.length;
  if (extra > 0) {
    stepping = true;
    stepTimer = setTimeout(stepped, STEP_TIMEOUT_MS);
    window.history.go(-extra);
    return;
  }
  for (let n = depth() + 1; n <= popups.length; n++) pushEntry({ ...state(), overlay: n });
}

// Later in the same turn, so a menu that closes as a dialog opens (or React's
// double run of effects in development) leaves the history alone.
function settleSoon() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(settle, 0);
}

function stepped() {
  clearTimeout(stepTimer);
  stepping = false;
  waiting.splice(0).forEach((change) => change());
  settleSoon();
}

function onPop() {
  if (stepping) { stepped(); return; }
  if (state().entry !== current) {
    // Another page: its popups go with it.
    current = state().entry;
    popups.splice(0).forEach((close) => close());
    onPage?.();
  } else {
    popups.splice(depth()).reverse().forEach((close) => close());
  }
  settleSoon();
}

// Called once by the page router: `entry` is the open page's id, `listener`
// runs when Back or Forward goes to another page. Returns the cleanup.
export function watchPages(entry, listener) {
  current = entry;
  onPage = listener;
  window.addEventListener('popstate', onPop);
  settleSoon(); // a reload with a popup open leaves its entry behind
  return () => {
    window.removeEventListener('popstate', onPop);
    onPage = null;
  };
}

// A new page entry. It takes a popup's place when one is on top.
export function openEntry(entry, url, replace = false) {
  current = entry;
  const change = () => window.history[replace || depth() ? 'replaceState' : 'pushState']({ entry }, '', url);
  if (stepping) waiting.push(change);
  else change();
}

// Registers an open popup; the returned function says it has closed.
export function addPopup(close) {
  popups.push(close);
  settleSoon();
  return () => {
    const i = popups.indexOf(close);
    if (i >= 0) popups.splice(i, 1);
    settleSoon();
  };
}
