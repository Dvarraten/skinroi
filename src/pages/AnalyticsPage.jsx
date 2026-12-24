// Analytics page: all-time figures, then panels side by side: the
// cumulative profit curve and the portfolio's market value (7d / 30d / 90d /
// all time), a daily profit calendar (last 13 weeks, or any year / month),
// buy/sell activity per month (last 6 / 12 months or a year) and the latest
// sales.
import React, { useCallback, useMemo, useState } from "react";
import { Share2 } from "lucide-react";
import { PROFIT_COLOR, LOSS_COLOR } from "../themes/themes";
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { valueSeries, localDay } from "../utils/portfolioValue";
import { isPlainSwap } from "../utils/swaps";
import PageHeader, { Page } from "../components/PageHeader";
import RecentSales from "../components/RecentSales";
import Panel from "../components/Panel";
import { Select } from "../components/ui";
import MonthRecapModal from "../components/MonthRecapModal";
import DailyProfitPanel from "../components/DailyProfitPanel";
import ChartCrosshair, { useChartHover } from "../components/ChartCrosshair";
import {
  PERIODS, PERIOD_DAYS, PeriodPicker, Headline, ChartEmpty, money, signed, shortDay, axisMoney,
} from "../components/chartParts";

const toRgba = (hex, a) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${a})`;
};

// One all-time figure in the strip under the title.
function Figure({ theme, label, value, tone = "" }) {
  return (
    <div className="min-w-0">
      <dt className={`text-xs ${theme.subtext}`}>{label}</dt>
      <dd className={`mt-1 text-lg font-mono font-medium leading-tight tabular-nums ${tone || theme.text}`}>{value}</dd>
    </div>
  );
}


const DAY_MS = 24 * 60 * 60 * 1000;

export default function AnalyticsPage({
  profitChartData,
  chartPeriod,
  setChartPeriod,
  stats = {},
  theme,
  items = [],
  valueHistory = null,
}) {
  const totalInvested = stats?.totalInvested ?? 0;
  const totalProfit = stats?.totalProfit ?? 0;
  const roi = totalInvested > 0 ? (totalProfit / totalInvested) * 100 : 0;

  const cumulativeData = useMemo(
    () =>
      profitChartData.reduce((acc, d) => {
        const prev = acc[acc.length - 1]?.cumulative ?? 0;
        return [...acc, { ...d, cumulative: Math.round((prev + d.profit) * 100) / 100 }];
      }, []),
    [profitChartData],
  );
  const totalInPeriod = profitChartData.reduce((s, d) => s + d.profit, 0);
  const [valuePeriod, setValuePeriod] = useState("30d");
  const profitHover = useChartHover();
  const valueHover = useChartHover();
  const lineColor = totalInPeriod >= 0 ? PROFIT_COLOR : LOSS_COLOR;

  const sales = useMemo(() => items.filter((i) => i.sold && !i.isTransaction && !isPlainSwap(i)), [items]);
  const [recapOpen, setRecapOpen] = useState(false);
  const closeRecap = useCallback(() => setRecapOpen(false), []);
  const winRate = sales.length > 0
    ? `${Math.round((sales.filter((i) => i.profit > 0).length / sales.length) * 100)}%`
    : "—";
  const avgProfit = sales.length > 0
    ? signed(sales.reduce((s, i) => s + (i.profit ?? 0), 0) / sales.length)
    : "—";

  // Items bought and sold per month: the last 6 or 12 months, or one year.
  const [activityRange, setActivityRange] = useState("6m");
  const activityYears = useMemo(() => {
    const thisYear = new Date().getFullYear();
    let first = thisYear;
    for (const it of items) {
      if (it.isTransaction) continue;
      for (const d of [it.datePurchased, it.sold && it.dateSold]) {
        const y = Number(String(d || "").slice(0, 4));
        if (y > 2000 && y < first) first = y;
      }
    }
    return Array.from({ length: thisYear - first + 1 }, (_, i) => thisYear - i);
  }, [items]);
  const activityOptions = [
    { value: "6m", label: "Last 6 months" },
    { value: "12m", label: "Last 12 months" },
    ...activityYears.map((y) => ({ value: y, label: String(y) })),
  ];
  const activity = useMemo(() => {
    const months = [];
    const now = new Date();
    const count = activityRange === "12m" ? 12 : 6;
    const firsts = typeof activityRange === "number"
      ? Array.from({ length: 12 }, (_, m) => new Date(activityRange, m, 1))
      : Array.from({ length: count }, (_, i) => new Date(now.getFullYear(), now.getMonth() - (count - 1 - i), 1));
    for (const d of firsts) {
      months.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
        label: d.toLocaleDateString("en-US", { month: "short" }),
        name: d.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
        bought: 0,
        sold: 0,
      });
    }
    for (const it of items) {
      if (it.isTransaction) continue;
      const bought = months.find((m) => m.key === `${it.datePurchased || ""}`.slice(0, 7));
      if (bought) bought.bought += 1;
      const sold = it.sold && !isPlainSwap(it) && months.find((m) => m.key === `${it.dateSold || ""}`.slice(0, 7));
      if (sold) sold.sold += 1;
    }
    return months;
  }, [items, activityRange]);

  // Daily market value snapshots in the chosen period (days without one are
  // left out, so a short history isn't squeezed into one corner).
  const valueRows = useMemo(() => {
    const days = PERIOD_DAYS[valuePeriod] ?? null;
    const fromDay = days == null ? null : localDay(Date.now() - (days - 1) * DAY_MS);
    return valueSeries(items, valueHistory || [], { fromDay }).filter((r) => r.market != null);
  }, [items, valueHistory, valuePeriod]);
  const lastValue = valueRows[valueRows.length - 1]?.market ?? null;
  const valueChange = valueRows.length >= 2 ? lastValue - valueRows[0].market : null;

  // While a chart is hovered its headline shows the hovered point.
  const profitAt = profitHover.index != null ? cumulativeData[profitHover.index] : null;
  const valueAt = valueHover.index != null ? valueRows[valueHover.index] : null;
  const hoverNote = (text) => <span className={`text-xs ${theme.subtext}`}>{text}</span>;

  const tooltipStyle = {
    background: theme.chartTooltipBg,
    border: `1px solid ${theme.chartTooltipBorder}`,
    borderRadius: 8,
    fontSize: 12,
  };
  const axisTick = { fill: theme.chartAxis, fontSize: 11 };
  // Tooltip only drives the active point; the crosshair and headline show it.
  const silentTooltip = <Tooltip content={() => null} cursor={false} isAnimationActive={false} />;

  return (
    <Page>
      <PageHeader theme={theme} title="Analytics">
        {sales.length > 0 && (
          <button
            type="button"
            onClick={() => setRecapOpen(true)}
            className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${theme.soft}`}
          >
            <Share2 size={13} /> Share a month
          </button>
        )}
      </PageHeader>
      {recapOpen && <MonthRecapModal theme={theme} items={items} onClose={closeRecap} />}

      {/* All-time figures. Invested is on Portfolio; Analytics keeps what the trading returned. */}
      <dl className="grid grid-cols-2 sm:flex sm:flex-wrap gap-x-12 gap-y-4">
        <Figure theme={theme} label="Total profit" value={signed(totalProfit)} tone={totalProfit >= 0 ? "text-profit" : "text-loss"} />
        <Figure theme={theme} label="Return" value={`${roi >= 0 ? "+" : "−"}${Math.abs(roi).toFixed(1)}%`} tone={roi >= 0 ? "text-profit" : "text-loss"} />
        <Figure theme={theme} label="Profitable sales" value={winRate} />
        <Figure theme={theme} label="Average per sale" value={avgProfit} />
      </dl>

      {/* The two curves of the chosen period, side by side */}
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <Panel theme={theme} title="Profit" aside={<PeriodPicker theme={theme} label="Profit period" value={chartPeriod} onChange={setChartPeriod} />}>
          <Headline
            value={signed(profitAt ? profitAt.cumulative : totalInPeriod)}
            tone={(profitAt ? profitAt.cumulative : totalInPeriod) >= 0 ? "text-profit" : "text-loss"}
            note={hoverNote(profitAt ? shortDay(profitAt.date) : PERIODS.find((p) => p.key === chartPeriod)?.name.toLowerCase())}
          />
          <div className="h-48">
            {cumulativeData.length === 0 ? (
              <ChartEmpty theme={theme}>No sales in this period yet</ChartEmpty>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cumulativeData} margin={{ top: 6, right: 4, bottom: 0, left: 0 }} {...profitHover.onChart}>
                  <defs>
                    <linearGradient id="analyticsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={lineColor} stopOpacity={0.18} />
                      <stop offset="100%" stopColor={lineColor} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={theme.chartGrid} vertical={false} />
                  <XAxis dataKey="date" tickFormatter={shortDay} tick={axisTick} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={32} />
                  <YAxis tick={axisTick} axisLine={false} tickLine={false} tickFormatter={axisMoney} width={52} />
                  {silentTooltip}
                  <Area
                    type="linear"
                    dataKey="cumulative"
                    stroke={lineColor}
                    strokeWidth={1.75}
                    fill="url(#analyticsGrad)"
                    dot={false}
                    activeDot={{ r: 4, fill: lineColor, strokeWidth: 0 }}
                    isAnimationActive={false}
                  />
                  <ChartCrosshair
                    dataKey="cumulative"
                    line={theme.chartCrosshair}
                    pill={lineColor}
                    pillText={theme.chartOnData}
                    formatX={shortDay}
                    formatY={(v) => signed(v)}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>

        <Panel theme={theme} title="Portfolio value" aside={<PeriodPicker theme={theme} label="Portfolio value period" value={valuePeriod} onChange={setValuePeriod} />}>
          <Headline
            value={valueAt ? `$${money(valueAt.market)}` : lastValue == null ? "—" : `$${money(lastValue)}`}
            tone={lastValue == null ? theme.subtext : theme.text}
            note={valueAt ? hoverNote(
              `${shortDay(valueAt.d)}${valueAt.priced != null && valueAt.priced < valueAt.count ? ` · ${valueAt.priced} of ${valueAt.count} priced` : ""}`,
            ) : valueChange != null && (
              <span className={`text-xs font-mono tabular-nums ${valueChange >= 0 ? "text-profit" : "text-loss"}`}>
                {signed(valueChange)}
              </span>
            )}
          />
          <div className="h-48">
            {valueRows.length < 2 ? (
              <ChartEmpty theme={theme}>
                Market value is recorded once a day while you open Portfolio. The curve starts after two days.
              </ChartEmpty>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={valueRows} margin={{ top: 6, right: 4, bottom: 0, left: 0 }} {...valueHover.onChart}>
                  <CartesianGrid stroke={theme.chartGrid} vertical={false} />
                  <XAxis dataKey="d" tickFormatter={shortDay} tick={axisTick} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={32} />
                  <YAxis
                    tick={axisTick}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={axisMoney}
                    width={60}
                    domain={["auto", "auto"]}
                  />
                  {silentTooltip}
                  <Line
                    type="linear"
                    dataKey="market"
                    name="Market value"
                    stroke={theme.chartLine}
                    strokeWidth={1.75}
                    dot={valueRows.length <= 14 ? { r: 2, fill: theme.chartLine, strokeWidth: 0 } : false}
                    activeDot={{ r: 4, fill: theme.chartLine, strokeWidth: 0 }}
                    isAnimationActive={false}
                  />
                  <ChartCrosshair
                    dataKey="market"
                    line={theme.chartCrosshair}
                    pill={theme.chartLine}
                    pillText={theme.chartPillText}
                    formatX={shortDay}
                    formatY={(v) => `$${money(v)}`}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>
      </div>

      {/* When and how much was traded, and the latest sales */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <DailyProfitPanel theme={theme} items={items} />

        <Panel
          theme={theme}
          title="Activity"
          aside={
            <Select
              theme={theme}
              compact
              align="right"
              value={activityRange}
              onChange={setActivityRange}
              options={activityOptions}
              ariaLabel="Activity period"
            />
          }
        >
          <div className={`flex items-center gap-3 mb-2 text-xs ${theme.subtext}`}>
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm" style={{ backgroundColor: theme.chartLine }} />Bought</span>
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm" style={{ backgroundColor: theme.chartMuted }} />Sold</span>
          </div>
          <div className="flex-1 min-h-[176px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activity} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barGap={3}>
                <CartesianGrid stroke={theme.chartGrid} vertical={false} />
                <XAxis dataKey="label" tick={activity.length > 6 ? { ...axisTick, fontSize: 10 } : axisTick} interval={0} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} width={28} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={{ color: theme.chartAxis, fontSize: 12 }}
                  labelFormatter={(label, payload) => payload?.[0]?.payload?.name ?? label}
                  cursor={{ fill: toRgba(theme.chartAxis, 0.12) }}
                />
                <Bar dataKey="bought" name="Bought" fill={theme.chartLine} radius={[3, 3, 0, 0]} maxBarSize={14} />
                <Bar dataKey="sold" name="Sold" fill={theme.chartMuted} radius={[3, 3, 0, 0]} maxBarSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel theme={theme} title="Latest sales" className="lg:col-span-2 xl:col-span-1">
          <RecentSales items={items} theme={theme} limit={5} />
        </Panel>
      </div>
    </Page>
  );
}
