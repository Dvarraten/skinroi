// Cookieless visit counting for the owner's statistics page (api/_lib/stats.js).
// Sends no cookies and stores nothing in the browser: the server counts a
// visitor once a day from a salted hash it never keeps. Off on localhost.

const isLocal = () => /^(localhost|127\.|\[::1\])/.test(window.location.hostname);

export function trackStat(event, extra = {}) {
  try {
    if (isLocal()) return;
    const params = new URLSearchParams(window.location.search);
    const body = JSON.stringify({
      event,
      ref: event === 'view' ? document.referrer || '' : undefined,
      utm: event === 'view' ? params.get('utm_source') || params.get('ref') || '' : undefined,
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
