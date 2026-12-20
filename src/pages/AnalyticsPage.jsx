// Analytics page: all-time figures, then panels side by side: the
// cumulative profit curve and the portfolio's market value (7d / 30d / 90d /
// all time), a 13-week daily profit calendar, six months of buy/sell
// activity and the latest sales.
import React, { useMemo, useState } from "react";
import { PROFIT_COLOR, LOSS_COLOR } from "../themes/themes";
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import { valueSeries, localDay } from "../utils/portfolioValue";
import PageHeader, { Page } from "../components/PageHeader";
import RecentSales from "../components/RecentSales";
import ChartCrosshair, { useChartHover } from "../components/ChartCrosshair";

const PERIODS = [
  { key: "7d", label: "7d", name: "7 days" },
  { key: "30d", label: "30d", name: "30 days" },
  { key: "90d", label: "90d", name: "90 days" },
  { key: "all", label: "All", name: "All time" },
];
const PERIOD_DAYS = { "7d": 7, "30d": 30, "90d": 90 };

const money = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (n) => `${n >= 0 ? "+" : "−"}$${money(Math.abs(n))}`;
// "2026-11-21" → "Nov 21", read as a local date.
const shortDay = (d) => {
  const [y, m, day] = String(d).split("-").map(Number);
  return new Date(y, m - 1, day).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};
// Axis label: −$75 rather than $-75.
const axisMoney = (v) => `${v < 0 ? "−" : ""}$${Math.abs(v).toLocaleString("en-US")}`;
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

// A dashboard panel: a grey frame with the title row (and controls on the
// right), around a darker inset that holds the content. Panels sit side by
// side in grids, so none spans the page.
function Panel({ theme, title, aside, children, className = "" }) {
  return (
    <section className={`min-w-0 flex flex-col rounded-xl border p-1.5 ${theme.card} ${theme.cardBorder} ${className}`}>
      <div className="flex items-center justify-between gap-3 min-h-[36px] pl-3 pr-1.5 pb-1.5 pt-0.5">
        <h2 className={`text-[13px] font-semibold ${theme.text}`}>{title}</h2>
        {aside}
      </div>
      <div className={`flex-1 flex flex-col min-w-0 rounded-lg border p-4 ${theme.bg} ${theme.cardBorder}`}>
        {children}
      </div>
    </section>
  );
}

// Small 7d / 30d / 90d / All buttons in a panel's title row.
function PeriodPicker({ theme, value, onChange, label }) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-0.5">
      {PERIODS.map((p) => {
        const on = value === p.key;
        return (
          <button
            key={p.key}
            type="button"
            onClick={() => onChange(p.key)}
            aria-pressed={on}
            title={p.name}
            className={`h-6 min-w-[32px] px-1.5 rounded-md text-[11px] font-mono font-medium transition-colors ${
              on ? theme.navActive : `${theme.subtext} ${theme.textHover}`
            }`}
          >
            {p.label}
          </button>
        );
      })}
    </div>
  );
}

// Headline number of a chart panel, with an optional note beside it.
function Headline({ value, tone, note }) {
  return (
    <div className="flex items-baseline gap-2 mb-4 min-h-[24px]">
      <p className={`font-mono font-medium tracking-tight leading-none text-2xl tabular-nums ${tone}`}>{value}</p>
      {note}
    </div>
  );
}

