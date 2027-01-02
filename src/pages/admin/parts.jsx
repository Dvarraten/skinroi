// Pieces shared by the tabs of Site Statistics.
import React from "react";
import { ChevronRight } from "lucide-react";
import { Bone } from "../../components/Skeleton";
import { fmt, percentOf } from "../../utils/statsView";

// "2026-12-25" → "Dec 25". The days are counted in UTC.
export const shortDay = (d) => {
  const [y, m, day] = String(d).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
};

export function Aside({ theme, children }) {
  return <span className={`pr-1.5 text-xs ${theme.subtext}`}>{children}</span>;
}

export function SeeAll({ theme, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`tap-y relative inline-flex items-center gap-0.5 h-7 pl-2 pr-1 rounded-md text-xs font-medium ${theme.subtext} ${theme.textHover} ${theme.itemHoverBg}`}
    >
      {label} <ChevronRight size={14} aria-hidden="true" />
    </button>
  );
}

export function Bar({ theme, share }) {
  return (
    <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: theme.chartGrid }} aria-hidden="true">
      <div className="h-full rounded-full" style={{ width: `${share > 0 ? Math.max(1, share) : 0}%`, backgroundColor: theme.chartLine }} />
    </div>
  );
}

// Saves something on the page; resolves to the answer, or throws with the error text.
export async function postStats(body) {
  const r = await fetch("/api/auth/me?stats=1", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(json.error || `HTTP ${r.status}`);
  return json;
}

// A figure that draws itself in the chart below. children: the line under the number.
export function FigureButton({ theme, label, value, on, onClick, className = "", children }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`min-w-0 px-3 py-2.5 rounded-lg text-left ${on ? theme.rowActive : theme.row} ${className}`}
    >
      <span className={`block text-xs font-medium ${on ? theme.text : theme.subtext}`}>{label}</span>
      <span className={`block mt-1 text-2xl leading-7 font-mono font-medium tracking-tight tabular-nums ${theme.text}`}>{fmt(value)}</span>
      <span className={`block mt-1 text-xs whitespace-nowrap ${theme.subtext}`}>{children}</span>
    </button>
  );
}

// The box that follows the pointer in a chart.
export function ChartBox({ theme, children }) {
  return (
    <div
      className={`max-w-[240px] px-3 py-2 rounded-lg border text-xs ${theme.text}`}
      style={{ backgroundColor: theme.chartTooltipBg, borderColor: theme.chartTooltipBorder }}
    >
      {children}
    </div>
  );
}

// A name, its number and share of `total`, and the share as a bar.
// rows: [{ key, label, value }]
export function ShareList({ theme, rows, total, empty = "Nothing yet" }) {
  if (!total) return <Empty theme={theme}>{empty}</Empty>;
  return (
    <ul className="space-y-3.5">
      {rows.map((r) => {
        const share = percentOf(r.value, total);
        return (
          <li key={r.key}>
            <div className="mb-1.5 flex items-baseline gap-3 text-[13px]">
              <span className={`min-w-0 truncate ${theme.textSecondary}`}>{r.label}</span>
              <span className={`ml-auto font-mono font-medium tabular-nums ${theme.text}`}>{fmt(r.value)}</span>
              <span className={`w-9 shrink-0 text-right font-mono text-xs tabular-nums ${theme.subtext}`}>{r.value > 0 && share === 0 ? "<1" : share}%</span>
            </div>
            <Bar theme={theme} share={(r.value / total) * 100} />
          </li>
        );
      })}
    </ul>
  );
}

export function Empty({ theme, children }) {
  return <p className={`py-2 text-[13px] ${theme.subtext}`}>{children}</p>;
}

export function RowsLoading({ theme, rows = 5 }) {
  return (
    <div role="status" aria-label="Loading" className="motion-safe:animate-pulse space-y-5 py-1">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="space-y-2.5">
          <div className="flex justify-between"><Bone theme={theme} className="h-3 w-32" /><Bone theme={theme} className="h-3 w-12" /></div>
          <Bone theme={theme} className="h-1.5 w-full" />
        </div>
      ))}
    </div>
  );
}
