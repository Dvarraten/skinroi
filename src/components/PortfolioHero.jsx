// Top of the Portfolio page, in the same panels as Analytics: the holding
// value over time (what the items you hold cost, day by day) beside a panel
// of the figures that go with it.
import React, { useMemo, useState } from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { valueSeries, localDay } from "../utils/portfolioValue";
import Panel from "./Panel";
import ChartCrosshair, { useChartHover } from "./ChartCrosshair";
import { PERIOD_DAYS, PeriodPicker, Headline, ChartEmpty, money, signed, shortDay, axisMoney } from "./chartParts";
import { Bone } from "./Skeleton";

const DAY_MS = 24 * 60 * 60 * 1000;

function Figure({ theme, label, value, sub, tone = "", loading }) {
  return (
    <div className="min-w-0">
      <dt className={`text-xs ${theme.subtext}`}>{label}</dt>
      {loading ? (
        <dd className="motion-safe:animate-pulse mt-1.5"><Bone theme={theme} className="h-4 w-20" /></dd>
      ) : (
        <dd className={`mt-1 text-[15px] font-mono font-medium leading-tight tabular-nums ${tone || theme.text}`}>
          {value}
          {sub && <span className={`block mt-0.5 text-[11px] font-sans font-normal ${theme.subtext}`}>{sub}</span>}
        </dd>
      )}
    </div>
  );
}

export default function PortfolioHero({ stats, items = [], theme, loading = false, marketValue = null }) {
  const [period, setPeriod] = useState("30d");
  const hover = useChartHover();
  const profit = stats.totalProfit;
  const roi = stats.totalInvested > 0 ? (profit / stats.totalInvested) * 100 : 0;

  // What the held items cost at the end of each day in the period.
  const rows = useMemo(() => {
    const days = PERIOD_DAYS[period] ?? null;
    const fromDay = days == null ? null : localDay(Date.now() - (days - 1) * DAY_MS);
    return valueSeries(items, [], { fromDay });
  }, [items, period]);
  const change = rows.length >= 2 ? rows[rows.length - 1].cost - rows[0].cost : null;
  const at = hover.index != null ? rows[hover.index] : null;
  const unrealised = marketValue?.priced > 0 ? marketValue.market - marketValue.cost : null;

  return (
    <section aria-label="Portfolio summary" className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Panel
        theme={theme}
        title="Holding value"
        aside={<PeriodPicker theme={theme} label="Holding value period" value={period} onChange={setPeriod} />}
      >
        {loading ? (
          <div className="motion-safe:animate-pulse space-y-4">
            <Bone theme={theme} className="h-6 w-40" />
            <Bone theme={theme} className="h-40 w-full" />
          </div>
        ) : (
          <>
            <Headline
              value={`$${money(at ? at.cost : stats.totalActive)}`}
              tone={theme.text}
              note={at
                ? <span className={`text-xs ${theme.subtext}`}>{shortDay(at.d)}</span>
                : change != null && change !== 0 && (
                  <span className={`text-xs font-mono tabular-nums ${theme.subtext}`}>{signed(change)}</span>
                )}
            />
            <div className="flex-1 min-h-[160px] cursor-crosshair">
              {rows.length < 2 ? (
                <ChartEmpty theme={theme}>Your holding value over time appears here once you hold items.</ChartEmpty>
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

      <Panel theme={theme} title="Overview">
        {/* The item count is on the Holding tab below, so it isn't repeated here. */}
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
          <Figure theme={theme} loading={loading} label="Realised profit" value={signed(profit)} tone={profit >= 0 ? "text-profit" : "text-loss"} />
          <Figure
            theme={theme} loading={loading} label="Return"
            value={`${roi >= 0 ? "+" : "−"}${Math.abs(roi).toFixed(1)}%`} tone={roi >= 0 ? "text-profit" : "text-loss"}
          />
          <Figure theme={theme} loading={loading} label="Invested" value={`$${money(stats.totalInvested)}`} />
          <Figure theme={theme} loading={loading} label="Sold for" value={`$${money(stats.totalSold)}`} sub={`${stats.totalSoldCount} sales`} />
          <Figure
            theme={theme} loading={loading} label="At market"
            value={unrealised == null ? "—" : `$${money(marketValue.market)}`}
            tone={unrealised == null ? theme.subtext : ""}
            sub={unrealised != null && marketValue.priced < marketValue.count ? `${marketValue.priced} of ${marketValue.count} priced` : null}
          />
          <Figure
            theme={theme} loading={loading} label="Unrealised"
            value={unrealised == null ? "—" : signed(unrealised)}
            tone={unrealised == null ? theme.subtext : unrealised >= 0 ? "text-profit" : "text-loss"}
          />
          <Figure
            theme={theme} loading={loading} label="On trade hold" value={stats.totalPending}
            tone={stats.totalPending > 0 ? "text-warn" : ""}
          />
        </dl>
      </Panel>
    </section>
  );
}
