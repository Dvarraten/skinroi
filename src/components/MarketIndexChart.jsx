// "CS2 market" on Analytics: a free stand-in for Pricempire's market cap
// chart. The value is one copy of every skin at the lowest Buff163 ask
// (see api/_lib/market-index.js), so it shows where the market is heading,
// not a market cap in dollars.
import React, { useMemo } from "react";
import { AreaChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { PROFIT_COLOR, LOSS_COLOR } from "../themes/themes";
import { useMarketIndex } from "../hooks/useMarketIndex";
import { marketRows, marketChange, compactUsd } from "../utils/marketIndex";

const WINDOWS = [
  { days: 1, label: "24h" },
  { days: 7, label: "7d" },
  { days: 30, label: "30d" },
  { days: 90, label: "90d" },
];

const shortDay = (d) => {
  const [y, m, day] = String(d).split("-").map(Number);
  return new Date(y, m - 1, day).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};
const fullUsd = (v) => `$${Number(v).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

function Change({ theme, label, change }) {
  const up = change && change.pct >= 0;
  return (
    <div className="text-right">
      <p className={`text-[11px] ${theme.subtext}`}>{label}</p>
      <p
        className={`mt-0.5 text-[13px] font-mono font-medium ${change ? (up ? "text-profit" : "text-loss") : theme.subtext}`}
        title={change?.approx ? "Estimated from Steam's average prices" : undefined}
      >
        {change ? `${change.approx ? "≈" : ""}${up ? "+" : "−"}${Math.abs(change.pct).toFixed(2)}%` : "—"}
      </p>
    </div>
  );
}

export default function MarketIndexChart({ theme, period, tooltipStyle }) {
  const data = useMarketIndex();
  const days = period === "7d" ? 7 : period === "30d" ? 30 : null;
  const rows = useMemo(() => marketRows(data?.rows || [], days), [data, days]);

  if (data === false) return null;

  const last = data?.rows?.[data.rows.length - 1];
  const first = rows.find((r) => (r.v ?? r.est) != null);
  const lastV = rows.length ? rows[rows.length - 1].v ?? rows[rows.length - 1].est : null;
  const color = first && lastV != null && lastV < (first.v ?? first.est) ? LOSS_COLOR : PROFIT_COLOR;
  const hasEst = rows.some((r) => r.est != null);
  // On day one there is a single measured point: mark it so it shows.
  const oneReal = rows.filter((r) => r.v != null).length === 1;

  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 mb-3">
        <div>
          <h2 className={`text-sm font-semibold ${theme.text}`}>CS2 market</h2>
          <p className={`mt-1 font-mono font-medium tracking-tight leading-none text-2xl ${theme.text}`}>
            {last ? fullUsd(last.v) : <span className={theme.subtext}>…</span>}
          </p>
        </div>
        <div className="flex w-full sm:w-auto justify-between sm:justify-end gap-5">
          {WINDOWS.map((w) => (
            <Change key={w.days} theme={theme} label={w.label} change={data ? marketChange(data, w.days) : null} />
          ))}
        </div>
      </div>

      <div className="h-56">
        {rows.length < 2 ? (
          <div className={`h-full flex items-center justify-center text-sm rounded-xl border border-dashed ${theme.cardBorder} ${theme.subtext}`}>
            {data ? "The market curve fills in from today." : "Loading market data…"}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={rows} margin={{ top: 6, right: 4, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="marketGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.16} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={theme.chartGrid} vertical={false} />
              <XAxis dataKey="d" tickFormatter={shortDay} tick={{ fill: theme.chartAxis, fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={40} />
              <YAxis
                domain={[(min) => min * 0.98, (max) => max * 1.02]}
                tick={{ fill: theme.chartAxis, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={compactUsd}
                width={56}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                labelStyle={{ color: theme.chartAxis, fontSize: 12 }}
                labelFormatter={shortDay}
                formatter={(v, name) => [fullUsd(v), name]}
              />
              <Line type="monotone" dataKey="est" name="Estimate" stroke={color} strokeOpacity={0.6} strokeWidth={1.5} strokeDasharray="4 4" dot={false} activeDot={false} connectNulls isAnimationActive={false} />
              <Area type="monotone" dataKey="v" name="Market" stroke={color} strokeWidth={1.75} fill="url(#marketGrad)" dot={oneReal ? { r: 3, fill: color, strokeWidth: 0 } : false} activeDot={{ r: 4, fill: color }} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
      <p className={`mt-2 text-xs ${theme.subtext}`}>
        One of every skin at the lowest Buff163 price (no stickers or items under $0.50). It follows the market, but isn't a market cap.
        {hasEst && " The dashed part is estimated from Steam's average prices."}
      </p>
    </section>
  );
}
