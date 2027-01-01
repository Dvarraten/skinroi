// The float slider of the public skin pages (public/skin-pages/float-preview.js and .css) for the
// app: one block of colour per wear, narrow wears drawn wider than they are. Change both together.
// For a skin that can have any float from 0 to 1.
import React from 'react';
import { WEAR_BANDS } from '../../shared/skinFacts';

const NARROWEST = 0.12;
const MAX = 1000;
const NAMES = { FN: 'Factory New', MW: 'Minimal Wear', FT: 'Field-Tested', WW: 'Well-Worn', BS: 'Battle-Scarred' };
const COLORS = {
  FN: 'var(--t-profit)',
  MW: 'color-mix(in oklab, var(--t-warn) 50%, var(--t-profit))',
  FT: 'var(--t-warn)',
  WW: 'color-mix(in oklab, var(--t-loss) 50%, var(--t-warn))',
  BS: 'var(--t-loss)',
};
const parts = WEAR_BANDS.map((b) => Math.max(NARROWEST, b.to - b.from));
const whole = parts.reduce((a, b) => a + b, 0);
const BANDS = WEAR_BANDS.map((b, i) => ({
  ...b,
  name: NAMES[b.short],
  start: parts.slice(0, i).reduce((a, p) => a + p, 0) / whole,
  width: parts[i] / whole,
}));

export const wearAt = (float) => [...BANDS].reverse().find((b) => float >= b.from);

// The slider's place (0–1) for a float, and back.
export const placeOf = (float) => {
  const b = wearAt(float);
  return b.start + ((float - b.from) / (b.to - b.from)) * b.width;
};
export const floatAt = (place) => {
  const b = [...BANDS].reverse().find((x) => place >= x.start);
  const exact = b.from + (b.to - b.from) * Math.min(1, (place - b.start) / b.width);
  // 0.38 is Well-Worn already, so Field-Tested stops just before it.
  const last = b === BANDS[BANDS.length - 1];
  return Math.max(0.001, Math.min(Number(exact.toFixed(3)), last ? b.to : Number((b.to - 0.001).toFixed(3))));
};

export default function WearSlider({ theme, value, onChange }) {
  const wear = wearAt(value);
  return (
    <div>
      <p className={`mb-1 text-[13px] tabular-nums ${theme.subtext}`}>
        <span className={`mr-1 text-xl font-semibold ${theme.text}`}>{value.toFixed(3)}</span> {wear.name}
      </p>
      <div className="relative">
        <div aria-hidden="true" className={`relative flex mx-1.5 text-xs font-semibold text-center ${theme.subtext}`}>
          {BANDS.map((b) => (
            <span key={b.short} className={`relative pb-5 ${b.short === wear.short ? theme.text : ''}`} style={{ flex: `0 0 ${b.width * 100}%` }}>
              <span className="wear-block block h-3.5 mx-px my-[9px] rounded-[3px]" style={{ background: COLORS[b.short], opacity: b.short === wear.short ? 1 : 0.4 }} />
              {b.short}
              <span className={`absolute bottom-0 left-0 -translate-x-1/2 text-[11px] font-normal tabular-nums ${theme.subtext}`}>{b.from}</span>
            </span>
          ))}
          <span className="absolute bottom-0 left-full -translate-x-1/2 text-[11px] font-normal">1</span>
        </div>
        <input
          type="range"
          min={0}
          max={MAX}
          value={Math.round(placeOf(value) * MAX)}
          onChange={(e) => onChange(floatAt(Number(e.target.value) / MAX))}
          aria-label="Float"
          aria-valuetext={`${value.toFixed(3)}, ${wear.name}`}
          className={`wear-slider ${theme.text}`}
        />
      </div>
    </div>
  );
}
