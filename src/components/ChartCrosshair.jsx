// Crosshair for the Analytics line charts: dashed vertical and horizontal
// lines through the highlighted data point, with its value in a pill on the
// y-axis and its date in a pill on the x-axis. Render it inside a Recharts
// chart that has a <Tooltip content={() => null} cursor={false} />.
import React, { useState } from "react";
import {
  useIsTooltipActive, useActiveTooltipCoordinate, useActiveTooltipLabel, useActiveTooltipDataPoints,
  usePlotArea, useYAxisScale,
} from "recharts";

const PILL_H = 18;
const CHAR_W = 6.2; // 10px JetBrains Mono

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

  return (
    <g pointerEvents="none">
      <line x1={coord.x} x2={coord.x} y1={area.y} y2={bottom} stroke={line} strokeDasharray="3 3" />
      <line x1={area.x} x2={area.x + area.width} y1={y} y2={y} stroke={line} strokeDasharray="3 3" />
      <g className="chart-amount">
        <Pill x={area.x - 2} y={y - PILL_H / 2} text={formatY(value)} fill={pill} color={pillText} align="right" />
      </g>
      {label != null && (
        <Pill
          x={coord.x}
          y={bottom + 3}
          text={formatX(label)}
          fill={pill}
          color={pillText}
          minX={area.x}
          maxX={area.x + area.width}
        />
      )}
    </g>
  );
}

// The hovered data index, for the panel headline. Pass `onChart` to the
// chart's onMouseMove / onMouseLeave.
export function useChartHover() {
  const [index, setIndex] = useState(null);
  return {
    index,
    onChart: {
      onMouseMove: (state) => {
        const i = state?.activeTooltipIndex ?? state?.activeIndex;
        setIndex(i == null ? null : Number(i));
      },
      onMouseLeave: () => setIndex(null),
    },
  };
}
