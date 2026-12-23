// Data status popover (sidebar): one row per data source with its logo, how
// fresh it is and, when something is wrong, what to do about it. The rows and
// states come from utils/freshness.js.
import React from "react";
import { Puzzle, RefreshCw, Wallet } from "lucide-react";
import Panel from "./Panel";
import { PLATFORM_CONFIG } from "./PlatformBadge";
import { PROFIT_COLOR, WARN_COLOR, LOSS_COLOR } from "../themes/themes";

const STATE_COLOR = { ok: PROFIT_COLOR, warn: WARN_COLOR, bad: LOSS_COLOR };
const ROW_ICON = { extension: Puzzle, sync: RefreshCw, save: Wallet };

export const statusColor = (theme, state) => STATE_COLOR[state] || theme.chartAxis;

function SourceIcon({ theme, id }) {
  const logo = PLATFORM_CONFIG[id]?.icon;
  // YouPin's logo is white line art, like Steam's: flip it on Light's surfaces.
  if (logo) return <img src={logo} alt="" className={`w-4 h-4 rounded-sm object-contain ${id === "youpin" ? theme.iconOnSurface : ""}`} />;
  const Icon = ROW_ICON[id];
  return Icon ? <Icon size={16} strokeWidth={1.75} className={theme.subtext} /> : null;
}

export default function DataStatus({ theme, freshness, className = "" }) {
  const issues = freshness.rows.filter((r) => r.state === "warn" || r.state === "bad").length;
  return (
    <Panel
      theme={theme}
      title="Data status"
      aria-label="Data status"
      className={className}
      bodyClassName="py-1.5"
      aside={
        <span className={`pr-1.5 text-[11px] ${theme.subtext}`}>
          {issues ? `${issues} need${issues === 1 ? "s" : ""} attention` : "All live"}
        </span>
      }
    >
      <ul>
        {freshness.rows.map((r) => (
          <li key={r.id} className="flex items-start gap-2.5 px-3 py-2">
            <span className="shrink-0 flex w-4 h-5 items-center justify-center"><SourceIcon theme={theme} id={r.id} /></span>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between gap-3 leading-5">
                <span className={`text-[13px] whitespace-nowrap ${theme.text}`}>{r.label}</span>
                <span className={`text-xs text-right ${r.state === "ok" || r.state === "unknown" ? theme.subtext : theme.text}`}>{r.text}</span>
              </div>
              {r.detail && <p className={`text-[11px] leading-snug break-words ${theme.subtext}`}>{r.detail}</p>}
            </div>
            <span className="shrink-0 flex h-5 items-center">
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: statusColor(theme, r.state) }} />
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
