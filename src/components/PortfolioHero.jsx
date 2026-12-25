// Top of the Portfolio page, in the same panels as Analytics: the inventory
// value over time beside the Overview (OverviewFigures.jsx). The line is the
// market value after fees (daily snapshots, plus today from the sell prices),
// the fainter dashed one what the items cost, so the gap is the unrealised
// profit. Without sell prices (guests) only the cost is known, and it says so.
import React, { useMemo, useState } from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { valueSeries, withSnapshot, localDay } from "../utils/portfolioValue";
import Panel from "./Panel";
import OverviewFigures from "./OverviewFigures";
import ChartCrosshair, { useChartHover } from "./ChartCrosshair";
import { PERIOD_DAYS, PeriodPicker, Headline, ChartEmpty, money, signed, shortDay, axisMoney } from "./chartParts";
import { Bone } from "./Skeleton";

const DAY_MS = 24 * 60 * 60 * 1000;

function LegendLine({ color, dashed = false, children }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className="w-3 border-t-2" style={{ borderColor: color, borderStyle: dashed ? "dashed" : "solid" }} />
      <span>{children}</span>
    </span>
  );
}

export default function PortfolioHero({ stats, items = [], history = null, snapshot = null, theme, loading = false }) {
  const [period, setPeriod] = useState("30d");
  const [overviewPeriod, setOverviewPeriod] = useState("30d");
  const hover = useChartHover();
  // No item has a price yet: the snapshot is then just the cost.
  const today = snapshot?.priced > 0 ? snapshot : null;
  const rows = useMemo(() => {
    const days = PERIOD_DAYS[period] ?? null;
    const fromDay = days == null ? null : localDay(Date.now() - (days - 1) * DAY_MS);
    const snaps = today ? withSnapshot(history, today) : history || [];
    // `shown` is what the crosshair sits on: the value, or the cost on a day without one.
    return valueSeries(items, snaps, { fromDay }).map((r) => ({ ...r, shown: r.market ?? r.cost }));
  }, [items, period, history, today]);
  const at = hover.index != null ? rows[hover.index] : null;
  const marketDays = rows.filter((r) => r.market != null).length;
  const hasValue = marketDays > 0;
  // Today's value, else the last one stored (sell prices are still loading).
  const market = today?.market ?? history?.[history.length - 1]?.market ?? null;
  const now = { cost: stats.totalActive, market: stats.totalActiveCount > 0 ? market : null };
  const row = at || now;
  const gain = row.market != null ? row.market - row.cost : null;

  return (
    <section aria-label="Portfolio summary" className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Panel
        theme={theme}
        title="Inventory value"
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
                <span className={`ml-auto flex items-center gap-x-3 text-[11px] whitespace-nowrap ${theme.subtext}`}>
                  {hasValue && <LegendLine color={theme.chartLine}>Value</LegendLine>}
                  <LegendLine color={hasValue ? theme.chartAxis : theme.chartLine} dashed={hasValue}>
                    Cost{row.market != null && <span className="hidden sm:inline font-mono tabular-nums"> ${money(row.cost)}</span>}
                  </LegendLine>
                </span>
              </>)}
            />
            <div className="flex-1 min-h-[112px] max-h-[136px]">
              {rows.length < 2 ? (
                <ChartEmpty theme={theme}>Your inventory value over time appears here once you hold items.</ChartEmpty>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={rows} margin={{ top: 6, right: 4, bottom: 0, left: 0 }} {...hover.onChart}>
                    <defs>
                      <linearGradient id="heroGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={theme.chartLine} stopOpacity={0.12} />
                        <stop offset="100%" stopColor={theme.chartLine} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke={theme.chartGrid} vertical={false} />
                    <XAxis dataKey="d" tickFormatter={shortDay} tick={{ fill: theme.chartAxis, fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={32} />
                    <YAxis tick={{ fill: theme.chartAxis, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={axisMoney} width={60} />
                    <Tooltip content={() => null} cursor={false} isAnimationActive={false} />
                    <Area
                      type="linear"
                      dataKey="cost"
                      stroke={hasValue ? theme.chartAxis : theme.chartLine}
                      strokeWidth={hasValue ? 1.25 : 1.75}
                      strokeDasharray={hasValue ? "4 3" : undefined}
                      fill={hasValue ? "none" : "url(#heroGrad)"}
                      dot={false}
                      activeDot={hasValue ? false : { r: 4, fill: theme.chartLine, strokeWidth: 0 }}
                      isAnimationActive={false}
                    />
                    <Area
                      type="linear"
                      dataKey="market"
                      connectNulls
                      stroke={theme.chartLine}
                      strokeWidth={1.75}
                      fill="url(#heroGrad)"
                      dot={marketDays === 1 ? { r: 3, fill: theme.chartLine, strokeWidth: 0 } : false}
                      activeDot={{ r: 4, fill: theme.chartLine, strokeWidth: 0 }}
                      isAnimationActive={false}
                    />
                    <ChartCrosshair
                      dataKey="shown"
                      line={theme.chartCrosshair}
                      pill={theme.chartLine}
                      pillText={theme.chartPillText}
                      formatX={shortDay}
                      formatY={(v) => `$${money(v)}`}
                    />
                  </AreaChart>
                </ResponsiveContainer>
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
        <OverviewFigures theme={theme} items={items} days={PERIOD_DAYS[overviewPeriod] ?? null} loading={loading} />
      </Panel>
    </section>
  );
}
