// A small card that opens over its trigger on hover, keyboard focus or tap
// (or only on click, trigger="click")
// (sticker previews, sell prices on Portfolio cards). Rendered in a portal so
// card overflow never clips it; it opens above the trigger when there is room,
// else below, and stays inside the window. Moving the pointer from the
// trigger into the card keeps it open, so links inside it can be clicked.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useBackCloses } from "../hooks/useBackCloses";

const OPEN_DELAY_MS = 90;
const CLOSE_DELAY_MS = 140;
const GAP = 8;
const EDGE = 8;

export default function HoverCard({
  theme,
  content,
  children,
  label,
  className = "",
  cardClassName = "",
  as: Tag = "button",
  // "hover" opens on hover / focus / tap; "click" only on a click or tap
  // (and Enter / Space), and stays open until a click outside or Escape.
  trigger = "hover",
}) {
  const onHover = trigger === "hover";
  const triggerRef = useRef(null);
  const cardRef = useRef(null);
  const timer = useRef(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  useBackCloses(open && !onHover, () => setOpen(false));

  const clear = () => { clearTimeout(timer.current); timer.current = null; };
  const show = useCallback((delay = OPEN_DELAY_MS) => {
    clear();
    timer.current = setTimeout(() => setOpen(true), delay);
  }, []);
  const hide = useCallback((delay = CLOSE_DELAY_MS) => {
    clear();
    timer.current = setTimeout(() => setOpen(false), delay);
  }, []);
  useEffect(() => clear, []);

  // Place the card once it has a size: centred over the trigger, flipped
  // below when there's no room above, clamped to the window's sides.
  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const t = triggerRef.current?.getBoundingClientRect();
    const c = cardRef.current?.getBoundingClientRect();
    if (!t || !c) return;
    const above = t.top - GAP - c.height >= EDGE;
    const top = above ? t.top - GAP - c.height : t.bottom + GAP;
    const left = Math.min(
      Math.max(EDGE, t.left + t.width / 2 - c.width / 2),
      window.innerWidth - c.width - EDGE,
    );
    setPos({ top, left, above });
  }, [open]);

  // Scrolling moves the trigger away from a fixed card, so close instead;
  // Escape and a tap elsewhere close it too.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    const onDown = (e) => {
      if (triggerRef.current?.contains(e.target) || cardRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onScroll = () => setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  const triggerProps = {
    ref: triggerRef,
    className,
    "aria-label": label,
    "aria-expanded": open,
    ...(onHover ? {
      onPointerEnter: (e) => { if (e.pointerType !== "touch") show(); },
      onPointerLeave: (e) => { if (e.pointerType !== "touch") hide(); },
      onFocus: () => show(0),
      onBlur: (e) => { if (!cardRef.current?.contains(e.relatedTarget)) hide(0); },
    } : {}),
    // Touch has no hover: a tap opens and closes it.
    onClick: (e) => { e.stopPropagation(); clear(); setOpen((v) => !v); },
  };
  if (Tag === "button") triggerProps.type = "button";
  else triggerProps.tabIndex = 0;

  return (
    <>
      <Tag {...triggerProps}>{children}</Tag>
      {open && createPortal(
        <div
          ref={cardRef}
          role={onHover ? "tooltip" : "dialog"}
          onPointerEnter={onHover ? () => clear() : undefined}
          onPointerLeave={onHover ? (e) => { if (e.pointerType !== "touch") hide(); } : undefined}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "fixed",
            top: pos?.top ?? -9999,
            left: pos?.left ?? -9999,
            zIndex: 120,
            visibility: pos ? "visible" : "hidden",
            transformOrigin: pos?.above ? "bottom center" : "top center",
          }}
          className={`${pos ? "pop-in" : ""} rounded-xl border shadow-2xl ${theme.card} ${theme.cardBorder} ${cardClassName}`}
        >
          {content}
        </div>,
        document.body,
      )}
    </>
  );
}
