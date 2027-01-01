// Picks any number of markets from one quiet dropdown (Snipes' Buy on / Sell
// on). The closed field only sums up the choice: "All markets", the logos of
// a few, or how many. The menu is drawn on the body, since the filter panel
// clips what sticks out of it.
import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { menuKeys, useAnchoredMenu } from "../hooks/useAnchoredMenu";
import { menuClass } from "./ui";

const MENU_W = 196;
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
  const { open, close, toggle: toggleMenu, anchorRef, menuRef, style } = useAnchoredMenu({ width: MENU_W, maxHeight: 480 });
  const picked = options.filter((o) => value.includes(o.value));
  const all = picked.length === options.length;
  useEffect(() => {
    if (open) menuRef.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [open, menuRef]);

  // Kept in the list's own order, whatever order they were ticked in.
  const toggle = (v) => onChange(
    options.map((o) => o.value).filter((x) => (x === v ? !value.includes(x) : value.includes(x))),
  );

  const row = (on) => `w-full h-8 coarse:h-11 px-2 flex items-center gap-2 rounded-inner text-[13px] text-left ${on ? theme.text : theme.subtext} ${theme.itemHoverBg}`;

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${all ? "all markets" : picked.map((o) => o.label).join(", ") || "none"}`}
        title={all || !picked.length ? undefined : picked.map((o) => o.label).join(", ")}
        onClick={toggleMenu}
        className={`field tap-y relative w-full h-8 pl-2.5 pr-2 flex items-center justify-between gap-2 rounded-lg border text-xs ${theme.input} ${theme.cardHover} ${theme.text}`}
      >
        <span className="flex items-center gap-1.5 min-w-0"><Summary picked={picked} total={options.length} /></span>
        <ChevronDown size={14} className={`shrink-0 transition-transform ${theme.subtext} ${open ? "rotate-180" : ""}`} />
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          onKeyDown={(e) => menuKeys(e, close)}
          style={style}
          className={`pop-in ${menuClass(theme)}`}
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
