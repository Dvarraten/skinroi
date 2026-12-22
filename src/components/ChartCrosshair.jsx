// Crosshair for the Analytics line charts: dashed vertical and horizontal
// lines through the highlighted data point, with its value in a pill on the
// y-axis and its date in a pill on the x-axis. It replaces the mouse pointer:
// useChartHover hides the system one while a point is highlighted, and the
// solid cross here sits on that point instead. Render it inside a Recharts
// chart that has a <Tooltip content={() => null} cursor={false} />.
import React, { useState } from "react";
import {
  useIsTooltipActive, useActiveTooltipCoordinate, useActiveTooltipLabel, useActiveTooltipDataPoints,
  usePlotArea, useYAxisScale, ZIndexLayer,
} from "recharts";

const PILL_H = 18;
const CHAR_W = 6.2; // 10px JetBrains Mono
// The solid cross: arms from just outside the point's dot (r 4).
const ARM_FROM = 6;
const ARM_TO = 13;
// Above Recharts' axis labels (2000), so those don't show through the pills.
const PILL_Z = 2100;

function Pill({ x, y, text, fill, color, align = "center", minX = 0, maxX = Infinity }) {
  const w = Math.round(text.length * CHAR_W + 16);
  let left = align === "right" ? x - w : x - w / 2;
  left = Math.max(minX, Math.min(left, maxX - w));
  return (
    <g>
      <rect x={left} y={y} width={w} height={PILL_H} rx={4} fill={fill} />
      <text
        x={left + w / 2}
        y={y + PILL_H / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fill={color}
        fontSize={10}
        fontWeight={600}
        fontFamily="JetBrains Mono, monospace"
      >
        {text}
      </text>
    </g>
  );
}

export default function ChartCrosshair({ dataKey, line, pill, pillText, formatX = String, formatY = String }) {
  const active = useIsTooltipActive();
  const coord = useActiveTooltipCoordinate();
  const label = useActiveTooltipLabel();
  const points = useActiveTooltipDataPoints();
  const area = usePlotArea();
  const scaleY = useYAxisScale();
  if (!active || !coord || !area || !scaleY) return null;

  const value = Number(points?.[0]?.[dataKey]);
  const py = Number.isFinite(value) ? scaleY(value) : undefined;
  if (py == null || !Number.isFinite(py)) return null;
  const bottom = area.y + area.height;
  const y = Math.max(area.y, Math.min(py, bottom));

  const x = coord.x;
  const arms = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => `M${x + dx * ARM_FROM} ${y + dy * ARM_FROM}L${x + dx * ARM_TO} ${y + dy * ARM_TO}`)
    .join("");

  return (
    <g pointerEvents="none">
      <line x1={x} x2={x} y1={area.y} y2={bottom} stroke={line} strokeDasharray="3 3" />
      <line x1={area.x} x2={area.x + area.width} y1={y} y2={y} stroke={line} strokeDasharray="3 3" />
      <path className="chart-cross" d={arms} stroke={pill} strokeWidth={1.75} strokeLinecap="round" fill="none" />
      <ZIndexLayer zIndex={PILL_Z}>
        <g className="chart-amount" pointerEvents="none">
          <Pill x={area.x - 2} y={y - PILL_H / 2} text={formatY(value)} fill={pill} color={pillText} align="right" />
        </g>
        {label != null && (
          <g pointerEvents="none">
            <Pill
              x={x}
              y={bottom + 3}
              text={formatX(label)}
              fill={pill}
              color={pillText}
              minX={area.x}
              maxX={area.x + area.width + 10}
            />
          </g>
        )}
      </ZIndexLayer>
    </g>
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
