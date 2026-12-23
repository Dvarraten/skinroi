// How good the pattern is, as a chip like the Doppler phase's: "Fade 96.4%" on
// Fade skins, "Blue 43.2%" on Case Hardened and Heat Treated (the playside; the
// other side is on hover). Goes wherever PhaseChip does, no skin has both.
// Renders nothing for other skins, gloves, or when the paint seed isn't known.
import React from 'react';
import { GemChip } from './PhaseChip';
import { useBlueTable } from '../hooks/useBlueTable';
import { patternKind, patternPercent } from '../shared/patternPercent';
import { PATTERN_COLORS } from '../themes/themes';

export default function PatternChip({ name, seed, small = false, className = '' }) {
  const blueTable = useBlueTable(patternKind(name) === 'blue' && seed != null);
  const pattern = patternPercent(name, seed, blueTable);
  if (!pattern) return null;
  const colors = PATTERN_COLORS[pattern.kind];
  return (
    <GemChip
      title={`${pattern.detail}, pattern #${seed}`}
      colors={colors}
      gradient={`linear-gradient(135deg, ${colors.from} 15%, ${colors.via} 50%, ${colors.to} 85%)`}
      small={small}
      className={className}
    >
      {pattern.text}
    </GemChip>
  );
}
