// The only script on the public skin pages. Uses the theme picked on the site,
// and counts the visit the same cookieless way as the site (src/utils/siteStats.js).
(function () {
  var theme = null;
  var signedIn = false;
  try {
    theme = localStorage.getItem('cs2-theme');
    signedIn = !!localStorage.getItem('skinroi-signed-in');
  } catch (e) { /* storage is off */ }
  if (theme === 'system') theme = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  if (theme === 'light') document.documentElement.className = 'light';

  if (signedIn || /^(localhost|127\.|\[::1\])/.test(window.location.hostname)) return;
  var params = new URLSearchParams(window.location.search);
  fetch('/api/auth/me?track=1', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event: 'view', ref: document.referrer, utm: params.get('utm_source') || '', campaign: params.get('utm_campaign') || '' }),
    credentials: 'omit',
    keepalive: true,
  }).catch(function () {});
})();