function ChartEmpty({ theme, children }) {
  return (
    <div className={`h-full flex items-center justify-center px-6 text-center text-xs rounded-lg border border-dashed ${theme.cardBorder} ${theme.subtext}`}>
      {children}
    </div>
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;
const HEAT_WEEKS = 13;
const WEEKDAY_LABELS = ["Mon", "", "Wed", "", "Fri", "", ""];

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

  const sales = useMemo(() => items.filter((i) => i.sold && !i.isTransaction), [items]);
  const winRate = sales.length > 0
    ? `${Math.round((sales.filter((i) => i.profit > 0).length / sales.length) * 100)}%`
    : "—";
  const avgProfit = sales.length > 0
    ? signed(sales.reduce((s, i) => s + (i.profit ?? 0), 0) / sales.length)
    : "—";

  // Profit per day for the last 13 weeks, as a calendar: one column per week
  // (Monday first), the current week last and cut off after today.
  const heat = useMemo(() => {
    const map = new Map();
    for (const it of items) {
      if (!it.sold || !it.dateSold || it.isTransaction) continue;
      const key = String(it.dateSold).slice(0, 10);
      map.set(key, (map.get(key) ?? 0) + (it.profit ?? 0));
    }
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const mondayOffset = (today.getDay() + 6) % 7;
    const start = today.getTime() - (mondayOffset + (HEAT_WEEKS - 1) * 7) * DAY_MS;
    const todayKey = localDay(today.getTime());
    const weeks = [];
    let best = null;
    let tradingDays = 0;
    for (let w = 0; w < HEAT_WEEKS; w++) {
      const days = [];
      for (let d = 0; d < 7; d++) {
        const ts = start + (w * 7 + d) * DAY_MS;
        const key = localDay(ts);
        if (key > todayKey) { days.push(null); continue; }
        const profit = Math.round((map.get(key) ?? 0) * 100) / 100;
        if (map.has(key)) tradingDays += 1;
        if (profit > 0 && (!best || profit > best.profit)) best = { date: key, profit };
        days.push({ date: key, profit, month: new Date(ts).getDate() <= 7 && d === 0 ? new Date(ts).toLocaleDateString("en-US", { month: "short" }) : null });
      }
      weeks.push(days);
    }
    const maxAbs = Math.max(...weeks.flat().filter(Boolean).map((d) => Math.abs(d.profit)), 0.01);
    return { weeks, best, tradingDays, maxAbs };
  }, [items]);

  // Items bought and sold per month, last six months.
  const activity = useMemo(() => {
    const months = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
        label: d.toLocaleDateString("en-US", { month: "short" }),
        bought: 0,
        sold: 0,
      });
    }
    for (const it of items) {
      if (it.isTransaction) continue;
      const bought = months.find((m) => m.key === `${it.datePurchased || ""}`.slice(0, 7));
      if (bought) bought.bought += 1;
      const sold = it.sold && months.find((m) => m.key === `${it.dateSold || ""}`.slice(0, 7));
      if (sold) sold.sold += 1;
    }
    return months;
  }, [items]);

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
      <PageHeader theme={theme} title="Analytics" />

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
            note={hoverNote(profitAt ? profitAt.date : PERIODS.find((p) => p.key === chartPeriod)?.name.toLowerCase())}
          />
          <div className="h-48 cursor-crosshair" {...profitHover.bind}>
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
                  <XAxis dataKey="date" tick={axisTick} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={32} />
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
                    pointerY={profitHover.pointerY}
                    line={theme.chartCrosshair}
                    pill={lineColor}
                    pillText={theme.chartOnData}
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
          <div className="h-48 cursor-crosshair" {...valueHover.bind}>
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
                    pointerY={valueHover.pointerY}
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
        <Panel theme={theme} title="Daily profit" aside={<span className={`text-xs ${theme.subtext}`}>last 13 weeks</span>}>
          <div className="flex gap-2">
            <div className="grid grid-rows-[12px_repeat(7,minmax(0,1fr))] gap-1 shrink-0">
              <span />
              {WEEKDAY_LABELS.map((l, i) => (
                <span key={i} className={`flex items-center text-[10px] ${theme.subtext}`}>{l}</span>
              ))}
            </div>
            <div className="flex-1 max-w-[340px] grid grid-flow-col auto-cols-fr grid-rows-[12px_repeat(7,auto)] gap-1">
              {heat.weeks.map((week, w) => (
                <React.Fragment key={w}>
                  <span className={`text-[10px] leading-3 whitespace-nowrap ${theme.subtext}`}>{week[0]?.month ?? ""}</span>
                  {week.map((d, i) => {
                    if (!d) return <span key={i} />;
                    const intensity = d.profit === 0 ? 0 : Math.min(Math.abs(d.profit) / heat.maxAbs, 1);
                    const bg = d.profit === 0
                      ? theme.chartGrid
                      : toRgba(d.profit > 0 ? PROFIT_COLOR : LOSS_COLOR, 0.25 + intensity * 0.75);
                    return (
                      <div key={i} className="relative group">
                        <div className="aspect-square rounded-[3px] cursor-default" style={{ backgroundColor: bg }} />
                        <div className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1.5 rounded-lg text-[10px] whitespace-nowrap pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-20 ${theme.panel} border ${theme.cardBorder} shadow-lg`}>
                          <div className={`${theme.subtext} mb-0.5`}>{shortDay(d.date)}</div>
                          <div className={`font-mono font-semibold ${d.profit === 0 ? theme.subtext : d.profit > 0 ? "text-profit" : "text-loss"}`}>
                            {d.profit === 0 ? "—" : signed(d.profit)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>
          <p className={`mt-auto pt-4 text-xs ${theme.subtext}`}>
            {heat.tradingDays === 0
              ? "No sales in the last 13 weeks."
              : <>
                  Sold on <span className={`font-mono ${theme.textSecondary}`}>{heat.tradingDays}</span> {heat.tradingDays === 1 ? "day" : "days"}
                  {heat.best && <>, best <span className="font-mono text-profit">{signed(heat.best.profit)}</span> on {shortDay(heat.best.date)}</>}
                </>}
          </p>
        </Panel>

        <Panel
          theme={theme}
          title="Activity"
          aside={
            <span className={`flex items-center gap-3 text-xs ${theme.subtext}`}>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm" style={{ backgroundColor: theme.chartLine }} />Bought</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm" style={{ backgroundColor: theme.chartMuted }} />Sold</span>
            </span>
          }
        >
          <div className="flex-1 min-h-[176px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activity} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barGap={3}>
                <CartesianGrid stroke={theme.chartGrid} vertical={false} />
                <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} width={28} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={{ color: theme.chartAxis, fontSize: 12 }}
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
