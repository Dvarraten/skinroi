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
