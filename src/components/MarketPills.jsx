// Market choice as small buttons in the style of Analytics' period picker
// (h-6, 11px, the selected one filled with theme.navActive): the markets the
// owner trades on most, plus a ⋯ menu for the rest. Only the picked one shows its
// name, so the row fits Trades cards, which are as narrow as Portfolio's.
import React, { useEffect, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

const MAIN = ['csfloat', 'youpin', 'buff163'];

// Some logos (Youpin's) are white on transparent, so Light puts them on a dark
// tile: without a name beside it the logo has to be readable on its own.
function Logo({ p, theme }) {
  if (p.icon) return <img src={p.icon} alt="" className={`h-3 w-3 rounded-[3px] object-contain shrink-0 ${theme.name === 'Light' ? 'bg-zinc-700' : ''}`} />;
  return <span className="h-3 w-3 rounded-[3px] bg-zinc-500/25 inline-flex items-center justify-center text-[10px] font-semibold shrink-0">{p.label[0]}</span>;
}

export default function MarketPills({ theme, value, onChange, platforms, label = 'Market' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const main = MAIN.map((v) => platforms.find((p) => p.value === v)).filter(Boolean);
  const rest = platforms.filter((p) => !MAIN.includes(p.value));
  const other = rest.find((p) => p.value === value);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // The ⋯ button shows only the logo of a market picked from its menu, so
  // the row never outgrows a narrow card.
  const pill = (on) => `h-6 min-w-[24px] px-1.5 inline-flex items-center justify-center gap-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
    on ? theme.navActive : `${theme.subtext} ${theme.textHover}`
  }`;

  return (
    <div ref={ref} role="group" aria-label={label} className="relative flex items-center gap-0.5 min-w-0">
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
          {value === p.value && p.label}
        </button>
      ))}
      {rest.length > 0 && (
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          title={other ? other.label : 'Other markets'}
          aria-label={other ? `${other.label}, other markets` : 'Other markets'}
          onClick={() => setOpen((o) => !o)}
          className={pill(!!other)}
        >
          {other ? <Logo p={other} theme={theme} /> : <MoreHorizontal size={13} />}
        </button>
      )}
      {open && (
        <ul
          role="listbox"
          aria-label="Other markets"
          className={`pop-in absolute right-0 top-full mt-1 z-30 min-w-[168px] p-1 rounded-lg border shadow-lg ${theme.panel} ${theme.cardBorder}`}
        >
          {rest.map((p) => (
            <li key={p.value}>
              <button
                type="button"
                role="option"
                aria-selected={value === p.value}
                onClick={() => { onChange(p.value); setOpen(false); }}
                className={`w-full h-7 px-2 flex items-center gap-2 rounded-md text-[12px] ${value === p.value ? theme.navActive : `${theme.textSecondary} ${theme.itemHoverBg}`}`}
              >
                <Logo p={p} theme={theme} />
                <span className="flex-1 text-left">{p.label}</span>
                {p.fee && <span className={`text-[10px] ${theme.subtext}`}>{p.fee}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
