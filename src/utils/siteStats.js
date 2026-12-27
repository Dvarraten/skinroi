// Cookieless visit counting for the owner's statistics page (api/_lib/stats.js).
// Sends no cookies and stores nothing in the browser: the server counts a
// visitor once a day from a salted hash it never keeps. Off on localhost.
import { knownPath } from '../shared/pagePaths';
import { isIosApp } from './installedApp';

const isLocal = () => /^(localhost|127\.|\[::1\])/.test(window.location.hostname);

// Where this page load came from, read once when the site opens, so it is
// still known after the app changes the address or when the visitor signs in
// later in the same visit. Kept in memory only (gone on reload).
const arrival = (() => {
  try {
    const params = new URLSearchParams(window.location.search);
    let from = '';
    try { from = document.referrer ? new URL(document.referrer).origin : ''; } catch { /* none */ }
    return {
      utm: params.get('utm_source') || params.get('ref') || '',
      campaign: params.get('utm_campaign') || '',
      ref: document.referrer || '',
      from,
    };
  } catch {
    return { utm: '', campaign: '', ref: '', from: '' };
  }
})();

export function trackStat(event, extra = {}) {
  try {
    if (isLocal()) return;
    const body = JSON.stringify({
      event,
      ref: event === 'view' ? arrival.ref : undefined,
      utm: event === 'view' ? arrival.utm : undefined,
      campaign: event === 'view' ? arrival.campaign : undefined,
      ...extra,
    });
    fetch('/api/auth/me?track=1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      credentials: 'omit',
      keepalive: true,
    }).catch(() => {});
  } catch { /* counting never breaks the page */ }
}

// A signed-in account opened a page, told once per page load for each page
// (the owner's list of accounts, api/_lib/accounts.js).
const opened = new Set();
export function trackPageOpened(page) {
  try {
    if (!page || isLocal() || opened.has(page)) return;
    opened.add(page);
    fetch('/api/auth/me?opened=1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ page }),
      keepalive: true,
    }).catch(() => {});
  } catch { /* counting never breaks the page */ }
}

// The Steam sign-in address, carrying where this visit came from so a new
// account can be counted per source (utm_source, utm_campaign and the
// referring site's origin only; the server keeps just a label like "reddit")
// and the open page, which the sign-in leads back to.
export function steamLoginUrl() {
  const params = new URLSearchParams();
  if (arrival.utm) params.set('src', arrival.utm.slice(0, 64));
  if (arrival.campaign) params.set('cmp', arrival.campaign.slice(0, 64));
  if (arrival.from && arrival.from !== window.location.origin) params.set('from', arrival.from);
  const page = knownPath(window.location.pathname);
  if (page !== '/') params.set('next', page);
  // The iPhone app may need a code to finish (components/SignInCode.jsx).
  if (isIosApp()) params.set('app', '1');
  const q = params.toString();
  return q ? `/api/auth/steam?${q}` : '/api/auth/steam';
}

// Vercel Web Analytics: page views with referrer and UTM tags in the Vercel
// dashboard. Cookieless; the script is served from our own domain
// (/_vercel/insights), so the CSP needs no change. It only answers once
// Analytics is enabled for the project in Vercel (until then it is a 404).
export function loadVercelAnalytics() {
  try {
    if (isLocal() || document.querySelector('script[src="/_vercel/insights/script.js"]')) return;
    const s = document.createElement('script');
    s.src = '/_vercel/insights/script.js';
    s.defer = true;
    document.head.appendChild(s);
  } catch { /* analytics never breaks the page */ }
}
