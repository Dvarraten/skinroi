// Pieces shared by the panel charts (Analytics, Portfolio): the period
// buttons, the headline number, the empty state and number formatting.
import React, { useState } from "react";

export const PERIODS = [
  { key: "7d", label: "7d", name: "7 days" },
  { key: "30d", label: "30d", name: "30 days" },
  { key: "90d", label: "90d", name: "90 days" },
  { key: "all", label: "All", name: "All time" },
];
export const PERIOD_DAYS = { "7d": 7, "30d": 30, "90d": 90 };

export const money = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const signed = (n) => `${n >= 0 ? "+" : "−"}$${money(Math.abs(n))}`;
// One formatter for all "Nov 21" dates: toLocaleDateString builds a new one on
// every call, which was a noticeable part of drawing a page of cards.
const SHORT_DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
// "2026-11-21" → "Nov 21", read as a local date.
export const shortDay = (d) => {
  const [y, m, day] = String(d).split("-").map(Number);
  return SHORT_DATE.format(new Date(y, m - 1, day));
};
// Axis label: −$75 rather than $-75.
export const axisMoney = (v) => `${v < 0 ? "−" : ""}$${Math.abs(v).toLocaleString("en-US")}`;

// Small 7d / 30d / 90d / All buttons in a panel's title row; `periods` for fewer.
export function PeriodPicker({ theme, value, onChange, label, periods = PERIODS }) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-0.5">
      {periods.map((p) => {
        const on = value === p.key;
        return (
          <button
            key={p.key}
            type="button"
            onClick={() => onChange(p.key)}
            aria-pressed={on}
            title={p.name}
            data-amounts-visible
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
export function Headline({ value, tone, note, compact = false }) {
  return (
    <div className={`flex items-baseline gap-2 ${compact ? "mb-2.5 min-h-[20px]" : "mb-4 min-h-[24px]"}`}>
      <p className={`headline font-mono font-medium tracking-tight leading-none tabular-nums ${compact ? "text-xl" : "text-2xl"} ${tone}`}>{value}</p>
      {note}
    </div>
  );
}

export function ChartEmpty({ theme, children }) {
  return (
    <div className={`h-full flex items-center justify-center px-6 text-center text-xs ${theme.subtext}`}>
      {children}
    </div>
  );
}

// The hovered data index, for the panel headline. Spread `onChart` on the
// chart. Recharts sets `cursor: default` inline on its wrapper, so the pointer
// has to be changed through the chart's own `style`, not on a parent.
export function useChartHover() {
  const [index, setIndex] = useState(null);
  return {
    index,
    onChart: {
      className: "crosshair-chart",
      style: { cursor: index == null ? "default" : "none" },
      onMouseMove: (state) => {
        const i = state?.activeTooltipIndex ?? state?.activeIndex;
        setIndex(i == null ? null : Number(i));
      },
      onMouseLeave: () => setIndex(null),
    },
  };
}
