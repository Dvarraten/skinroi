// Picks any number of markets from one quiet dropdown (Snipes' Buy on / Sell
// on). The closed field only sums up the choice: "All markets", the logos of
// a few, or how many. The menu is drawn on the body, since the filter panel
// clips what sticks out of it.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { useBackCloses } from "../hooks/useBackCloses";

const MENU_W = 196;
const ROW_H = 32;
const MAX_LOGOS = 3;

const Logo = ({ o }) => <img src={o.icon} alt="" className="w-4 h-4 rounded-sm object-contain shrink-0" />;

function Summary({ picked, total }) {
  if (picked.length === 0) return <span className="text-warn">None</span>;
  if (picked.length === total) return <span className="truncate">All markets</span>;
  if (picked.length > MAX_LOGOS) return <span className="truncate">{picked.length} markets</span>;
  return (
    <>
      {picked.map((o) => <Logo key={o.value} o={o} />)}
      {picked.length === 1 && <span className="truncate">{picked[0].label}</span>}
    </>
  );
}

// options: [{ value, label, icon, title? }], value: the picked values.
export default function MarketMenu({ theme, value, onChange, options, label }) {
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const open = !!pos;
  useBackCloses(open, () => setPos(null));
  const picked = options.filter((o) => value.includes(o.value));
  const all = picked.length === options.length;

  const place = useCallback(() => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const height = (options.length + 1) * ROW_H + 19;
    const below = window.innerHeight - r.bottom;
    const up = below < height + 12 && r.top > below;
    setPos({
      left: Math.max(8, Math.min(r.left, window.innerWidth - MENU_W - 8)),
      maxHeight: (up ? r.top : below) - 12,
      ...(up ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }),
    });
  }, [options.length]);

  const close = (refocus) => {
    setPos(null);
    if (refocus) btnRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!btnRef.current?.contains(e.target) && !menuRef.current?.contains(e.target)) setPos(null);
    };
    const onScroll = (e) => { if (!menuRef.current?.contains(e.target)) place(); };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
    };
  }, [open, place]);

  useLayoutEffect(() => {
    if (open) menuRef.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [open]);

  const onMenuKey = (e) => {
    if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); close(true); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const rows = [...menuRef.current.querySelectorAll("button")];
    const i = rows.indexOf(document.activeElement) + (e.key === "ArrowDown" ? 1 : -1);
    rows[(i + rows.length) % rows.length].focus();
  };

  // Kept in the list's own order, whatever order they were ticked in.
  const toggle = (v) => onChange(
    options.map((o) => o.value).filter((x) => (x === v ? !value.includes(x) : value.includes(x))),
  );

  const row = (on) => `w-full h-8 px-2 flex items-center gap-2 rounded-md text-[13px] text-left ${on ? theme.text : theme.subtext} ${theme.itemHoverBg}`;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${all ? "all markets" : picked.map((o) => o.label).join(", ") || "none"}`}
        title={all || !picked.length ? undefined : picked.map((o) => o.label).join(", ")}
        onClick={() => (open ? close() : place())}
        className={`field w-full h-8 pl-2.5 pr-2 flex items-center justify-between gap-2 rounded-lg border text-xs ${theme.input} ${theme.cardHover} ${theme.text}`}
      >
        <span className="flex items-center gap-1.5 min-w-0"><Summary picked={picked} total={options.length} /></span>
        <ChevronDown size={14} className={`shrink-0 transition-transform ${theme.subtext} ${open ? "rotate-180" : ""}`} />
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKey}
          style={{ position: "fixed", width: MENU_W, zIndex: 100, ...pos }}
          className={`pop-in p-1 rounded-lg border shadow-xl overflow-y-auto ${theme.panel} ${theme.panelBorder}`}
        >
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={all}
            onClick={() => onChange(all ? [] : options.map((o) => o.value))}
            className={`${row(all)} mb-2 font-medium`}
          >
            <span className="flex-1">All markets</span>
            {all && <Check size={14} className="shrink-0" />}
          </button>
          {options.map((o) => {
            const on = value.includes(o.value);
            return (
              <button
                key={o.value}
                type="button"
                role="menuitemcheckbox"
                aria-checked={on}
                title={o.title}
                onClick={() => toggle(o.value)}
                className={row(on)}
              >
                <Logo o={o} />
                <span className="flex-1 truncate">{o.label}</span>
                {on && <Check size={14} className="shrink-0" />}
              </button>
            );
          })}
        </div>,
        document.body,
      )}
    </>
  );
}
