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

  // A click elsewhere or Escape closes an open menu in the header.
  var closeMenus = function (inside) {
    Array.prototype.forEach.call(document.querySelectorAll('header details[open]'), function (d) {
      if (!d.contains(inside)) d.open = false;
    });
  };
  document.addEventListener('click', function (e) { closeMenus(e.target); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenus(null); });

  // Sort and filter a list of skins in place.
  document.addEventListener('DOMContentLoaded', function () {
    var form = document.querySelector('form.filters');
    if (!form) return;
    var grid = document.querySelector('.tiles');
    var tiles = Array.prototype.slice.call(grid.children);
    var original = tiles.slice();
    var status = form.querySelector('[role=status]');
    var value = function (name) { return form.elements[name] ? form.elements[name].value : ''; };
    var apply = function () {
      var words = value('q').toLowerCase().split(/[\s|]+/).filter(Boolean);
      var max = parseFloat(value('max'));
      var tier = value('tier');
      var statTrak = form.elements.stattrak && form.elements.stattrak.checked;
      var sort = value('sort');
      var price = function (t) { return parseFloat(t.dataset.price) || (sort === 'low' ? Infinity : -1); };
      // No sort picked: the order the page came in.
      tiles = original.slice();
      if (sort) tiles.sort(function (a, b) {
        if (sort === 'name') return a.dataset.name.localeCompare(b.dataset.name);
        var x = price(a);
        var y = price(b);
        if (x === y) return 0;
        return (x < y) === (sort === 'low') ? -1 : 1;
      });
      var shown = 0;
      tiles.forEach(function (t) {
        var hide = words.some(function (w) { return t.dataset.name.indexOf(w) < 0; })
          || (max >= 0 && !(parseFloat(t.dataset.price) <= max))
          || (tier && t.dataset.tier !== tier)
          || (statTrak && !t.hasAttribute('data-stattrak'));
        t.hidden = !!hide;
        if (!hide) shown += 1;
        grid.appendChild(t);
      });
      status.textContent = shown === tiles.length ? '' : shown + ' of ' + tiles.length + ' ' + (form.dataset.noun || 'skins');
    };
    form.addEventListener('input', apply);
    form.addEventListener('change', apply);
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    form.hidden = false;
    apply();
  });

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
