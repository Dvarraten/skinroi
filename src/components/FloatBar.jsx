// Where a copy's float sits on the 0–1 scale, FN to BS. The part the skin can
// have is stronger than the rest, and the tick is this copy. `labels` adds the
// wear names under it (detail view).
import React from 'react';
import { useSkinFacts, WEAR_BANDS } from '../utils/skinFacts';

const pct = (v) => `${Math.min(100, Math.max(0, v * 100))}%`;

export default function FloatBar({ name, value, theme, labels = false, className = '' }) {
  const facts = useSkinFacts(name);
  if (typeof value !== 'number') return null;
  const min = facts?.minFloat ?? 0;
  const max = facts?.maxFloat ?? 1;
  const range = facts?.minFloat != null ? `This skin goes from ${min} to ${max}` : '';
  return (
    <div className={`${theme.text} ${className}`} title={[`Float ${value}`, range].filter(Boolean).join('. ')}>
      <div aria-hidden="true" className={`relative ${labels ? 'h-1.5' : 'h-[3px]'}`}>
        <div className="absolute inset-0 flex gap-px">
          {WEAR_BANDS.map((b) => {
            // The skin's own range inside this band.
            const from = Math.max(b.from, min);
            const to = Math.min(b.to, max);
            const size = b.to - b.from;
            return (
              <span key={b.short} className="relative h-full rounded-[1px] overflow-hidden" style={{ flex: `${size} 0 0` }}>
                <span className="absolute inset-0 bg-current opacity-10" />
                {to > from && (
                  <span
                    className="absolute inset-y-0 bg-current opacity-25"
                    style={{ left: pct((from - b.from) / size), width: pct((to - from) / size) }}
                  />
                )}
              </span>
            );
          })}
        </div>
        <span
          className={`absolute -translate-x-1/2 rounded-full bg-current ${labels ? '-top-1 h-3.5 w-[3px]' : '-top-[2px] h-[7px] w-[2px]'}`}
          style={{ left: pct(value) }}
        />
      </div>
      {labels && (
        <div aria-hidden="true" className={`relative h-4 mt-1.5 text-[10px] ${theme.subtext}`}>
          {WEAR_BANDS.map((b) => (
            <span key={b.short} className="absolute -translate-x-1/2" style={{ left: pct((b.from + b.to) / 2) }}>{b.short}</span>
          ))}
        </div>
      )}
    </div>
  );
}
