// Flies a copy of an element (an item image) to another element on the page,
// e.g. from a Trades card to Portfolio in the navigation (added items) or to
// its row in "Recent activity" (sold items). The copy is fixed
// to the viewport, follows a slight arc and shrinks to the target's size.
// Resolves true when it flew, false when it couldn't (no target, target off
// screen, reduced motion): the caller then plays its usual exit instead.
// Rules: DESIGN.md, Motion.

const FLY_MS = 480;

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function onScreen(r) {
  return r.width > 0 && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth;
}

// Can `fromEl` fly to `toEl` right now?
export function canFly(fromEl, toEl) {
  if (!fromEl || !toEl || reducedMotion() || typeof fromEl.animate !== 'function') return false;
  return onScreen(fromEl.getBoundingClientRect()) && onScreen(toEl.getBoundingClientRect());
}

// `delay` (ms) staggers several flights; the copy is made at once, so the
// source may leave the page while it waits.
export function flyTo(fromEl, toEl, { duration = FLY_MS, delay = 0 } = {}) {
  if (!canFly(fromEl, toEl)) return Promise.resolve(false);
  const a = fromEl.getBoundingClientRect();
  const b = toEl.getBoundingClientRect();

  const ghost = fromEl.cloneNode(true);
  ghost.removeAttribute('id');
  ghost.setAttribute('aria-hidden', 'true');
  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${a.left}px`,
    top: `${a.top}px`,
    width: `${a.width}px`,
    height: `${a.height}px`,
    margin: '0',
    maxWidth: 'none',
    maxHeight: 'none',
    zIndex: '60',
    pointerEvents: 'none',
    transformOrigin: 'top left',
    willChange: 'transform',
    visibility: 'visible', // the caller may already have hidden the source
  });
  document.body.appendChild(ghost);

  // Fit inside the target and centre on it.
  const s = Math.min(b.width / a.width, b.height / a.height);
  const dx = b.left + (b.width - a.width * s) / 2 - a.left;
  const dy = b.top + (b.height - a.height * s) / 2 - a.top;
  const lift = Math.min(60, Math.abs(dy) * 0.25 + 24); // the arc's height

  const anim = ghost.animate(
    [
      { transform: 'translate(0px, 0px) scale(1)' },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - lift}px) scale(${(1 + s) / 2 + 0.06})`, offset: 0.45 },
      { transform: `translate(${dx}px, ${dy}px) scale(${s})` },
    ],
    { duration, delay, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'both' },
  );
  const done = () => { ghost.remove(); };
  return anim.finished.then(() => { done(); return true; }, () => { done(); return false; });
}

// The first element matching `selector` that is on screen: the sidebar and the
// phone tab bar both carry a Portfolio target, only one of them shows.
export function visibleTarget(selector) {
  return [...document.querySelectorAll(selector)].find((el) => onScreen(el.getBoundingClientRect())) || null;
}

// A short bump on the element the picture landed in.
export function pulse(el) {
  if (!el || reducedMotion() || typeof el.animate !== 'function') return;
  el.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.25)', offset: 0.4 }, { transform: 'scale(1)' }],
    { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  );
}
