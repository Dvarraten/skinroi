// A dropdown drawn on <body>, so no panel, card or sheet can cut it off. It opens under its
// button, or above it when there is more room there, keeps inside the window and follows its
// button when something scrolls. A click outside, Escape and Back close it.
//
//   const menu = useAnchoredMenu({ align: "right" });
//   <button ref={menu.anchorRef} onClick={menu.toggle} />
//   {menu.open && createPortal(<div ref={menu.menuRef} style={menu.style} className="pop-in …" />, document.body)}
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useBackCloses } from "./useBackCloses";

const GAP = 6;
const EDGE = 8;
const HIDDEN = { position: "fixed", zIndex: 100, top: 0, left: 0, visibility: "hidden" };

export function useAnchoredMenu({ align = "left", width, minWidth = 0, maxHeight = 320 } = {}) {
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState(HIDDEN);
  const anchorRef = useRef(null);
  const menuRef = useRef(null);
  const close = useCallback((refocus) => {
    setOpen(false);
    if (refocus === true) anchorRef.current?.focus({ preventScroll: true });
  }, []);
  useBackCloses(open, close);

  const place = useCallback(() => {
    const menu = menuRef.current;
    const r = anchorRef.current?.getBoundingClientRect();
    if (!r || !menu) return;
    // What the keyboard and a phone's toolbars leave visible.
    const view = window.visualViewport;
    const top = view?.offsetTop ?? 0;
    const bottom = top + (view?.height ?? window.innerHeight);
    const wide = width ?? Math.max(r.width, minWidth);
    const needs = Math.min(maxHeight, menu.scrollHeight + 2);
    const below = bottom - r.bottom - GAP - EDGE;
    const above = r.top - top - GAP - EDGE;
    const up = below < needs && above > below;
    const w = Math.max(wide, menu.offsetWidth);
    const left = align === "right" ? r.right - w : r.left;
    setStyle({
      position: "fixed",
      zIndex: 100,
      ...(width ? { width } : { minWidth: wide }),
      maxWidth: window.innerWidth - 2 * EDGE,
      maxHeight: Math.max(96, Math.min(maxHeight, up ? above : below)),
      left: Math.max(EDGE, Math.min(left, window.innerWidth - w - EDGE)),
      ...(up ? { bottom: window.innerHeight - r.top + GAP } : { top: r.bottom + GAP }),
      transformOrigin: `${up ? "bottom" : "top"} ${align}`,
    });
  }, [align, width, minWidth, maxHeight]);

  useLayoutEffect(() => {
    if (open) place(); else setStyle(HIDDEN);
  }, [open, place]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!anchorRef.current?.contains(e.target) && !menuRef.current?.contains(e.target)) close();
    };
    // Before the dialog the menu may be in, so Escape closes only the menu.
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      close(true);
    };
    const onScroll = (e) => { if (!menuRef.current?.contains(e.target)) place(); };
    const view = window.visualViewport;
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    view?.addEventListener("resize", place);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
      view?.removeEventListener("resize", place);
    };
  }, [open, close, place]);

  return { open, close, toggle: () => setOpen((o) => !o), anchorRef, menuRef, style };
}

// Arrow keys step through the menu's rows; Tab closes it.
export function menuKeys(e, close) {
  if (e.key === "Tab") { e.preventDefault(); close(true); return; }
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  const rows = [...e.currentTarget.querySelectorAll("button")];
  const i = rows.indexOf(document.activeElement) + (e.key === "ArrowDown" ? 1 : -1);
  rows[(i + rows.length) % rows.length]?.focus();
}
