// Market choice as small logo buttons (h-6, the selected one filled with
// theme.navActive): the markets the owner trades on most, plus a ⋯ menu for
// the rest. Names are on hover and in the menu, so the row fits Trades cards,
// which are as narrow as Portfolio's, with room for a link beside it.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';

const MAIN = ['csfloat', 'youpin', 'buff163'];
const MENU_W = 176;
const MENU_MAX_H = 296;

// Some logos (Youpin's) are white on transparent, so Light puts them on a dark
// tile: without a name beside it the logo has to be readable on its own.
function Logo({ p, theme, size = 'h-3.5 w-3.5' }) {
  if (p.icon) return <img src={p.icon} alt="" className={`${size} rounded-[3px] object-contain shrink-0 ${theme.name === 'Light' ? 'bg-zinc-700' : ''}`} />;
  return <span className={`${size} rounded-[3px] bg-zinc-500/25 inline-flex items-center justify-center text-[10px] font-semibold shrink-0`}>{p.label[0]}</span>;
}

export default function MarketPills({ theme, value, onChange, platforms, label = 'Market' }) {
  // The open menu's place on screen, or null. It is drawn on the body: the
  // list is longer than a card, and the cards under it would cover it.
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const main = MAIN.map((v) => platforms.find((p) => p.value === v)).filter(Boolean);
  const rest = platforms.filter((p) => !MAIN.includes(p.value));
  const other = rest.find((p) => p.value === value);
  const open = !!pos;

  const toggle = () => {
    if (open) { setPos(null); return; }
    const r = btnRef.current.getBoundingClientRect();
    const height = Math.min(MENU_MAX_H, rest.length * 28 + 10);
    const up = window.innerHeight - r.bottom < height + 8 && r.top > window.innerHeight - r.bottom;
    setPos({
      left: Math.max(8, Math.min(r.right - MENU_W, window.innerWidth - MENU_W - 8)),
      maxHeight: Math.min(MENU_MAX_H, (up ? r.top : window.innerHeight - r.bottom) - 12),
      ...(up ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }),
    });
  };

  useEffect(() => {
    if (!open) return undefined;
    const close = () => setPos(null);
    const inside = (e) => btnRef.current?.contains(e.target) || menuRef.current?.contains(e.target);
    const onDown = (e) => { if (!inside(e)) close(); };
    const onScroll = (e) => { if (!menuRef.current?.contains(e.target)) close(); };
    const onKey = (e) => { if (e.key === 'Escape') { close(); btnRef.current?.focus(); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  const pill = (on) => `h-6 w-6 shrink-0 inline-flex items-center justify-center rounded-md transition-colors ${
    on ? theme.navActive : `${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`
  }`;

  return (
    <div role="group" aria-label={label} className="flex items-center gap-0.5 min-w-0">
      {main.map((p) => (
        <button
          key={p.value}
          type="button"
          aria-pressed={value === p.value}
          aria-label={p.label}
          title={p.fee ? `${p.label} · fee ${p.fee}` : p.label}
          onClick={() => onChange(p.value)}
          className={pill(value === p.value)}
        >
          <Logo p={p} theme={theme} />
        </button>
      ))}
      {rest.length > 0 && (
        <button
          ref={btnRef}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          title={other ? other.label : 'Other markets'}
          aria-label={other ? `${other.label}, other markets` : 'Other markets'}
          onClick={toggle}
          className={pill(!!other)}
        >
          {other ? <Logo p={other} theme={theme} /> : <MoreHorizontal size={13} />}
        </button>
      )}
      {open && createPortal(
        <ul
          ref={menuRef}
          role="listbox"
          aria-label="Other markets"
          style={{ position: 'fixed', width: MENU_W, zIndex: 100, ...pos }}
          className={`pop-in p-1 rounded-lg border shadow-lg overflow-y-auto ${theme.panel} ${theme.cardBorder}`}
        >
          {rest.map((p) => (
            <li key={p.value}>
              <button
                type="button"
                role="option"
                aria-selected={value === p.value}
                onClick={() => { onChange(p.value); setPos(null); }}
                className={`w-full h-7 px-2 flex items-center gap-2 rounded-md text-[12px] ${value === p.value ? theme.navActive : `${theme.textSecondary} ${theme.itemHoverBg}`}`}
              >
                <Logo p={p} theme={theme} />
                <span className="flex-1 text-left">{p.label}</span>
                {p.fee && <span className={`text-[10px] ${theme.subtext}`}>{p.fee}</span>}
              </button>
            </li>
          ))}
        </ul>,
        document.body
      )}
    </div>
  );
}
