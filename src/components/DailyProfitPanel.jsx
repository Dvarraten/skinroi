// Analytics' "Daily profit" calendar. Three views, picked in the title row:
//   - Last 13 weeks (default): one column per week, Monday on top, like
//     GitHub's contribution graph.
//   - A year: its twelve months as small calendars; click one to open it.
//   - A month of that year: a full calendar with the day numbers.
// Colour strength follows the biggest day in the view being shown.
import React, { useMemo, useState } from "react";
import { PROFIT_COLOR, LOSS_COLOR } from "../themes/themes";
import { localDay } from "../utils/portfolioValue";
import Panel from "./Panel";
import { Select } from "./ui";
import { signed, shortDay } from "./chartParts";

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_WEEKS = 13;
const WEEKDAY_LABELS = ["Mon", "", "Wed", "", "Fri", "", ""];
const WEEKDAY_HEADS = ["M", "T", "W", "T", "F", "S", "S"];
const MONTHS = Array.from({ length: 12 }, (_, m) => new Date(2000, m, 1).toLocaleDateString("en-US", { month: "short" }));
const monthName = (y, m) => new Date(y, m, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });

const toRgba = (hex, a) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${a})`;
};

const dayKey = (y, m, d) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

// A month as calendar rows (Monday first); days outside the month are null.
function monthWeeks(y, m) {
  const first = (new Date(y, m, 1).getDay() + 6) % 7;
  const count = new Date(y, m + 1, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const rows = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

// Totals for a list of day keys: days with a sale, the best day, the
// biggest absolute day (for the colour scale) and the sum.
function summarize(keys, profits) {
  let best = null;
  let tradingDays = 0;
  let maxAbs = 0.01;
  let total = 0;
  for (const key of keys) {
    if (!profits.has(key)) continue;
    const profit = profits.get(key);
    tradingDays += 1;
    total += profit;
    maxAbs = Math.max(maxAbs, Math.abs(profit));
    if (profit > 0 && (!best || profit > best.profit)) best = { date: key, profit };
  }
  return { best, tradingDays, maxAbs, total: Math.round(total * 100) / 100 };
}

function cellColor(theme, profit, maxAbs) {
  if (!profit) return theme.chartGrid;
  const intensity = Math.min(Math.abs(profit) / maxAbs, 1);
  return toRgba(profit > 0 ? PROFIT_COLOR : LOSS_COLOR, 0.25 + intensity * 0.75);
}

// One square with its hover card (date + profit). `future` days are drawn
// faint and have no card.
function DayCell({ theme, date, profit, maxAbs, label, future = false, small = false }) {
  if (future) {
    return <div className={`aspect-square ${small ? "rounded-[2px]" : "rounded-[3px]"} opacity-40`} style={{ backgroundColor: theme.chartGrid }} />;
  }
  return (
    <div className="relative group">
      <div
        className={`aspect-square ${small ? "rounded-[2px]" : "rounded-[3px]"} cursor-default flex items-center justify-center`}
        style={{ backgroundColor: cellColor(theme, profit, maxAbs) }}
      >
        {label != null && (
          <span className={`text-[10px] tabular-nums leading-none ${profit ? "text-white/90" : theme.subtext}`}>{label}</span>
        )}
      </div>
      <div className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1.5 rounded-lg text-[10px] whitespace-nowrap pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 z-20 ${theme.panel} border ${theme.cardBorder} shadow-lg`}>
        <div className={`${theme.subtext} mb-0.5`}>{shortDay(date)}</div>
        <div className={`font-mono font-semibold ${!profit ? theme.subtext : profit > 0 ? "text-profit" : "text-loss"}`}>
          {!profit ? "—" : signed(profit)}
        </div>
      </div>
    </div>
  );
}

