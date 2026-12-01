// Beside the Trades cards: "Recently added" on the Incoming tab and
// "Recently sold" on the Outgoing tab, what was added to or sold from the
// portfolio on this page lately (8 of each). Cards fly their image into the top row
// (hooks/useFlyTo.js). The list is a per-browser convenience (localStorage,
// sessionStorage in the demo), not portfolio data.
import React, { useCallback, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { fmtUsd, timeAgo } from './cardParts';

const MAX = 8; // per kind
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

function store() {
  try {
    return sessionStorage.getItem('skinroi-demo') === '1' ? sessionStorage : localStorage;
  } catch { return null; }
}
const KEY = 'skinroi-trades-recent';

// Newest first, at most MAX of each kind.
function keepPerKind(rows) {
  const n = { added: 0, sold: 0 };
  return rows.filter((r) => (n[r.kind] = (n[r.kind] || 0) + 1) <= MAX);
}

function load() {
  try {
    const rows = JSON.parse(store()?.getItem(KEY) || '[]');
    const cutoff = Date.now() - KEEP_MS;
    return Array.isArray(rows) ? keepPerKind(rows.filter((r) => r && r.at > cutoff)) : [];
  } catch { return []; }
}

// rows: [{ key, kind: 'added' | 'sold', name, iconUrl, price, count, at }]
// A new row starts `landing` (its picture hidden) until land(key) is called.
export function useRecentLog() {
  const [rows, setRows] = useState(load);
  const [landing, setLanding] = useState(() => new Set());

  const push = useCallback((row, { arriving = false } = {}) => {
    setRows((prev) => {
      const next = keepPerKind([{ ...row, at: Date.now() }, ...prev.filter((r) => r.key !== row.key)]);
      try { store()?.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
    if (arriving) setLanding((s) => new Set(s).add(row.key));
  }, []);

  const land = useCallback((key) => {
    setLanding((s) => {
      if (!s.has(key)) return s;
      const next = new Set(s);
      next.delete(key);
      return next;
    });
  }, []);

  return { rows, landing, push, land };
}

function Thumb({ row, hidden, landed }) {
  return (
    <span
      data-fly-target={row.key}
      className={`w-12 h-9 shrink-0 inline-flex items-center justify-center rounded-md bg-zinc-500/10 ${landed ? 'land-in' : ''}`}
      style={hidden ? { visibility: 'hidden' } : undefined}
    >
      {row.iconUrl ? (
        <img src={row.iconUrl} alt="" className="max-w-full max-h-full object-contain" />
      ) : null}
    </span>
  );
}

// kind: 'added' (Incoming tab) or 'sold' (Outgoing tab).
export default function RecentPanel({ theme, kind = 'added', rows: allRows, landing, justLanded }) {
  const now = Date.now();
  const rows = allRows.filter((r) => r.kind === kind);
  const title = kind === 'sold' ? 'Recently sold' : 'Recently added';
  return (
    <section aria-label={title} className="min-w-0">
      <div className={`flex items-baseline justify-between h-[41px] pt-2.5 border-b ${theme.cardBorder}`}>
        <h2 key={title} className={`fade-in text-[13px] font-medium ${theme.text}`}>{title}</h2>
        {rows.length > 0 && <span className={`text-[11px] ${theme.subtext}`}>last {rows.length}</span>}
      </div>
      {rows.length === 0 ? (
        <p className={`py-6 text-[12px] leading-relaxed ${theme.subtext}`}>
          {kind === 'sold'
            ? 'Items you mark as sold here land in this list, so you can see where they went.'
            : 'Items you add to your portfolio here land in this list, so you can see where they went.'}
        </p>
      ) : (
        <ul className="pt-1">
          {rows.map((r) => {
            const Icon = r.kind === 'sold' ? ArrowUpRight : ArrowDownLeft;
            return (
              <li
                key={r.key}
                className={`flex items-center gap-3 py-2 border-b last:border-b-0 ${theme.cardBorder} ${landing.has(r.key) ? 'row-open' : ''}`}
              >
                <Thumb row={r} hidden={landing.has(r.key)} landed={justLanded === r.key} />
                <div className="min-w-0 flex-1">
                  <p className={`text-[12px] font-medium truncate ${theme.text}`} title={r.name}>
                    {r.count > 1 && <span className={theme.subtext}>{r.count}× </span>}
                    {r.name}
                  </p>
                  <p className={`flex items-center gap-1 text-[11px] ${theme.subtext}`}>
                    <Icon size={11} className={r.kind === 'sold' ? 'text-profit' : ''} />
                    {r.kind === 'sold' ? 'Sold' : 'Added'}
                    {r.price != null && <span className="font-mono"> · {fmtUsd(r.price)}</span>}
                    <span className="ml-auto">{timeAgo(r.at, now)}</span>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
