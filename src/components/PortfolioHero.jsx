// Top of the Portfolio page, in the same panels as Analytics: the inventory
// value over time (what the items you hold cost, day by day) beside the
// Overview (OverviewFigures.jsx).
import React, { useMemo, useState } from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { valueSeries, localDay } from "../utils/portfolioValue";
import Panel from "./Panel";
import OverviewFigures from "./OverviewFigures";
import ChartCrosshair, { useChartHover } from "./ChartCrosshair";
import { PERIOD_DAYS, PeriodPicker, Headline, ChartEmpty, money, signed, shortDay, axisMoney } from "./chartParts";
import { Bone } from "./Skeleton";

const DAY_MS = 24 * 60 * 60 * 1000;

export default function PortfolioHero({ stats, items = [], theme, loading = false }) {
  const [period, setPeriod] = useState("30d");
  const [overviewPeriod, setOverviewPeriod] = useState("30d");
  const hover = useChartHover();
  // What the held items cost at the end of each day in the period.
  const rows = useMemo(() => {
    const days = PERIOD_DAYS[period] ?? null;
    const fromDay = days == null ? null : localDay(Date.now() - (days - 1) * DAY_MS);
    return valueSeries(items, [], { fromDay });
  }, [items, period]);
  const change = rows.length >= 2 ? rows[rows.length - 1].cost - rows[0].cost : null;
  const at = hover.index != null ? rows[hover.index] : null;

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
              value={`$${money(at ? at.cost : stats.totalActive)}`}
              tone={theme.text}
              note={at
                ? <span className={`text-xs ${theme.subtext}`}>{shortDay(at.d)}</span>
                : change != null && change !== 0 && (
                  <span className={`text-xs font-mono tabular-nums ${theme.subtext}`}>{signed(change)}</span>
                )}
            />
            <div className="flex-1 min-h-[112px] max-h-[136px] cursor-crosshair">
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
                      stroke={theme.chartLine}
                      strokeWidth={1.75}
                      fill="url(#heroGrad)"
                      dot={false}
                      activeDot={{ r: 4, fill: theme.chartLine, strokeWidth: 0 }}
                      isAnimationActive={false}
                    />
                    <ChartCrosshair
                      dataKey="cost"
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
