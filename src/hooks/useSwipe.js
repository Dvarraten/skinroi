// Swipe sideways between neighbours, like a carousel: the content follows the finger and a
// flick carries it on. Returns the ref for a box that clips; its last child is what moves.
// A missing side (null) only gives way a little.
import { useEffect, useRef } from "react";
import { createSpring, dragVelocity, project, reducedMotion, rubberband } from "../utils/spring";

const INTENT = 8;

export function useSwipe({ onPrev, onNext }) {
  const ref = useRef(null);
  const sides = useRef({});
  useEffect(() => { sides.current = { onPrev, onNext }; });

  useEffect(() => {
    const box = ref.current;
    const moving = box.lastElementChild;
    const spring = createSpring((x) => { moving.style.transform = x ? `translateX(${x}px)` : ""; });
    let drag = null;
    const onStart = (e) => {
      const t = e.touches[0];
      drag = e.touches.length > 1 ? null : { x: t.clientX, y: t.clientY, on: false, from: spring.value, points: [] };
    };
    const onMove = (e) => {
      if (!drag) return;
      const dx = e.touches[0].clientX - drag.x;
      const dy = e.touches[0].clientY - drag.y;
      if (!drag.on) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < INTENT) return;
        if (Math.abs(dy) > Math.abs(dx) || !e.cancelable) { drag = null; return; }
        drag.on = true;
        drag.start = dx;
      }
      e.preventDefault();
      // A drawer around it must not follow as well.
      e.stopPropagation();
      const raw = drag.from + dx - drag.start;
      const open = raw > 0 ? sides.current.onPrev : sides.current.onNext;
      spring.set(open ? raw : rubberband(raw, box.offsetWidth));
      drag.points.push({ at: e.timeStamp, pos: raw });
      if (drag.points.length > 12) drag.points.shift();
    };
    const onEnd = (e) => {
      const ended = drag;
      drag = null;
      if (!ended?.on) return;
      const velocity = e.type === "touchcancel" ? 0 : dragVelocity(ended.points, e.timeStamp);
      const lands = spring.value + project(velocity, 0.997);
      const width = box.offsetWidth;
      const go = lands > width / 2 ? sides.current.onPrev : lands < -width / 2 ? sides.current.onNext : null;
      if (!go || e.type === "touchcancel") { spring.to(0, { velocity, damping: 0.8 }); return; }
      const way = lands > 0 ? 1 : -1;
      if (reducedMotion()) { spring.set(0); go(); return; }
      spring.to(way * width, {
        velocity, response: 0.22,
        // The neighbour comes in from the other side.
        onRest: () => { go(); spring.set(-way * width); spring.to(0, { response: 0.35 }); },
      });
    };
    box.addEventListener("touchstart", onStart, { passive: true });
    box.addEventListener("touchmove", onMove, { passive: false });
    box.addEventListener("touchend", onEnd);
    box.addEventListener("touchcancel", onEnd);
    return () => {
      spring.stop();
      box.removeEventListener("touchstart", onStart);
      box.removeEventListener("touchmove", onMove);
      box.removeEventListener("touchend", onEnd);
      box.removeEventListener("touchcancel", onEnd);
    };
  }, []);
  return ref;
}
