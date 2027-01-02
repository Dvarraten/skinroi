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
  if (theme === 'light') document.documentElement.classList.add('light');

  if (signedIn) document.documentElement.classList.add('signed-in');

  // The sidebar (api/_lib/skin-pages/sidebar.js): what the server can't know about the visitor.
  var OWNER_PAGES = [
    ['/csfloat-watch', 'CSFloat Watch', '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M22 8c0-2.3-.8-4.3-2-6"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/><path d="M4 2C2.8 3.7 2 5.7 2 8"/>'],
    ['/daily-recap', 'Daily Recap', '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/>'],
    ['/forum-post', 'Forum Post', '<path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"/><path d="M7 11h10"/><path d="M7 15h6"/><path d="M7 7h8"/>'],
    ['/statistics', 'Site Statistics', '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>'],
  ];
  document.addEventListener('DOMContentLoaded', function () {
    var menu = document.getElementById('menu');
    var account = null;
    // Left there by the app (src/utils/earlyFetch.js), so these pages ask the server nothing.
    try { account = signedIn && JSON.parse(localStorage.getItem('skinroi-account')); } catch (e) { /* off or broken */ }
    if (account) {
      if (account.name) document.querySelector('[data-account]').textContent = account.name;
      if (/^https:\/\//.test(account.avatar || '')) {
        var img = new Image(28, 28);
        img.alt = '';
        img.referrerPolicy = 'no-referrer';
        img.onload = function () { document.querySelector('.account i').replaceWith(img); };
        img.src = account.avatar;
      }
      if (account.owner) {
        var nav = document.createElement('nav');
        nav.className = 'owner';
        nav.setAttribute('aria-label', 'Private pages');
        nav.innerHTML = '<p>Only you</p>' + OWNER_PAGES.map(function (p) {
          return '<a href="' + p[0] + '"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p[2] + '</svg><span>' + p[1] + '</span></a>';
        }).join('');
        menu.appendChild(nav);
      }
    }

    // The app on an iPhone needs a code to finish the sign-in (src/components/SignInCode.jsx),
    // which only the landing page's button shows.
    if (navigator.standalone) {
      Array.prototype.forEach.call(document.querySelectorAll('a[href^="/api/auth/steam"]'), function (a) {
        a.href = '/?landing=1&utm_source=skin-page';
      });
    }

    document.querySelector('[data-theme-button]').addEventListener('click', function () {
      var light = document.documentElement.classList.toggle('light');
      try { localStorage.setItem('cs2-theme', light ? 'light' : 'dark'); } catch (e) { /* storage is off */ }
    });
    // Signs out as the app does (src/hooks/useAuth.js), and stays on the page.
    var signOut = document.querySelector('[data-sign-out]');
    signOut.addEventListener('click', function () {
      var label = signOut.querySelector('span');
      signOut.disabled = true;
      fetch('/api/auth/logout', { method: 'POST' }).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        try {
          localStorage.removeItem('skinroi-signed-in');
          localStorage.removeItem('skinroi-account');
        } catch (e) { /* storage is off */ }
        // Reads the page again, now as a visitor.
        window.location.reload();
      }).catch(function () {
        signOut.disabled = false;
        label.textContent = "Couldn't sign out. Try again";
      });
    });
    // A link to a section of the open page doesn't leave it, so close the phone's menu.
    menu.addEventListener('click', function (e) {
      if (e.target.closest('a') && menu.hidePopover) {
        try { menu.hidePopover(); } catch (err) { /* not open */ }
      }
    });

    // The next page's sidebar stays where this one was scrolled, with the open link in view.
    try { menu.scrollTop = Number(sessionStorage.getItem('skinroi-menu-scroll')) || 0; } catch (e) { /* storage is off */ }
    var showOpen = function () {
      var open = menu.querySelector('a.open');
      if (!open) return;
      var box = menu.getBoundingClientRect();
      var list = open.nextElementSibling;
      var last = (list && list.tagName === 'UL' ? list : open).getBoundingClientRect();
      var first = open.getBoundingClientRect();
      if (last.bottom > box.bottom) menu.scrollTop += Math.min(last.bottom - box.bottom, first.top - box.top);
      else if (first.top < box.top) menu.scrollTop -= box.top - first.top;
    };
    showOpen();
    menu.addEventListener('toggle', function (e) { if (e.newState === 'open') showOpen(); });
    window.addEventListener('pagehide', function () {
      try { sessionStorage.setItem('skinroi-menu-scroll', String(menu.scrollTop)); } catch (e) { /* storage is off */ }
    });
  });

  // Long lists: all of it is in the page (Google and visitors without scripts get it),
  // but only the first part is shown. data-first is how many, data-rows how many rows.
  function limited(box, items) {
    var rows = parseInt(box.dataset.rows, 10);
    var columns = rows ? getComputedStyle(box).gridTemplateColumns.split(' ').length : 0;
    var first = rows ? Math.max(4, rows * columns) : parseInt(box.dataset.first, 10) || Infinity;
    var most = first;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'button more';
    var after = box.tagName === 'TBODY' ? box.parentNode : box;
    after.parentNode.insertBefore(button, after.nextSibling);
    var matching = items;
    var draw = function () {
      items.forEach(function (item) { item.hidden = true; });
      matching.slice(0, most).forEach(function (item) { item.hidden = false; });
      var left = matching.length - most;
      button.hidden = !(left > 0);
      button.textContent = left > first && !rows ? 'Show ' + first + ' more' : 'Show all ' + matching.length.toLocaleString('en-US');
    };
    button.addEventListener('click', function () {
      var next = matching[most];
      most = rows || matching.length - most <= first ? Infinity : most + first;
      draw();
      // The keyboard goes on from the first new one, not from the button that moved.
      var link = next && (next.matches('a') ? next : next.querySelector('a'));
      if (link) link.focus({ preventScroll: true });
    });
    draw();
    return function (found) { matching = found; most = first; draw(); };
  }

  // Sort and filter a list in place.
  function filterable(form, box) {
    var original = Array.prototype.slice.call(box.children);
    var show = limited(box, original);
    var status = form.querySelector('[role=status]');
    var value = function (name) { return form.elements[name] ? form.elements[name].value : ''; };
    var apply = function () {
      var words = value('q').toLowerCase().split(/[\s|]+/).filter(Boolean);
      var max = parseFloat(value('max'));
      var tier = value('tier');
      var statTrak = form.elements.stattrak && form.elements.stattrak.checked;
      var sort = value('sort');
      // "high" and "low" are by price; other sorts are a data attribute, highest first.
      var key = sort === 'high' || sort === 'low' ? 'price' : sort;
      var number = function (t) { return parseFloat(t.dataset[key]) || (sort === 'low' ? Infinity : -1); };
      // No sort picked: the order the page came in.
      var items = original.slice();
      if (sort) items.sort(function (a, b) {
        if (sort === 'name') return a.dataset.name.localeCompare(b.dataset.name);
        var x = number(a);
        var y = number(b);
        if (x === y) return 0;
        return (x < y) === (sort === 'low') ? -1 : 1;
      });
      items.forEach(function (t) { box.appendChild(t); });
      var found = items.filter(function (t) {
        return !(words.some(function (w) { return t.dataset.name.indexOf(w) < 0; })
          || (max >= 0 && !(parseFloat(t.dataset.price) <= max))
          || (tier && t.dataset.tier !== tier)
          || (statTrak && !t.hasAttribute('data-stattrak')));
      });
      show(found);
      var noun = form.dataset.noun || 'skins';
      status.textContent = found.length === items.length ? '' : found.length ? found.length + ' of ' + items.length + ' ' + noun : 'No ' + noun + ' match.';
    };
    form.addEventListener('input', apply);
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    form.hidden = false;
    // The browser fills the fields in again on a page it goes back to.
    apply();
    window.addEventListener('pageshow', function (e) { if (!e.persisted) apply(); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var form = document.querySelector('form.filters');
    var list = document.querySelector('[data-list]');
    if (form && list) filterable(form, list);
    Array.prototype.forEach.call(document.querySelectorAll('[data-first], [data-rows]'), function (box) {
      if (box !== list) limited(box, Array.prototype.slice.call(box.children));
    });
    // From 768px the sheet scrolls and not the document (page.css). The browser then neither
    // keeps its place for Back nor scrolls it with the keyboard until something in it has focus.
    var sheet = document.querySelector('.sheet');
    if (matchMedia('(min-width: 768px)').matches) {
      sheet.tabIndex = -1;
      if (document.activeElement === document.body) sheet.focus({ preventScroll: true });
      var arrival = performance.getEntriesByType('navigation')[0];
      var place = window.history.state && window.history.state.scroll;
      if (place && arrival && arrival.type !== 'navigate') {
        sheet.scrollTop = place;
        return;
      }
    }
    // Shorter lists above it have moved the section the address points to.
    var target = window.location.hash.length > 1 && document.getElementById(window.location.hash.slice(1));
    if (target) target.scrollIntoView();
  });

  window.addEventListener('pagehide', function () {
    var sheet = document.querySelector('.sheet');
    try { window.history.replaceState(Object.assign({}, window.history.state, { scroll: sheet.scrollTop }), ''); } catch (e) { /* not now */ }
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