export default function DailyProfitPanel({ theme, items = [] }) {
  // "recent" or a year number; month is "all" or 0–11.
  const [year, setYear] = useState("recent");
  const [month, setMonth] = useState("all");

  // Profit per local day, from every sale.
  const profits = useMemo(() => {
    const map = new Map();
    for (const it of items) {
      if (!it.sold || !it.dateSold || it.isTransaction) continue;
      const key = String(it.dateSold).slice(0, 10);
      map.set(key, (map.get(key) ?? 0) + (it.profit ?? 0));
    }
    for (const [k, v] of map) map.set(k, Math.round(v * 100) / 100);
    return map;
  }, [items]);

  const now = new Date();
  const todayKey = localDay(now.getTime());
  const thisYear = now.getFullYear();
  const thisMonth = now.getMonth();

  // Every year from the first sale to this one, newest first.
  const years = useMemo(() => {
    let first = thisYear;
    for (const k of profits.keys()) {
      const y = Number(k.slice(0, 4));
      if (y && y < first) first = y;
    }
    return Array.from({ length: thisYear - first + 1 }, (_, i) => thisYear - i);
  }, [profits, thisYear]);

  const yearOptions = [
    { value: "recent", label: "Last 13 weeks" },
    ...years.map((y) => ({ value: y, label: String(y) })),
  ];
  const lastMonth = year === thisYear ? thisMonth : 11;
  const monthOptions = [
    { value: "all", label: "Whole year" },
    ...MONTHS.slice(0, lastMonth + 1).map((label, m) => ({ value: m, label })),
  ];

  const pickYear = (y) => {
    setYear(y);
    setMonth("all");
  };

  // The 13-week grid: one column per week, the current week last.
  const recent = useMemo(() => {
    if (year !== "recent") return null;
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const mondayOffset = (today.getDay() + 6) % 7;
    const start = today.getTime() - (mondayOffset + (RECENT_WEEKS - 1) * 7) * DAY_MS;
    const weeks = [];
    const keys = [];
    for (let w = 0; w < RECENT_WEEKS; w++) {
      const days = [];
      for (let d = 0; d < 7; d++) {
        const ts = start + (w * 7 + d) * DAY_MS;
        const key = localDay(ts);
        if (key > todayKey) { days.push(null); continue; }
        keys.push(key);
        days.push({
          date: key,
          profit: profits.get(key) ?? 0,
          month: new Date(ts).getDate() <= 7 && d === 0 ? new Date(ts).toLocaleDateString("en-US", { month: "short" }) : null,
        });
      }
      weeks.push(days);
    }
    return { weeks, ...summarize(keys, profits) };
  }, [year, profits, todayKey]);

  // A year's or a month's calendars.
  const calendar = useMemo(() => {
    if (year === "recent") return null;
    const months = month === "all" ? MONTHS.map((_, m) => m) : [month];
    const keys = [];
    const blocks = months.map((m) => ({
      month: m,
      rows: monthWeeks(year, m).map((row) => row.map((d) => {
        if (d == null) return null;
        const key = dayKey(year, m, d);
        const future = key > todayKey;
        if (!future) keys.push(key);
        return { day: d, date: key, profit: profits.get(key) ?? 0, future };
      })),
    }));
    return { blocks, ...summarize(keys, profits) };
  }, [year, month, profits, todayKey]);

  const view = recent || calendar;
  const periodText = year === "recent"
    ? "in the last 13 weeks"
    : month === "all" ? `in ${year}` : `in ${monthName(year, month)}`;

  return (
    <Panel
      theme={theme}
      title="Daily profit"
      aside={
        <div className="flex items-center gap-1.5">
          <Select theme={theme} compact align="right" value={year} onChange={pickYear} options={yearOptions} ariaLabel="Year" />
          {year !== "recent" && (
            <Select theme={theme} compact align="right" value={month} onChange={setMonth} options={monthOptions} ariaLabel="Month" />
          )}
        </div>
      }
    >
      {recent && (
        <div className="flex gap-2">
          <div className="grid grid-rows-[12px_repeat(7,minmax(0,1fr))] gap-1 shrink-0">
            <span />
            {WEEKDAY_LABELS.map((l, i) => (
              <span key={i} className={`flex items-center text-[10px] ${theme.subtext}`}>{l}</span>
            ))}
          </div>
          <div className="flex-1 max-w-[340px] grid grid-flow-col auto-cols-fr grid-rows-[12px_repeat(7,auto)] gap-1">
            {recent.weeks.map((week, w) => (
              <React.Fragment key={w}>
                <span className={`text-[10px] leading-3 whitespace-nowrap ${theme.subtext}`}>{week[0]?.month ?? ""}</span>
                {week.map((d, i) => (d
                  ? <DayCell key={i} theme={theme} date={d.date} profit={d.profit} maxAbs={recent.maxAbs} />
                  : <span key={i} />))}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

      {calendar && month === "all" && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-x-3 gap-y-2.5">
          {calendar.blocks.map((b) => {
            const disabled = year === thisYear && b.month > thisMonth;
            return (
              <button
                key={b.month}
                type="button"
                disabled={disabled}
                onClick={() => setMonth(b.month)}
                aria-label={`Open ${monthName(year, b.month)}`}
                title={disabled ? undefined : `Open ${monthName(year, b.month)}`}
                className={`self-start flex flex-col text-left min-w-0 ${disabled ? "opacity-40 cursor-default" : ""}`}
              >
                <span className={`block mb-1 text-[10px] ${theme.subtext} ${disabled ? "" : theme.textHover}`}>{MONTHS[b.month]}</span>
                <div className="grid grid-cols-7 gap-[2px]">
                  {b.rows.flat().map((d, i) => (d
                    ? <DayCell key={i} small theme={theme} date={d.date} profit={d.profit} maxAbs={calendar.maxAbs} future={d.future} />
                    : <span key={i} />))}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {calendar && month !== "all" && (
        <div className="max-w-[280px]">
          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAY_HEADS.map((l, i) => (
              <span key={i} className={`text-center text-[10px] ${theme.subtext}`}>{l}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {calendar.blocks[0].rows.flat().map((d, i) => (d
              ? <DayCell key={i} theme={theme} date={d.date} profit={d.profit} maxAbs={calendar.maxAbs} future={d.future} label={d.day} />
              : <span key={i} />))}
          </div>
        </div>
      )}

      <p className={`mt-auto pt-4 text-xs ${theme.subtext}`}>
        {view.tradingDays === 0
          ? `No sales ${periodText}.`
          : <>
              Sold on <span className={`font-mono ${theme.textSecondary}`}>{view.tradingDays}</span> {view.tradingDays === 1 ? "day" : "days"} {periodText}
              {year !== "recent" && <>, <span className={`font-mono ${view.total >= 0 ? "text-profit" : "text-loss"}`}>{signed(view.total)}</span> in all</>}
              {view.best && <>, best <span className="font-mono text-profit">{signed(view.best.profit)}</span> on {shortDay(view.best.date)}</>}
            </>}
      </p>
    </Panel>
  );
}
