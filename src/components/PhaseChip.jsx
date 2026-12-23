// Doppler / Gamma Doppler phase as a chip on the item picture (bottom right):
// a small gem in the phase's own two colours and its name in the main one.
// The dark backing is the same in both themes, so the colours stay readable.
// Renders nothing when the item isn't a Doppler or its phase isn't known.
import React from 'react';
import { sellPriceTarget } from '../shared/dopplerPhase';
import { DOPPLER_PHASE_COLORS } from '../themes/themes';

// The chip itself, shared with PatternChip.
export function GemChip({ title, colors, gradient, small = false, className = '', children }) {
  return (
    <span
      title={title}
      className={`inline-flex items-center whitespace-nowrap font-semibold tracking-wide bg-black/70 ${
        small ? 'gap-[3px] text-[9px] leading-none px-1 py-[3px] rounded' : 'gap-1 h-5 px-1.5 text-[10px] rounded-md'
      } ${className}`}
      style={{ color: colors.text }}
    >
      <span
        aria-hidden="true"
        className={`shrink-0 rounded-full ${small ? 'h-1.5 w-1.5' : 'h-2 w-2'}`}
        style={{ background: gradient }}
      />
      {children}
    </span>
  );
}

export default function PhaseChip({ name, paintIndex, phase: given, small = false, className = '' }) {
  const phase = given || sellPriceTarget({ itemName: name, paintIndex }).phase;
  if (!phase) return null;
  const finish = /\bGamma Doppler\b/.test(name || '') ? 'Gamma Doppler' : 'Doppler';
  const colors = DOPPLER_PHASE_COLORS[finish][phase];
  if (!colors) return null;
  return (
    <GemChip
      title={`${finish} ${phase}`}
      colors={colors}
      gradient={`linear-gradient(135deg, ${colors.from} 35%, ${colors.to} 65%)`}
      small={small}
      className={className}
    >
      {phase}
    </GemChip>
  );
}
