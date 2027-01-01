// Opened under a Snipes row: the price on the market it is bought on and on the one
// it is sold on, as two lines in one graph. Shows if the deal is a dip or if the sell
// price is on its way down.
import React, { Suspense, useMemo, useState } from "react";
import { useDealTrend } from "../hooks/useDealTrend";
import { SAP_CHART_COLORS } from "../themes/themes";
import { dayTicks, trendChange, trendRows } from "../utils/dealTrend";
import { lazyPage } from "../utils/lazyPage";
import { ChartEmpty, PERIODS, PERIOD_DAYS, PeriodPicker, useChartHover } from "./chartParts";
import { marketIcon } from "./PlatformBadge";

const DealTrendChart = lazyPage(() => import("./DealTrendChart"));

const PERIODS_SHOWN = PERIODS.filter((p) => PERIOD_DAYS[p.key]);
const COLORS = { buy: SAP_CHART_COLORS[1], sell: SAP_CHART_COLORS[2] };
const DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const DATE_TIME = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const formatDay = (t) => DATE.format(new Date(t));
const percent = (v) => `${v < 0 ? "−" : "+"}${Math.abs(v * 100).toFixed(1)}%`;

// `labels`: market id → name. `locked`: the demo's real deals, where a lookup needs an account.
export default function DealTrend({ id, deal, theme, symbol, rate, labels, locked, onLogin }) {
  return (
    <div id={id} className="px-3 pb-3.5 pt-1">
      {locked ? (
        <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 text-xs ${theme.subtext}`}>
          <span>See how the price has moved on {labels[deal.market]} and {labels[deal.refMarket]}.</span>
          <button type="button" onClick={onLogin} className={`font-medium underline underline-offset-4 decoration-zinc-500/50 ${theme.text}`}>
            Sign in to see the price trend
          </button>
        </div>
      ) : (
        <Trend deal={deal} theme={theme} symbol={symbol} rate={rate} labels={labels} />
      )}
    </div>
  );
}

function Trend({ deal, theme, symbol, rate, labels }) {
  const [period, setPeriod] = useState("30d");
  const days = PERIOD_DAYS[period];
  // 7 days are the end of the 30, so picking them costs no lookup.
  const { trend, error, loading } = useDealTrend(deal, Math.max(days, 30));
  const { index, onChart } = useChartHover();
  const { market: buy, refMarket: sell } = deal;
  const rows = useMemo(() => trendRows(trend, { buy, sell, days, rate }), [trend, buy, sell, days, rate]);
  const hovered = index == null ? null : rows[index] || null;
  const money = (v) => `${symbol}${v.toFixed(2)}`;
  // A cheap listing sold again where it was bought: one market, so one line, and the
  // listing's own price as a level on it.
  const dealPrice = buy === sell ? deal.priceUsd * rate : null;
  const shown = rows.flatMap((r) => [r.buy, r.sell]).concat(dealPrice).filter((v) => v != null);
  const ticks = useMemo(() => dayTicks(rows, days), [rows, days]);
  const decimals = Math.max(...shown) - Math.min(...shown) < 8 ? 2 : 0;
  const axisPrice = (v) => `${symbol}${v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;

  const lines = [["buy", dealPrice == null ? "Buy" : "This listing", buy], ["sell", "Sell", sell]].map(([key, role, market]) => {
    const level = key === "buy" ? dealPrice : null;
    return { key, role, level, label: labels[market] || market, icon: marketIcon(market), now: level == null ? trendChange(rows, key) : null };
  });
  const summary = lines.map((l) => (l.level != null ? `this listing ${money(l.level)}` : l.now ? `${l.label} ${money(l.now.last)}, ${percent(l.now.change)}` : `${l.label} no prices`)).join("; ");

  return (
    <>
      <div className="flex flex-wrap items-start gap-x-6 gap-y-2 mb-2">
        {lines.map((l) => {
          const value = l.level ?? (hovered ? hovered[l.key] : l.now?.last);
          return (
            <div key={l.key} className="min-w-[128px]">
              <p className={`flex items-center gap-1.5 text-[11px] leading-4 ${theme.subtext}`}>
                <span className="w-3 h-0.5 rounded-full shrink-0" style={{ backgroundColor: COLORS[l.key] }} aria-hidden="true" />
                <img src={l.icon} alt="" className="w-3.5 h-3.5 rounded-sm object-contain shrink-0" />
                {l.role} · {l.label}
              </p>
              <p className="mt-0.5 flex items-baseline gap-1.5 text-[13px] font-mono leading-5">
                <span className={theme.text}>{value != null ? money(value) : "—"}</span>
                {!hovered && l.now && (
                  <span data-amounts-visible className={`text-[11px] ${l.now.change < 0 ? "text-loss" : "text-profit"}`}>{percent(l.now.change)}</span>
                )}
              </p>
            </div>
          );
        })}
        <div className="ml-auto flex items-center gap-2">
          <span className={`text-[11px] ${theme.subtext}`}>{hovered ? DATE_TIME.format(new Date(hovered.t)) : "Lowest listing"}</span>
          <PeriodPicker theme={theme} label="Price trend period" periods={PERIODS_SHOWN} value={period} onChange={setPeriod} />
        </div>
      </div>
      <div
        role="img"
        aria-label={`Price trend, ${days} days: ${summary}`}
        aria-busy={loading}
        className={`h-[180px] chart-amount transition-opacity ${loading && rows.length ? "opacity-50" : ""}`}
      >
        {rows.length > 1 ? (
          <Suspense fallback={<ChartEmpty theme={theme}>Loading prices…</ChartEmpty>}>
            <DealTrendChart theme={theme} rows={rows} colors={COLORS} ticks={ticks} dealPrice={dealPrice} hovered={hovered} formatDay={formatDay} formatPrice={axisPrice} onChart={onChart} />
          </Suspense>
        ) : (
          <ChartEmpty theme={theme}>{loading ? "Loading prices…" : error || "No saved prices for this item yet."}</ChartEmpty>
        )}
      </div>
    </>
  );
}
