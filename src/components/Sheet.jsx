// The shell of every dialog. On phones it is a sheet from the bottom edge that follows the
// finger and can be flicked away; from 640px a box in the middle, or a drawer from the right
// (side="right"). `center` keeps it in the middle on phones too (short questions).
//
// The caller keeps useDialog (Escape, Back, Tab) and passes its ref. Closing is just
// unmounting: a copy of the sheet plays the way out.
import React, { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { X } from "lucide-react";
import { createSpring, dragVelocity, project, reducedMotion, rubberband } from "../utils/spring";

const PHONE = "(max-width: 639px)";
const INTENT = 8; // px before a touch counts as a drag
const DIM = "bg-black/50 backdrop-blur-[6px]";

// Play a copy of the closed sheet out the way it came.
function playExit(layer, moves) {
  if (!layer.animate || document.hidden) return;
  const copy = layer.cloneNode(true);
  const scrolled = [...layer.querySelectorAll("*")];
  copy.setAttribute("aria-hidden", "true");
  copy.inert = true;
  copy.style.pointerEvents = "none";
  const still = reducedMotion();
  // After this turn: React may put the same sheet back (its double run in development).
  queueMicrotask(() => {
    if (layer.isConnected) return;
    document.body.appendChild(copy);
    [...copy.querySelectorAll("*")].forEach((el, i) => {
      el.removeAttribute("id");
      el.style.animation = "none";
      const from = scrolled[i];
      if (from.scrollTop) el.scrollTop = from.scrollTop;
      if (from.tagName === "CANVAS" && from.width) el.getContext("2d")?.drawImage(from, 0, 0);
    });
    const [dim, box] = copy.children;
    const options = { duration: still ? 100 : 220, easing: "cubic-bezier(0.32, 0, 0.67, 0.4)", fill: "forwards" };
    dim.animate({ opacity: 0 }, options);
    box.animate(still || !moves ? { opacity: 0, ...(still ? {} : { scale: 0.96 }) } : { translate: moves }, options)
      .finished.catch(() => {}).then(() => copy.remove());
  });
}

// Can the touched spot itself still scroll back towards the edge the sheet is dragged to?
function scrolledInside(from, box, axis) {
  for (let el = from; el && el !== box; el = el.parentElement) {
    if ((axis === "y" ? el.scrollTop : el.scrollLeft) > 0) return true;
  }
  return false;
}

export default function Sheet({
  theme, dialogRef, onClose, as: Tag = "div", size = "sm:max-w-sm", side = "bottom", center = false,
  dismissible = true, layerClass = "z-[70]", className = "", children, ...rest
}) {
  const layerRef = useRef(null);
  const dimRef = useRef(null);
  const ownRef = useRef(null);
  const boxRef = dialogRef || ownRef;
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  // "y" = a sheet at the bottom, "x" = a drawer on the right, null = a box in the middle.
  const axisNow = useCallback(() => {
    if (center) return null;
    if (window.matchMedia?.(PHONE)?.matches) return "y";
    return side === "right" ? "x" : null;
  }, [center, side]);

  useLayoutEffect(() => {
    const layer = layerRef.current;
    const box = boxRef.current;
    let axis = axisNow();
    let gone = false;
    const length = () => (axis === "x" ? box.offsetWidth : box.offsetHeight) || 1;
    const spring = createSpring((at) => {
      box.style.transform = at ? `translate${axis === "x" ? "X" : "Y"}(${at}px)` : "";
      dimRef.current.style.opacity = at > 0 ? Math.max(0, 1 - at / length()) : "";
    });
    if (axis && !reducedMotion()) {
      spring.set(length());
      spring.to(0, { response: 0.4 });
    }

    let drag = null;
    const onStart = (e) => {
      if (e.touches.length > 1 || gone) { drag = null; return; }
      const next = axisNow();
      if (next !== axis) { spring.set(0); axis = next; }
      if (!axis || !dismissible) return;
      // Fields and sliders use the finger themselves.
      if (e.target.closest("input, textarea, select, [data-own-drag]")) return;
      const t = e.touches[0];
      drag = {
        x: t.clientX, y: t.clientY, on: false, from: spring.value, points: [],
        handle: !!e.target.closest("[data-sheet-handle]"),
        scrolled: scrolledInside(e.target, box, axis),
      };
      // Caught on its way: it stays under the finger.
      if (spring.moving) spring.stop();
    };
    const onMove = (e) => {
      if (!drag) return;
      const t = e.touches[0];
      const along = axis === "x" ? t.clientX - drag.x : t.clientY - drag.y;
      const across = axis === "x" ? t.clientY - drag.y : t.clientX - drag.x;
      if (!drag.on) {
        if (Math.max(Math.abs(along), Math.abs(across)) < INTENT) return;
        const away = along > 0 && !drag.scrolled;
        if (Math.abs(across) > Math.abs(along) || !(away || drag.handle) || !e.cancelable) {
          drag = null;
          if (spring.value) spring.to(0);
          return;
        }
        drag.on = true;
        drag.start = along;
      }
      e.preventDefault();
      const raw = drag.from + along - drag.start;
      spring.set(raw < 0 ? rubberband(raw, length()) : raw);
      drag.points.push({ at: e.timeStamp, pos: raw });
      if (drag.points.length > 12) drag.points.shift();
    };
    const onEnd = (e) => {
      const ended = drag;
      drag = null;
      if (!ended || gone) return;
      if (!ended.on) { if (spring.value) spring.to(0); return; }
      const velocity = e.type === "touchcancel" ? 0 : dragVelocity(ended.points, e.timeStamp);
      if (e.type !== "touchcancel" && spring.value + project(velocity) > length() / 2) {
        gone = true;
        spring.to(length() + 24, { velocity, response: 0.3, onRest: () => close.current?.() });
      } else {
        spring.to(0, { velocity, damping: 0.8, response: 0.35 });
      }
    };
    box.addEventListener("touchstart", onStart, { passive: true });
    box.addEventListener("touchmove", onMove, { passive: false });
    box.addEventListener("touchend", onEnd);
    box.addEventListener("touchcancel", onEnd);

    // The on-screen keyboard covers the page's lower part: stay above it.
    const view = window.visualViewport;
    const onView = () => {
      const covered = view.scale > 1.01 ? 0 : Math.max(0, window.innerHeight - view.height - view.offsetTop);
      layer.style.setProperty("--keyboard", `${Math.round(covered)}px`);
    };
    view?.addEventListener("resize", onView);
    view?.addEventListener("scroll", onView);

    return () => {
      spring.stop();
      box.removeEventListener("touchstart", onStart);
      box.removeEventListener("touchmove", onMove);
      box.removeEventListener("touchend", onEnd);
      box.removeEventListener("touchcancel", onEnd);
      view?.removeEventListener("resize", onView);
      view?.removeEventListener("scroll", onView);
      axis = axisNow();
      if (!gone) playExit(layer, axis && (axis === "x" ? "110% 0" : "0 110%"));
    };
  }, [axisNow, boxRef, dismissible]);

  const place = center ? "items-center p-4" : side === "right" ? "items-end sm:items-stretch sm:justify-end" : "items-end sm:items-center sm:p-3";
  const shape = center ? "sheet-box dialog-in" : side === "right" ? "sheet-box sheet-drawer" : "sheet-box sm:dialog-in";
  return (
    <div
      ref={layerRef}
      className={`sheet-layer fixed inset-0 ${layerClass} flex justify-center ${place}`}
      // Only these two: a click in a menu drawn on <body> also bubbles here in React.
      onMouseDown={(e) => { if (dismissible && (e.target === layerRef.current || e.target === dimRef.current)) onClose(); }}
    >
      <div ref={dimRef} aria-hidden="true" className={`absolute inset-0 backdrop-in ${DIM}`} />
      <Tag
        ref={boxRef}
        aria-modal="true"
        role="dialog"
        tabIndex={-1}
        {...rest}
        className={`relative w-full ${size} ${shape} flex flex-col focus:outline-none ${theme.card} ${className}`}
      >
        {!center && dismissible && (
          <div data-sheet-handle aria-hidden="true" className="sheet-handle sm:hidden"><span className="bg-zinc-500/50" /></div>
        )}
        {children}
      </Tag>
    </div>
  );
}

// The round × of a sheet.
export function SheetClose({ theme, onClose, label = "Close" }) {
  return (
    <button type="button" onClick={onClose} title={label === "Close" ? undefined : label} aria-label={label} className={`tap relative shrink-0 h-7 w-7 inline-flex items-center justify-center rounded-full bg-zinc-500/15 hover:bg-zinc-500/25 ${theme.subtext} ${theme.textHover}`}>
      <X size={14} strokeWidth={2.25} />
    </button>
  );
}

// Title row: also a handle to drag the sheet by. `aside` sits before the ×.
export function SheetHeader({ theme, id, title, text, aside, onClose, closeLabel, className = "" }) {
  return (
    <div data-sheet-handle className={`shrink-0 flex items-start gap-3 pl-3 pr-1.5 pt-1.5 pb-2.5 ${className}`}>
      <div className="min-w-0 flex-1 min-h-7 flex flex-col justify-center">
        <h2 id={id} className={`text-[15px] leading-snug font-semibold tracking-[-0.01em] ${theme.text}`}>{title}</h2>
        {text && <p title={typeof text === "string" ? text : undefined} className={`text-[12px] mt-0.5 truncate ${theme.subtext}`}>{text}</p>}
      </div>
      {aside}
      {onClose && <SheetClose theme={theme} onClose={onClose} label={closeLabel} />}
    </div>
  );
}
