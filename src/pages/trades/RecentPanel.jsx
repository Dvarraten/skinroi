// Beside the Trades cards: "Recent activity", what was added to or sold from
// the portfolio on this page lately (8 of each kind kept, newest 12 shown). Cards fly their image into the top row
// (hooks/useFlyTo.js). The list is a per-browser convenience (localStorage,
// sessionStorage in the demo), not portfolio data.
import React, { useCallback, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { ADDED_COLOR, LOSS_COLOR, PROFIT_COLOR } from '../../themes/themes';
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

// Picture of the item with a small badge in its corner: blue arrow in for
// an added item, green or red arrow out for a sold one (grey when its profit
// is unknown or even). The badge is the row's only colour besides the profit.
function Thumb({ row, hidden, landed, tone, ring }) {
  const Icon = row.kind === 'sold' ? ArrowUpRight : ArrowDownLeft;
  return (
    <span className="relative shrink-0">
      <span
        data-fly-target={row.key}
        className={`w-12 h-9 inline-flex items-center justify-center rounded-md bg-zinc-500/10 ${landed ? 'land-in' : ''}`}
        style={hidden ? { visibility: 'hidden' } : undefined}
      >
        {row.iconUrl ? (
          <img src={row.iconUrl} alt="" className="max-w-full max-h-full object-contain" />
        ) : null}
      </span>
      <span
        aria-hidden="true"
        className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full inline-flex items-center justify-center text-white"
        style={{ backgroundColor: tone, boxShadow: `0 0 0 2px ${ring}` }}
      >
        <Icon size={10} strokeWidth={2.75} />
      </span>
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

const SHOW = 12;

// Colour of a row: blue for added, green / red for a sold item's profit or
// loss, grey when that isn't known.
function rowTone(row, p, theme) {
  if (row.kind !== 'sold') return ADDED_COLOR;
  if (!p || p.unknown || Math.abs(p.profit) < 0.005) return theme.chartAxis;
  return p.profit > 0 ? PROFIT_COLOR : LOSS_COLOR;
}

// Recent activity beside the Trades cards: what was added to or sold from
// the portfolio on this page lately, newest first, both kinds in one list.
export default function RecentPanel({ theme, rows: allRows, landing, justLanded, items = [], className = '' }) {
  const now = Date.now();
  const rows = allRows.slice(0, SHOW);
  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  return (
    <section aria-labelledby="recent-activity" className={`min-w-0 ${className}`}>
      <div className={`flex items-baseline justify-between h-[41px] pt-2.5 border-b ${theme.cardBorder}`}>
        <h2 id="recent-activity" className={`text-[13px] font-medium ${theme.text}`}>Recent activity</h2>
        {rows.length > 0 && <span className={`text-[11px] ${theme.subtext}`}>last {rows.length}</span>}
      </div>
      {rows.length === 0 ? (
        <p className={`py-6 text-[12px] leading-relaxed ${theme.subtext}`}>
          Items you add or mark as sold here show up in this list.
        </p>
      ) : (
        <ul className="pt-1">
          {rows.map((r) => {
            const p = rowProfit(r, itemsById);
            const tone = rowTone(r, p, theme);
            const sold = r.kind === 'sold';
            return (
              <li
                key={r.key}
                className={`flex items-center gap-3 py-2.5 border-b last:border-b-0 ${theme.cardBorder} ${landing.has(r.key) ? 'row-open' : ''}`}
              >
                <Thumb row={r} hidden={landing.has(r.key)} landed={justLanded === r.key} tone={tone} ring={theme.dotColor} />
                <div className="min-w-0 flex-1">
                  <p className={`text-[12px] font-medium truncate ${theme.text}`} title={r.name}>
                    {r.count > 1 && <span className={theme.subtext}>{r.count}× </span>}
                    {r.name}
                  </p>
                  <p className={`text-[11px] truncate ${theme.subtext}`}>
                    <span className="font-medium" style={{ color: tone }}>{sold ? 'Sold' : 'Added'}</span>
                    {r.price != null && <>{' · '}<span className="font-mono tabular-nums">{fmtUsd(r.price)}</span></>}
                    {' · '}{timeAgo(r.at, now)}
                  </p>
                </div>
                {sold && <ProfitCell theme={theme} p={p} />}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
