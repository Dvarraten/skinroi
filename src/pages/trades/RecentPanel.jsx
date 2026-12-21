// Beside the Trades cards: "Recent activity", what was added to or sold from
// the portfolio on this page or by CSFloat auto-sync lately, newest first,
// both kinds in one list. Sold cards fly their image into the top row, added
// ones to Portfolio in the navigation (hooks/useFlyTo.js). The log itself lives in utils/recentActivity.js.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Zap } from 'lucide-react';
import { fmtUsd, splitName, timeAgo } from './cardParts';
import { PLATFORM_CONFIG } from '../../components/PlatformBadge';
import { ADDED_COLOR, LOSS_COLOR, PROFIT_COLOR } from '../../themes/themes';
import { loadRecent, logRecent, mergeRecent, onRecentChange } from '../../utils/recentActivity';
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

// Picture of the item with a small badge in its corner: blue arrow in for
// an added item, green or red arrow out for a sold one (grey when its profit
// is unknown or even). The badge is the row's only colour besides the profit.
function Thumb({ row, hidden, landed, tone, ring }) {
  const Icon = row.kind === 'sold' ? ArrowUpRight : ArrowDownLeft;
  return (
    <span className="relative shrink-0 mt-0.5">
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

// Small market logo (or its first letter); the name is in the tooltip and
// for screen readers.
function Market({ platform }) {
  if (!platform) return null;
  const cfg = PLATFORM_CONFIG[String(platform).toLowerCase()] || { label: String(platform) };
  return (
    <span className="inline-flex items-center" title={cfg.label}>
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

// Colour of a row: blue for added, green / red for a sold item's profit or
// loss, grey when that isn't known.
function rowTone(row, p, theme) {
  if (row.kind !== 'sold') return ADDED_COLOR;
  if (!p || p.unknown || Math.abs(p.profit) < 0.005) return theme.chartAxis;
  return p.profit > 0 ? PROFIT_COLOR : LOSS_COLOR;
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
    <section aria-labelledby="recent-activity" className={`min-w-0 ${panelFrame(theme)} ${className}`}>
      <div className="flex items-center justify-between min-h-[30px] pl-2 pr-1.5 pb-1">
        <h2 id="recent-activity" className={`text-[13px] font-semibold ${theme.text}`}>Recent activity</h2>
        {rows.length > 0 && <span className={`text-[11px] ${theme.subtext}`}>last {rows.length}</span>}
      </div>
      <div className={`px-3 ${panelInset(theme)}`}>
      {rows.length === 0 ? (
        <p className={`py-5 text-[12px] leading-relaxed ${theme.subtext}`}>
          Items you add or mark as sold here, and CSFloat trades SkinROI handles for you, show up in this list.
        </p>
      ) : (
        <ul>
          {rows.map((r) => {
            const p = rowProfit(r, itemsById);
            const tone = rowTone(r, p, theme);
            const sold = r.kind === 'sold';
            const { base, wear } = splitName(r.name);
            const hasFloat = typeof r.floatValue === 'number';
            return (
              <li
                key={r.key}
                className={`flex items-start gap-3 py-3 border-b last:border-b-0 ${theme.cardBorder} ${landing.has(r.key) ? 'row-open' : ''}`}
              >
                <Thumb row={r} hidden={landing.has(r.key)} landed={justLanded === r.key} tone={tone} ring={theme.dotColor} />
                <div className="min-w-0 flex-1">
                  {/* The whole name, wrapped, never cut off. */}
                  <p className={`text-[12px] font-medium leading-snug break-words ${theme.text}`}>
                    {r.count > 1 && <span className={theme.subtext}>{r.count}× </span>}
                    {base}
                  </p>
                  <p className={`mt-0.5 text-[11px] ${theme.subtext}`}>
                    {wear && <>{wear} · </>}
                    {hasFloat && <><span className="font-mono tabular-nums">{r.floatValue.toFixed(4)}</span> · </>}
                    <span title={new Date(r.at).toLocaleString()}>{timeAgo(r.at, now)}</span>
                  </p>
                  <div className={`mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] ${theme.subtext}`}>
                    <span className="font-medium" style={{ color: tone }}>{sold ? 'Sold' : 'Added'}</span>
                    {r.price != null && <span className={`font-mono tabular-nums ${theme.textSecondary}`}>{fmtUsd(r.price)}</span>}
                    {r.platform && <><span>on</span><Market platform={r.platform} /></>}
                    {r.auto && (
                      <span
                        className={`inline-flex ${theme.textSecondary}`}
                        title={sold ? 'Marked sold by SkinROI from your CSFloat trade history' : 'Added by SkinROI from your CSFloat trade history'}
                      >
                        <Zap size={11} aria-hidden="true" />
                        <span className="sr-only">Automatic</span>
                      </span>
                    )}
                  </div>
                </div>
                {/* Only sold rows have a right column: profit and ROI. */}
                {sold && <ProfitCell theme={theme} p={p} />}
              </li>
            );
          })}
        </ul>
      )}
      </div>
    </section>
  );
}
