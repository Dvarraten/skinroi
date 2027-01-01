// The graph itself, in its own file since it brings Recharts (see DealTrend.jsx).
import React from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const line = { type: "linear", strokeWidth: 2, dot: false, isAnimationActive: false };

// `dealPrice`: bought and sold on the same market, so there is one line and the deal is a level on it.
export default function DealTrendChart({ theme, rows, colors, ticks, dealPrice, hovered, formatDay, formatPrice, onChart }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={rows} margin={{ top: 6, right: 6, bottom: 0, left: 0 }} {...onChart}>
        <CartesianGrid stroke={theme.chartGrid} vertical={false} />
        <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} ticks={ticks} height={22} tickFormatter={formatDay} tick={{ fill: theme.chartAxis, fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={40} />
        <YAxis domain={["auto", "auto"]} tickCount={4} tickFormatter={formatPrice} tick={{ fill: theme.chartAxis, fontSize: 11 }} axisLine={false} tickLine={false} width={60} />
        <Tooltip content={() => null} cursor={false} isAnimationActive={false} />
        {hovered && <ReferenceLine x={hovered.t} stroke={theme.chartCrosshair} strokeDasharray="3 3" />}
        {dealPrice != null && <ReferenceLine y={dealPrice} ifOverflow="extendDomain" stroke={colors.buy} strokeWidth={2} strokeDasharray="5 4" />}
        <Line {...line} dataKey="sell" stroke={colors.sell} activeDot={{ r: 4, fill: colors.sell, strokeWidth: 0 }} />
        {dealPrice == null && <Line {...line} dataKey="buy" stroke={colors.buy} activeDot={{ r: 4, fill: colors.buy, strokeWidth: 0 }} />}
      </LineChart>
    </ResponsiveContainer>
  );
}
