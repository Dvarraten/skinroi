// A small timeline for the landing page's product animation. Every moving part
// is one Web Animation as long as the whole film and looping, so they stay in
// step, can be paused, and can jump to any moment (the video export steps
// through it the same way: scripts/flow-video.js).
//
//   <M at={[{ o: 0, y: 20 }, [500, 600, { o: 1, y: 0 }]]}>…</M>
//
// = starts invisible and 20px down, and from 500 ms takes 600 ms to its place.
// `at` can be a function of pos(key), the middle of the part marked `k={key}`.
import React, { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef } from 'react';

const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
export const EASE = { out: OUT, in: 'cubic-bezier(0.5, 0, 0.9, 0.4)', move: 'cubic-bezier(0.65, 0, 0.2, 1)', step: 'step-end', linear: 'linear' };

const REST = { o: 1, x: 0, y: 0, s: 1, sx: 1, r: 0, blur: 0, seen: true };
const px = (v) => (typeof v === 'number' ? `${v}px` : v);

// The CSS for one moment, with only the properties this part ever moves.
function css(state, used) {
  const out = {};
  if (used.has('o')) out.opacity = state.o;
  if (used.has('blur')) out.filter = `blur(${state.blur}px)`;
  if (used.has('seen')) out.visibility = state.seen ? 'visible' : 'hidden';
  if (['x', 'y', 's', 'sx', 'r'].some((k) => used.has(k))) {
    out.transform = `translate(${px(state.x)}, ${px(state.y)}) rotate(${state.r}deg) scale(${state.s * state.sx}, ${state.s})`;
  }
  return out;
}

// [from, [start, duration, props, easing], …] → Web Animations keyframes.
export function toKeyframes([from, ...moves], total) {
  const used = new Set([from, ...moves.map((m) => m[2])].flatMap((p) => Object.keys(p)));
  let state = { ...REST, ...from };
  const frames = [{ offset: 0, ...css(state, used) }];
  for (const [start, duration, props, easing = OUT] of moves) {
    frames.push({ offset: start / total, easing, ...css(state, used) });
    state = { ...state, ...props };
    frames.push({ offset: Math.min(1, (start + duration) / total), ...css(state, used) });
  }
  frames.push({ offset: 1, ...css(state, used) });
  return frames;
}

const TimelineContext = createContext(null);
export const TimelineProvider = TimelineContext.Provider;

// The film's controls. Parts register themselves; `build` (once they are on the
// page) turns them into animations.
export function useTimeline(total) {
  const parts = useRef(new Map());
  const anims = useRef([]);
  const stage = useRef(null);

  const add = useCallback((el, at) => {
    parts.current.set(el, at);
    return () => parts.current.delete(el);
  }, []);

  const time = useCallback(() => {
    const t = anims.current[0]?.currentTime;
    return t == null ? 0 : Number(t) % total;
  }, [total]);

  const seek = useCallback((ms) => { anims.current.forEach((a) => { a.currentTime = ms; }); }, []);
  const pause = useCallback(() => {
    const t = time();
    anims.current.forEach((a) => a.pause());
    seek(t);
  }, [seek, time]);
  const play = useCallback(() => { anims.current.forEach((a) => a.play()); }, []);

  const build = useCallback((ms) => {
    anims.current.forEach((a) => a.cancel());
    anims.current = [];
    const root = stage.current;
    if (!root || !root.animate) return () => {};
    // The stage is drawn at a fixed size and scaled to fit, so measure back.
    const box = root.getBoundingClientRect();
    const scale = box.width / root.offsetWidth || 1;
    const pos = (key) => {
      const r = root.querySelector(`[data-k="${key}"]`).getBoundingClientRect();
      return { x: (r.left + r.width / 2 - box.left) / scale, y: (r.top + r.height / 2 - box.top) / scale };
    };
    const ready = [...parts.current].map(([el, at]) => [el, toKeyframes(typeof at === 'function' ? at(pos) : at, total)]);
    anims.current = ready.map(([el, frames]) => {
      const a = el.animate(frames, { duration: total, iterations: Infinity, fill: 'both' });
      a.pause();
      a.currentTime = ms;
      return a;
    });
    return () => anims.current.forEach((a) => a.cancel());
  }, [total]);

  return useMemo(() => ({ add, stage, build, seek, pause, play, time }), [add, build, seek, pause, play, time]);
}

// A moving part. `at` is read when the animation is built, so it may be inline.
export function M({ at, k, as: Tag = 'div', children, ...rest }) {
  const { add } = useContext(TimelineContext);
  const ref = useRef(null);
  const atRef = useRef(at);
  useLayoutEffect(() => add(ref.current, atRef.current), [add]);
  return <Tag ref={ref} data-k={k} {...rest}>{children}</Tag>;
}
