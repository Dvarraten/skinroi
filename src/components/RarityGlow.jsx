// A faint light in the skin's rarity colour behind its picture. Put it first
// in a `relative` box; `strong` is for the large picture in the detail view.
import React from 'react';
import { RARITY_COLORS } from '../themes/themes';
import { useSkinFacts } from '../utils/skinFacts';

export default function RarityGlow({ name, strong = false }) {
  const facts = useSkinFacts(name);
  if (!facts) return null;
  const color = RARITY_COLORS[facts.tier];
  return (
    <span
      aria-hidden="true"
      className="rarity-glow absolute inset-0 rounded-[inherit] pointer-events-none"
      style={{
        '--rarity': color,
        '--glow': strong ? '34%' : '26%',
      }}
    />
  );
}
