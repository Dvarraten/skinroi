// The line chart in Portfolio's "Inventory" panel. Its own file because
// Recharts is a third of the site's code: PortfolioHero loads it after the page
// itself, so the items don't wait for it.
import React from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import ChartCrosshair from "./ChartCrosshair";
import { axisMoney, money, shortDay } from "./chartParts";

export default function InventoryValueChart({ theme, rows, onChart }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={rows} margin={{ top: 6, right: 4, bottom: 0, left: 0 }} {...onChart}>
        <defs>
          <linearGradient id="heroGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={theme.chartLine} stopOpacity={0.12} />
            <stop offset="100%" stopColor={theme.chartLine} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={theme.chartGrid} vertical={false} />
        <XAxis dataKey="d" tickFormatter={shortDay} tick={{ fill: theme.chartAxis, fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={32} />
        <YAxis tick={{ fill: theme.chartAxis, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={axisMoney} width={60} />
        <Tooltip content={() => null} cursor={false} isAnimationActive={false} />
        <Area
          type="linear"
          dataKey="shown"
          stroke={theme.chartLine}
          strokeWidth={1.75}
          fill="url(#heroGrad)"
          dot={false}
          activeDot={{ r: 4, fill: theme.chartLine, strokeWidth: 0 }}
          isAnimationActive={false}
        />
        <ChartCrosshair
          dataKey="shown"
          line={theme.chartCrosshair}
          pill={theme.chartLine}
          pillText={theme.chartPillText}
          formatX={shortDay}
          formatY={(v) => `$${money(v)}`}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
