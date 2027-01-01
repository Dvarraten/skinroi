// The Overview panel on Portfolio: profit, ROI, bought and sold for a period,
// each drawn as well as written. Profit is a bar per day, ROI the running
// return through the period, and bought / sold two bars on one scale so they
// can be compared at a glance. Users who record deposits or withdrawals also
// get their cash balance, as a line through the period. Hovering a chart shows that day's number.
import React, { useMemo, useState } from "react";
import { PROFIT_COLOR, LOSS_COLOR } from "../themes/themes";
import { periodOverview } from "../utils/portfolioStats";
import { balanceAtSteps, hasBalance } from "../utils/balance";
import { money, signed, shortDay } from "./chartParts";
import { balanceText } from "./BalancePanel";
import { Bone } from "./Skeleton";

const percent = (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(1)}%`;
const toneOf = (n, theme) => (n > 0 ? "text-profit" : n < 0 ? "text-loss" : theme.text);
const dayRange = (s) => (s.from === s.to ? shortDay(s.to) : `${shortDay(s.from)} – ${shortDay(s.to)}`);

// Which step the pointer is over. The whole chart area is the target, so thin
// bars and days without a sale are easy to hit.
export function useStepHover(count) {
  const [index, setIndex] = useState(null);
  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - box.left) / box.width) * count);
    setIndex(Math.max(0, Math.min(count - 1, i)));
  };
  return {
    // The period can change under a still pointer; ignore a step that's gone.
    index: index != null && index < count ? index : null,
    on: { onPointerMove: pick, onPointerDown: pick, onPointerLeave: () => setIndex(null), onPointerCancel: () => setIndex(null) },
  };
}

// Label (with the hovered date beside it), number, chart.
function ChartFigure({ theme, label, note, value, tone, children }) {
  return (
    <div className="min-w-0 flex flex-col">
      <div className={`flex items-baseline justify-between gap-2 text-xs leading-4 whitespace-nowrap ${theme.subtext}`}>
        <span>{label}</span>
        {note && <span className="text-[11px] truncate">{note}</span>}
      </div>
      <p className={`mt-1 text-xl leading-6 font-mono font-medium tracking-tight tabular-nums truncate ${tone}`}>{value}</p>
      <div className="mt-2 flex-1 min-h-[56px] max-h-[72px]">{children}</div>
    </div>
  );
}

// One bar per step around a zero line that sits where the data needs it: at
// the bottom when every day made money.
export function ProfitBars({ theme, steps, hover, label }) {
  const up = Math.max(0, ...steps.map((s) => s.profit));
  const down = Math.max(0, ...steps.map((s) => -s.profit));
  const range = up + down || 1;
  const zero = up + down === 0 ? 100 : (up / range) * 100;
  return (
    <div role="img" aria-label={label} className="relative h-full cursor-crosshair touch-pan-y" {...hover.on}>
      <div className="absolute inset-x-0 h-px" style={{ top: `calc(${zero}% - ${zero / 100}px)`, backgroundColor: theme.chartMuted }} />
      <div className="absolute inset-0 flex">
        {steps.map((s, i) => {
          const h = (Math.abs(s.profit) / range) * 100;
          return (
            <div key={s.to} className="relative flex-1">
              {s.profit !== 0 && (
                <div
                  className={`absolute left-1/2 -translate-x-1/2 max-w-[14px] min-h-[2px] transition-opacity ${s.profit > 0 ? "rounded-t-[3px]" : "rounded-b-[3px]"}`}
                  style={{
                    width: "calc(100% - 2px)",
                    height: `${h}%`,
                    ...(s.profit > 0 ? { bottom: `${100 - zero}%` } : { top: `${zero}%` }),
                    backgroundColor: s.profit > 0 ? PROFIT_COLOR : LOSS_COLOR,
                    opacity: hover.index == null || hover.index === i ? 1 : 0.35,
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// The period's return as it built up, sale by sale, ending at the number
// above. Dashed line = zero, drawn when the return has been below it.
function RoiLine({ theme, steps, hover, label }) {
  const points = steps
    .map((s, i) => ({ i, roi: s.runningRoi }))
    .filter((p) => p.roi != null);
  const x = (i) => ((i + 0.5) / steps.length) * 100;
  const low = Math.min(0, ...points.map((p) => p.roi));
  const high = Math.max(0, ...points.map((p) => p.roi));
  // Air at the ends keeps the line and its dot inside the box; with no loss the
  // zero line sits at the very bottom, level with the one under the bars.
  const floor = low < 0 ? 94 : 99;
  const y = (roi) => (high === low ? floor : floor - ((roi - low) / (high - low)) * (floor - 6));
  const mark = points.length === 0 ? null
    : (hover.index != null && points.find((p) => p.i === hover.index)) || points[points.length - 1];
  const path = points.map((p, n) => `${n ? "L" : "M"}${x(p.i)},${y(p.roi)}`).join("");
  return (
    <div role="img" aria-label={label} className="relative h-full cursor-crosshair touch-pan-y" {...hover.on}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full overflow-visible" aria-hidden="true">
        <line x1="0" x2="100" y1={y(0)} y2={y(0)} stroke={theme.chartMuted} strokeDasharray={low < 0 ? "3 3" : undefined} vectorEffect="non-scaling-stroke" />
        {points.length > 1 && (
          <>
            <path d={`${path}L${x(points[points.length - 1].i)},${y(0)}L${x(points[0].i)},${y(0)}Z`} fill={theme.chartLine} opacity={0.08} />
            <path d={path} fill="none" stroke={theme.chartLine} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </>
        )}
      </svg>
      {mark && (
        <span
          className="absolute w-2 h-2 -ml-1 -mt-1 rounded-full"
          style={{ left: `${x(mark.i)}%`, top: `${y(mark.roi)}%`, backgroundColor: theme.chartLine }}
        />
      )}
    </div>
  );
}

// Bought or sold: the bar's length is its share of the larger of the two.
function AmountRow({ theme, label, value, max, color }) {
  const share = max > 0 ? Math.max(0, value / max) * 100 : 0;
  return (
    <div className="contents">
      <dt className={`text-xs ${theme.subtext}`}>{label}</dt>
      <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: theme.chartGrid }} aria-hidden="true">
        <div
          className="h-full rounded-full transition-transform duration-200 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(${share > 0 ? share - 100 : -101}%)`, backgroundColor: color }}
        />
      </div>
      <dd className={`text-sm leading-5 font-mono font-medium tracking-tight tabular-nums text-right ${theme.text}`}>${money(value)}</dd>
    </div>
  );
}

