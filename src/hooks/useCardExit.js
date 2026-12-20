// Card exits for lists of cards (Trades). A card that is added, sold or
// dismissed plays a short exit before it leaves the list, and the cards
// around it glide into their new places instead of jumping (FLIP).
// Rules: DESIGN.md, Motion. CSS: .card-exit / .card-done in index.css.
import { useCallback, useLayoutEffect, useRef, useState } from 'react';

// 'done' = added or sold (a check, then the card lifts away);
// 'dismiss' = removed without saving (fades and shrinks);
// 'fly' = the picture flies to Recent activity (useFlyTo) while the card fades.
const EXIT_MS = { done: 520, dismiss: 200, fly: 260 };
const MOVE_MS = 260;

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function useCardExit() {
  const [leaving, setLeaving] = useState({}); // key -> 'done' | 'dismiss'
  const busy = useRef(new Set());

  // Mark `key` as leaving, then run `commit` (the real removal) once the
  // exit has played. A second click on a leaving card is ignored.
  const exit = useCallback((key, kind, commit) => {
    if (busy.current.has(key)) return;
    busy.current.add(key);
    setLeaving((m) => ({ ...m, [key]: kind }));
    const wait = reducedMotion() ? 120 : EXIT_MS[kind] || EXIT_MS.dismiss;
    setTimeout(() => {
      commit();
      busy.current.delete(key);
      setLeaving((m) => {
        const next = { ...m };
        delete next[key];
        return next;
      });
    }, wait);
  }, []);

  return { leaving, exit };
}

// Animates children with a data-flip-key from their old position to the new
// one whenever the list changes. `deps` should change when items come or go.
export function useFlip(containerRef, deps) {
  const rects = useRef(new Map());

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const nodes = Array.from(el.querySelectorAll(':scope > [data-flip-key]'));
    const next = new Map();
    const skip = reducedMotion();
    // Positions relative to the container, so scrolling between two renders
    // doesn't read as movement.
    const box = el.getBoundingClientRect();
    for (const node of nodes) {
      const key = node.dataset.flipKey;
      const r = node.getBoundingClientRect();
      const rect = { left: r.left - box.left, top: r.top - box.top };
      next.set(key, rect);
      const prev = rects.current.get(key);
      if (skip || !prev || !node.animate) continue;
      const dx = prev.left - rect.left;
      const dy = prev.top - rect.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      node.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
        { duration: MOVE_MS, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
      );
    }
    rects.current = next;
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}
