// Beside the Trades cards: "Recently added" on the Incoming tab and
// "Recently sold" on the Outgoing tab, what was added to or sold from the
// portfolio on this page lately (8 of each). Cards fly their image into the top row
// (hooks/useFlyTo.js). The list is a per-browser convenience (localStorage,
// sessionStorage in the demo), not portfolio data.
import React, { useCallback, useMemo, useState } from 'react';
import { ArrowDownLeft } from 'lucide-react';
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
// Sold rows also carry itemId and a snapshot of profit / profitPercent (null
// when the item's cost is unknown).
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

// Profit of a sold row. The portfolio item wins when it is still sold, so a
// later edit to its cost or sale price shows here too; otherwise the snapshot
// taken when it was sold. { unknown: true } when the cost was never entered.
export function rowProfit(row, itemsById) {
  if (row.kind !== 'sold') return null;
  const item = row.itemId != null ? itemsById.get(row.itemId) : null;
  const src = item?.sold ? item : row;
  const cost = Number(src.purchasePrice ?? src.cost);
  if (!(cost > 0)) return row.itemId != null || 'cost' in row ? { unknown: true } : null;
  const profit = Number(src.profit);
  if (!Number.isFinite(profit)) return null;
  return { profit, pct: (profit / cost) * 100 };
}

const fmtPct = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v) < 10 ? Math.abs(v).toFixed(1) : Math.round(Math.abs(v))}%`;

// Right-hand figures on a sold row: net profit after the sell fee, with ROI
// under it. Colour is data (profit / loss); an unknown cost stays grey.
function ProfitCell({ theme, p }) {
  if (!p) return null;
  if (p.unknown) {
    return (
      <span className={`shrink-0 text-[11px] ${theme.subtext}`} title="No buy price on this item, so profit can't be worked out">
        No cost
      </span>
    );
  }
  const even = Math.abs(p.profit) < 0.005;
  const tone = even ? theme.subtext : p.profit > 0 ? 'text-profit' : 'text-loss';
  return (
    <span
      className="shrink-0 flex flex-col items-end leading-tight font-mono tabular-nums"
      title="Profit after the marketplace's sell fee"
    >
      <span className={`text-[12px] font-medium ${tone}`}>
        {even ? '' : p.profit > 0 ? '+' : '−'}{fmtUsd(p.profit)}
      </span>
      {!even && <span className={`text-[10px] ${theme.subtext}`}>{fmtPct(p.pct)}</span>}
    </span>
  );
}

// kind: 'added' (Incoming tab) or 'sold' (Outgoing tab).
export default function RecentPanel({ theme, kind = 'added', rows: allRows, landing, justLanded, items = [] }) {
  const now = Date.now();
  const rows = allRows.filter((r) => r.kind === kind);
  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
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
            const Icon = ArrowDownLeft;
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
                  {r.kind === 'sold' ? (
                    // The heading already says Sold: sale price and when, on one line.
                    <p className={`text-[11px] truncate ${theme.subtext}`}>
                      {r.price != null && <span className="font-mono tabular-nums">{fmtUsd(r.price)} · </span>}
                      {timeAgo(r.at, now)}
                    </p>
                  ) : (
                    <p className={`flex items-center gap-1 text-[11px] ${theme.subtext}`}>
                      <Icon size={11} />
                      Added
                      {r.price != null && <span className="font-mono tabular-nums"> · {fmtUsd(r.price)}</span>}
                      <span className="ml-auto">{timeAgo(r.at, now)}</span>
                    </p>
                  )}
                </div>
                <ProfitCell theme={theme} p={rowProfit(r, itemsById)} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
