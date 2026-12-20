// Crosshair for the Analytics line charts: dashed vertical and horizontal
// lines through the pointer, with the value under it in a pill on the y-axis
// and the hovered date in a pill on the x-axis. Render it inside a Recharts
// chart that has a <Tooltip content={() => null} cursor={false} />, and pass
// the pointer's y from useChartHover.
import React, { useState } from "react";
import {
  useIsTooltipActive, useActiveTooltipCoordinate, useActiveTooltipLabel, usePlotArea, useYAxisInverseScale,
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

export default function ChartCrosshair({ pointerY, line, pill, pillText, formatX = String, formatY = String }) {
  const active = useIsTooltipActive();
  const coord = useActiveTooltipCoordinate();
  const label = useActiveTooltipLabel();
  const area = usePlotArea();
  const invertY = useYAxisInverseScale();
  if (!active || !coord || !area) return null;

  const bottom = area.y + area.height;
  const y = Math.max(area.y, Math.min(pointerY ?? coord.y, bottom));
  const value = invertY ? Number(invertY(y)) : null;

  return (
    <g pointerEvents="none">
      <line x1={coord.x} x2={coord.x} y1={area.y} y2={bottom} stroke={line} strokeDasharray="3 3" />
      <line x1={area.x} x2={area.x + area.width} y1={y} y2={y} stroke={line} strokeDasharray="3 3" />
      {value != null && Number.isFinite(value) && (
        <Pill x={area.x - 2} y={y - PILL_H / 2} text={formatY(value)} fill={pill} color={pillText} align="right" />
      )}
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

// Pointer y inside the chart (for the horizontal line) and the hovered data
// index (for the headline). Spread `bind` on the div that holds the chart and
// pass `onChart` to the chart's onMouseMove / onMouseLeave.
export function useChartHover() {
  const [hover, setHover] = useState({ y: null, index: null });
  return {
    pointerY: hover.y,
    index: hover.index,
    bind: {
      onMouseMove: (e) => {
        const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
        setHover((h) => (h.y === y ? h : { ...h, y }));
      },
      onMouseLeave: () => setHover({ y: null, index: null }),
    },
    onChart: {
      onMouseMove: (state) => {
        const i = state?.activeTooltipIndex ?? state?.activeIndex;
        const index = i == null ? null : Number(i);
        setHover((h) => (h.index === index ? h : { ...h, index }));
      },
      onMouseLeave: () => setHover((h) => ({ ...h, index: null })),
    },
  };
}
