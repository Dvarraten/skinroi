// Top of the Portfolio page, in the same panels as Analytics: the inventory
// value over time beside the Overview (OverviewFigures.jsx). The one line is the
// market value after fees (daily snapshots, plus today from the sell prices).
// Until two days have a value (guests, new accounts) it is what the items
// cost, and it says so.
import React, { Suspense, useMemo, useState } from "react";
import { lazyPage } from "../utils/lazyPage";
import { valueSeries, withSnapshot, localDay } from "../utils/portfolioValue";
import Panel from "./Panel";
import OverviewFigures from "./OverviewFigures";
import { PERIOD_DAYS, PeriodPicker, Headline, ChartEmpty, money, signed, shortDay, useChartHover } from "./chartParts";
import { Bone } from "./Skeleton";

export const InventoryValueChart = lazyPage(() => import("./InventoryValueChart"));

const DAY_MS = 24 * 60 * 60 * 1000;

export default function PortfolioHero({ stats, items = [], history = null, snapshot = null, balanceAdjust = null, theme, loading = false }) {
  const [period, setPeriod] = useState("30d");
  const [overviewPeriod, setOverviewPeriod] = useState("30d");
  const hover = useChartHover();
  // No item has a price yet: the snapshot is then just the cost.
  const today = snapshot?.priced > 0 ? snapshot : null;
  const { rows, hasValue } = useMemo(() => {
    const days = PERIOD_DAYS[period] ?? null;
    const fromDay = days == null ? null : localDay(Date.now() - (days - 1) * DAY_MS);
    const snaps = today ? withSnapshot(history, today) : history || [];
    const all = valueSeries(items, snaps, { fromDay });
    // Days without a snapshot are left out, never filled in with the cost.
    const valued = all.filter((r) => r.market != null);
    return valued.length > 1
      ? { hasValue: true, rows: valued.map((r) => ({ ...r, shown: r.market })) }
      : { hasValue: false, rows: all.map((r) => ({ ...r, market: null, shown: r.cost })) };
  }, [items, period, history, today]);
  const at = hover.index != null ? rows[hover.index] : null;
  // Today's value, else the last one stored (sell prices are still loading).
  const market = today?.market ?? history?.[history.length - 1]?.market ?? null;
  const now = { cost: stats.totalActive, market: stats.totalActiveCount > 0 ? market : null };
  const row = at || now;
  const gain = row.market != null ? row.market - row.cost : null;

  return (
    <section aria-label="Portfolio summary" className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Panel
        theme={theme}
        title="Inventory"
        aside={<PeriodPicker theme={theme} label="Inventory value period" value={period} onChange={setPeriod} />}
        bodyClassName="px-4 py-3"
      >
        {loading ? (
          <div className="motion-safe:animate-pulse space-y-4">
            <Bone theme={theme} className="h-6 w-40" />
            <Bone theme={theme} className="h-28 w-full" />
          </div>
        ) : (
          <>
            <Headline
              compact
              value={`$${money(row.market ?? row.cost)}`}
              tone={theme.text}
              note={(<>
                {gain != null && (
                  <span
                    title="Value after fees, compared with what the items cost"
                    className={`text-xs font-mono tabular-nums ${gain >= 0 ? "text-profit" : "text-loss"}`}
                  >
                    {signed(gain)}
                  </span>
                )}
                {at && <span className={`text-xs ${theme.subtext}`}>{shortDay(at.d)}</span>}
                {!hasValue && rows.length > 1 && (
                  <span className={`ml-auto flex items-center gap-1.5 text-[11px] whitespace-nowrap ${theme.subtext}`}>
                    <span aria-hidden className="w-3 border-t-2" style={{ borderColor: theme.chartLine }} /> Cost
                  </span>
                )}
              </>)}
            />
            <div className="flex-1 min-h-[112px] max-h-[136px]">
              {rows.length < 2 ? (
                <ChartEmpty theme={theme}>Your inventory value over time appears here once you hold items.</ChartEmpty>
              ) : (
                <Suspense fallback={null}>
                  <InventoryValueChart theme={theme} rows={rows} onChart={hover.onChart} />
                </Suspense>
              )}
            </div>
          </>
        )}
      </Panel>

      <Panel
        theme={theme}
        title="Overview"
        aside={<PeriodPicker theme={theme} label="Overview period" value={overviewPeriod} onChange={setOverviewPeriod} />}
        bodyClassName="px-4 py-3"
      >
        {/* The item count is on the Holding tab below, so it isn't repeated here. */}
        <OverviewFigures theme={theme} items={items} days={PERIOD_DAYS[overviewPeriod] ?? null} balanceAdjust={balanceAdjust} loading={loading} />
      </Panel>
    </section>
  );
}
