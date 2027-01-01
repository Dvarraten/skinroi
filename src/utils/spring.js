// Spring motion for what a finger can move (components/Sheet.jsx, hooks/useSwipe.js). It always
// starts from where the thing is and the speed it has, so it can be caught and turned at any
// moment. `damping` 1 settles without overshoot; less only after a flick. `response` is roughly
// how many seconds it takes to get there.
const STEP = 1 / 240;

// One step of the clock: [value, velocity] after `dt` seconds on the way to `target`.
export function springStep(value, velocity, target, { damping = 1, response = 0.35 }, dt) {
  const w = (2 * Math.PI) / response;
  let x = value;
  let v = velocity;
  for (let left = dt; left > 1e-9; left -= STEP) {
    const h = Math.min(STEP, left);
    v += (-w * w * (x - target) - 2 * damping * w * v) * h;
    x += v * h;
  }
  return [x, v];
}

export function createSpring(onChange) {
  let value = 0;
  let velocity = 0;
  let frame = null;
  const stop = () => { cancelAnimationFrame(frame); frame = null; };
  return {
    get value() { return value; },
    get moving() { return frame !== null; },
    stop,
    // Put it somewhere at once (a finger moves it).
    set(next) { stop(); value = next; velocity = 0; onChange(value); },
    to(target, { velocity: start, onRest, ...options } = {}) {
      stop();
      if (start !== undefined) velocity = start;
      let last = null;
      const tick = (now) => {
        // A tab in the background gets no frames: don't jump when it is back.
        const dt = last === null ? 1 / 60 : Math.min(0.05, (now - last) / 1000);
        last = now;
        [value, velocity] = springStep(value, velocity, target, options, dt);
        if (Math.abs(value - target) < 0.4 && Math.abs(velocity) < 12) {
          value = target;
          velocity = 0;
          frame = null;
          onChange(value);
          onRest?.();
          return;
        }
        frame = requestAnimationFrame(tick);
        onChange(value);
      };
      frame = requestAnimationFrame(tick);
    },
  };
}

// How much further a flick would carry it (Apple's formula for scrolling), in px.
export const project = (velocity, rate = 0.998) => ((velocity / 1000) * rate) / (1 - rate);

// Past the edge it follows less and less.
export const rubberband = (over, size) => (over * size * 0.55) / (size + 0.55 * Math.abs(over));

// Speed over the last moments of a drag, in px/s. points: [{ at: ms, pos }].
export function dragVelocity(points, now) {
  const recent = points.filter((p) => now - p.at < 100);
  if (recent.length < 2) return 0;
  const first = recent[0];
  const last = recent[recent.length - 1];
  return last.at > first.at ? ((last.pos - first.pos) / (last.at - first.at)) * 1000 : 0;
}

export const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