// The cash balance: a thin line in the bars' column, number on the right. With
// a step hovered, its day takes the label's place.
function BalanceRow({ theme, steps, values }) {
  const hover = useStepHover(values.length);
  const at = hover.index ?? values.length - 1;
  const low = Math.min(...values);
  const high = Math.max(...values);
  const x = (i) => ((i + 0.5) / values.length) * 100;
  const y = (v) => (high === low ? 50 : 90 - ((v - low) / (high - low)) * 80);
  return (
    <div className="contents">
      <dt className={`text-xs whitespace-nowrap ${theme.subtext}`}>{hover.index != null ? shortDay(steps[at].to) : "Balance"}</dt>
      <div role="img" aria-label="Balance through the period" className="relative h-5 cursor-crosshair touch-pan-y" {...hover.on}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full overflow-visible" aria-hidden="true">
          <path d={values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("")} fill="none" stroke={theme.chartLine} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute w-1.5 h-1.5 -ml-[3px] -mt-[3px] rounded-full" style={{ left: `${x(at)}%`, top: `${y(values[at])}%`, backgroundColor: theme.chartLine }} />
      </div>
      <dd className={`text-sm leading-5 font-mono font-medium tracking-tight tabular-nums text-right ${theme.text}`}>{balanceText(values[at])}</dd>
    </div>
  );
}

export default function OverviewFigures({ theme, items = [], days = null, balanceAdjust = null, loading = false }) {
  const o = useMemo(() => periodOverview(items, days), [items, days]);
  const balance = useMemo(
    () => (hasBalance(items, balanceAdjust) ? balanceAtSteps(items, o.steps, balanceAdjust) : null),
    [items, o.steps, balanceAdjust],
  );
  const profitHover = useStepHover(o.steps.length);
  const roiHover = useStepHover(o.steps.length);

  if (loading) {
    return (
      <div className="motion-safe:animate-pulse flex-1 flex flex-col gap-4">
        <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-6">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-3">
              <Bone theme={theme} className="h-6 w-24" />
              <Bone theme={theme} className="h-16 w-full" />
            </div>
          ))}
        </div>
        <Bone theme={theme} className="h-3 w-full" />
        <Bone theme={theme} className="h-3 w-full" />
      </div>
    );
  }

  const day = profitHover.index != null ? o.steps[profitHover.index] : null;
  const until = roiHover.index != null && o.steps[roiHover.index].runningRoi != null ? o.steps[roiHover.index] : null;
  const profit = day ? day.profit : o.profit;
  const roi = until ? until.runningRoi : o.roi;
  const max = Math.max(o.invested, o.soldFor);

  return (
    <div className="flex-1 flex flex-col justify-between gap-4">
      <div className="flex-1 grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-6">
        <ChartFigure
          theme={theme} label="Profit" note={day && dayRange(day)}
          value={profit === 0 ? "$0.00" : signed(profit)} tone={toneOf(profit, theme)}
        >
          <ProfitBars theme={theme} steps={o.steps} hover={profitHover} label="Profit through the period" />
        </ChartFigure>
        <ChartFigure
          theme={theme} label="ROI" note={until && shortDay(until.to)}
          value={percent(roi)} tone={toneOf(roi, theme)}
        >
          <RoiLine theme={theme} steps={o.steps} hover={roiHover} label="Return through the period" />
        </ChartFigure>
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
        <AmountRow theme={theme} label="Bought" value={o.invested} max={max} color={theme.chartAxis} />
        <AmountRow theme={theme} label="Sold" value={o.soldFor} max={max} color={theme.chartLine} />
        {balance && <BalanceRow theme={theme} steps={o.steps} values={balance} />}
      </dl>
    </div>
  );
}
