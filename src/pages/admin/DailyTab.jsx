// Site Statistics, Daily: every count for each of the last 30 days, with the owner's notes.
import React from "react";
import Panel from "../../components/Panel";
import { fmt } from "../../utils/statsView";
import { shortDay } from "./parts";

const COLUMNS = [
  ["visitors", "Visitors"], ["views", "Page loads"], ["landing", "Landing page"], ["demo", "Demo"], ["guest", "Guest"],
  ["signups", "New accounts"], ["logins", "Sign-ins"], ["active", "Active users"],
];

export default function DailyTab({ theme, view, notes, totals }) {
  // Active users are the same people on several days, so their total isn't a sum.
  const total = (key) => (key === "active" ? totals.active30 : view.daily.reduce((s, d) => s + (d[key] || 0), 0));
  // The day stays in place when the table is scrolled sideways on a phone.
  const first = `sticky left-0 z-10 pl-3 pr-4 text-left whitespace-nowrap ${theme.inset}`;
  const cell = (key, n) => (
    <td key={key} className={`px-3 py-2 text-right align-top font-mono ${key === "visitors" ? "font-medium" : ""} ${n ? theme.text : theme.subtext}`}>{fmt(n)}</td>
  );
  return (
    <Panel theme={theme} title="Last 30 days" bodyClassName="p-0">
      <div className="overflow-x-auto">
        <table className="w-full text-[13px] tabular-nums">
          <thead>
            <tr className={`text-xs ${theme.subtext}`}>
              <th className={`${first} py-2 font-medium`}>Day</th>
              {COLUMNS.map(([key, label]) => <th key={key} className="px-3 py-2 font-medium text-right whitespace-nowrap">{label}</th>)}
            </tr>
          </thead>
          <tbody>
            <tr className={`border-t ${theme.cardBorder}`}>
              <th scope="row" className={`${first} py-2 font-semibold ${theme.text}`}>All 30 days</th>
              {COLUMNS.map(([key]) => cell(key, total(key)))}
            </tr>
            {[...view.daily].reverse().map((d) => (
              <tr key={d.day} className={`border-t ${theme.cardBorder}`}>
                <th scope="row" className={`${first} py-2 font-normal ${theme.textSecondary}`}>
                  {shortDay(d.day)}
                  {notes.filter((n) => n.day === d.day).map((n) => (
                    <span key={n.id} title={n.text} className={`block max-w-[110px] sm:max-w-[240px] truncate text-[11px] ${theme.subtext}`}>{n.text}</span>
                  ))}
                </th>
                {COLUMNS.map(([key]) => cell(key, d[key]))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
