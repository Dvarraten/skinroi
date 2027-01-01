// Small movements for the parts of the landing page people can try.
import { useEffect, useRef, useState } from 'react';

const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// True from the first time enough of the element is on screen.
export function useSeen(ref, threshold = 0.45) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      setSeen(true);
      io.disconnect();
    }, { threshold });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ref, threshold]);
  return seen;
}

// Moves an element that has just been drawn in its new place there from where it was (a DOMRect), in an arc.
export function flyFrom(el, from) {
  if (!el?.animate || !from || prefersReducedMotion()) return;
  const to = el.getBoundingClientRect();
  if (!to.width) return;
  const x = from.left + from.width / 2 - (to.left + to.width / 2);
  const y = from.top + from.height / 2 - (to.top + to.height / 2);
  const scale = from.width / to.width;
  el.animate([
    { transform: `translate(${x}px, ${y}px) scale(${scale})`, zIndex: 20 },
    { transform: `translate(${x * 0.4}px, ${y * 0.4 - 36}px) scale(${1 + (scale - 1) * 0.4 + 0.08}) rotate(${x > 0 ? 5 : -5}deg)`, zIndex: 20, offset: 0.45 },
    { transform: 'none', zIndex: 20 },
  ], { duration: 620, easing: EASE });
}

// The number on its way to `value`, so a sum counts up instead of jumping.
export function useCount(value, ms = 700) {
  const [shown, setShown] = useState(value);
  const at = useRef(value);
  useEffect(() => {
    const from = at.current;
    if (from === value) return undefined;
    if (prefersReducedMotion() || typeof requestAnimationFrame === 'undefined') {
      at.current = value;
      setShown(value);
      return undefined;
    }
    const start = performance.now();
    let frame;
    const step = (now) => {
      const t = Math.min(1, Math.max(0, now - start) / ms);
      at.current = t === 1 ? value : from + (value - from) * (1 - (1 - t) ** 4);
      setShown(at.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, ms]);
  return shown;
}
