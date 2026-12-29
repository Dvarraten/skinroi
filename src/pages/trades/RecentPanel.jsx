// Beside the Trades cards: "Recent activity", what was added to or sold from
// the portfolio on this page or by CSFloat auto-sync lately, newest first,
// both kinds in one list. Sold cards fly their image into the top row, added
// ones to Portfolio in the navigation (hooks/useFlyTo.js). The log itself lives in utils/recentActivity.js.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowLeftRight, Zap } from 'lucide-react';
import { fmtUsd, splitName, timeAgo } from './cardParts';
import { PLATFORM_CONFIG } from '../../components/PlatformBadge';
import { ADDED_COLOR } from '../../themes/themes';
import { loadRecent, logRecent, mergeRecent, onRecentChange } from '../../utils/recentActivity';
import PatternChip from '../../components/PatternChip';
import PhaseChip from '../../components/PhaseChip';
import { panelFrame, panelInset } from '../../components/Panel';

const SHOW = 12;

// A new row starts `landing` (its picture hidden) until land(key) is called.
export function useRecentLog() {
  const [rows, setRows] = useState(loadRecent);
  const [landing, setLanding] = useState(() => new Set());

  // Rows logged elsewhere (CSFloat auto-sync in App) show up straight away.
  useEffect(() => onRecentChange(() => setRows(loadRecent())), []);

  const push = useCallback((row, { arriving = false } = {}) => {
    if (arriving) setLanding((s) => new Set(s).add(row.key));
    setRows(logRecent(row));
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

// Short wear labels, the same chip Portfolio cards show on their picture.
const WEAR_SHORT = {
  'Factory New': 'FN', 'Minimal Wear': 'MW', 'Field-Tested': 'FT', 'Well-Worn': 'WW', 'Battle-Scarred': 'BS',
};

// Picture of the item with its wear as a chip in the top-left corner, like
// on Portfolio. No badge for added or sold: the row's right edge says that.
function Thumb({ row, wear, hidden, landed }) {
  const short = wear ? WEAR_SHORT[wear] : null;
  return (
    <span
      data-fly-target={row.key}
      className={`relative shrink-0 w-[84px] h-[60px] pt-2 inline-flex items-center justify-center rounded-md bg-zinc-500/10 ${landed ? 'land-in' : ''}`}
      style={hidden ? { visibility: 'hidden' } : undefined}
    >
      {row.iconUrl ? (
        <img src={row.iconUrl} alt="" className="max-w-[76px] max-h-[48px] object-contain" />
      ) : null}
      {short && (
        <span title={wear} className="absolute top-1 left-1 text-[9px] font-semibold tracking-wide leading-none px-1 py-[3px] rounded bg-black/70 text-slate-200">
          {short}
        </span>
      )}
      <PhaseChip small name={row.name} paintIndex={row.paintIndex} className="absolute bottom-1 right-1" />
      <PatternChip small name={row.name} seed={row.paintSeed} className="absolute bottom-1 right-1" />
    </span>
  );
}

// Small market logo (or its first letter); the name is in the tooltip and
// for screen readers.
function Market({ platform }) {
  if (!platform) return null;
  const cfg = PLATFORM_CONFIG[String(platform).toLowerCase()] || { label: String(platform) };
  return (
    <span className="shrink-0 inline-flex items-center" title={cfg.label}>
      {cfg.icon ? (
        <img src={cfg.icon} alt="" className="h-3.5 w-3.5 rounded-[3px] object-contain" />
      ) : (
        <span className="h-3.5 w-3.5 rounded-[3px] bg-zinc-500/20 inline-flex items-center justify-center text-[10px] font-semibold">
          {cfg.label[0]}
        </span>
      )}
      <span className="sr-only">{cfg.label}</span>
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

// Right edge of a sold row: profit after the sell fee beside the sale price,
// ROI under it. The name keeps the whole first line. The profit is the row's only colour.
function profitParts(p, theme, swap) {
  if (!p) return [null, null];
  if (p.unknown) {
    return [
      <span className={`text-[11px] ${theme.subtext}`} title="No buy price on this item, so profit can't be worked out">No cost</span>,
      null,
    ];
  }
  const even = Math.abs(p.profit) < 0.005;
  const tone = even ? theme.subtext : p.profit > 0 ? 'text-profit' : 'text-loss';
  return [
    <span className={`text-[12px] font-medium font-mono tabular-nums ${tone}`} title={swap ? 'Profit on the swap' : "Profit after the marketplace's sell fee"}>
      {even ? '' : p.profit > 0 ? '+' : '−'}{fmtUsd(p.profit)}
    </span>,
    even ? null : <span className={`text-[11px] font-mono tabular-nums ${theme.subtext}`}>{fmtPct(p.pct)}</span>,
  ];
}

export default function RecentPanel({ theme, rows: allRows, landing, justLanded, items = [], className = '' }) {
  const now = Date.now();
  // The log plus what the portfolio shows was added or sold through Trades
  // or auto-sync, so items handled in another browser (or before the log
  // existed) show up too.
  const rows = useMemo(() => mergeRecent(allRows, items).slice(0, SHOW), [allRows, items]);
  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  return (
    // Same frame as the cards and the Analytics panels: title row on the grey
    // frame, the list in the darker inset.
    <section data-guide="recent" aria-labelledby="recent-activity" className={`min-w-0 ${panelFrame(theme)} ${className}`}>
      <div className="flex items-center justify-between min-h-[30px] pl-2 pr-1.5 pb-1">
        <h2 id="recent-activity" className={`text-[13px] font-semibold ${theme.text}`}>Recent activity</h2>
        {rows.length > 0 && <span className={`text-[11px] ${theme.subtext}`}>last {rows.length}</span>}
      </div>
      <div className={`px-3 ${panelInset(theme)}`}>
      {rows.length === 0 ? (
        <p className={`py-5 text-[12px] leading-relaxed ${theme.subtext}`}>
          Trades you add or mark sold show up here.
        </p>
      ) : (
        <ul>
          {rows.map((r) => {
            const p = rowProfit(r, itemsById);
            const sold = r.kind === 'sold';
            const { base, wear } = splitName(r.name);
            const hasFloat = typeof r.floatValue === 'number';
            const [profit, roi] = sold && !(r.swap && !p?.profit) ? profitParts(p, theme, r.swap) : [null, null];
            // Every line stays on one line; a long name is cut with … and
            // the full name is in its tooltip.
            return (
              <li
                key={r.key}
                className={`flex items-center gap-3 py-2.5 border-b last:border-b-0 ${theme.cardBorder} ${landing.has(r.key) ? 'row-open' : ''}`}
              >
                <Thumb row={r} wear={wear} hidden={landing.has(r.key)} landed={justLanded === r.key} />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className={`truncate text-[12px] font-medium leading-snug ${theme.text}`} title={r.name}>
                    {r.count > 1 && <span className={theme.subtext}>{r.count}× </span>}
                    {base}
                  </p>
                  {/* The profit goes to a line of its own when a high price leaves no room. */}
                  <div className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 whitespace-nowrap text-[11px] leading-tight ${theme.subtext}`}>
                    {/* A swap's words are long: its amount goes on the line below. */}
                    {r.swap && (
                      <span className={`inline-flex items-center gap-1 ${theme.textSecondary}`}>
                        <ArrowLeftRight size={13} strokeWidth={2.5} aria-hidden="true" style={sold ? undefined : { color: ADDED_COLOR }} />
                        {sold ? 'Swapped out' : 'Swapped in'}
                      </span>
                    )}
                    {sold && !r.swap && <span className={theme.textSecondary}>Sold</span>}
                    {!r.swap && r.price != null && <span className={`font-mono tabular-nums ${theme.textSecondary}`}>{fmtUsd(r.price)}</span>}
                    {!r.swap && <Market platform={r.platform} />}
                    {r.auto && (
                      <span
                        className="inline-flex"
                        title={sold ? 'Marked sold by SkinROI from your CSFloat trade history' : 'Added by SkinROI from your CSFloat trade history'}
                      >
                        <Zap size={11} aria-hidden="true" />
                        <span className="sr-only">Automatic</span>
                      </span>
                    )}
                    {profit && !r.swap && <span className="ml-auto">{profit}</span>}
                    {/* An added item has no profit yet: "Added" takes its place. */}
                    {!sold && !r.swap && (
                      <span className={`ml-auto inline-flex items-center gap-1 ${theme.textSecondary}`}>
                        <ArrowDownLeft size={13} strokeWidth={2.5} aria-hidden="true" style={{ color: ADDED_COLOR }} />
                        Added
                      </span>
                    )}
                  </div>
                  <div className={`flex items-baseline gap-2 whitespace-nowrap text-[11px] leading-tight ${theme.subtext}`}>
                    <span className="min-w-0 truncate">{hasFloat && <><span className="font-mono tabular-nums">{r.floatValue.toFixed(4)}</span> · </>}
                    <span title={new Date(r.at).toLocaleString()}>{timeAgo(r.at, now)}</span></span>
                    {r.swap
                      ? <span className="ml-auto">{profit || <span className={`font-mono tabular-nums ${theme.textSecondary}`}>{fmtUsd(r.price)}</span>}</span>
                      : roi && <span className="ml-auto">{roi}</span>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      </div>
    </section>
  );
}
