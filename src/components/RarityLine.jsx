// A thin line in the skin's rarity colour along the bottom of its picture. Put
// it first in a `relative` box with rounded corners.
import React from 'react';
import { RARITY_COLORS } from '../themes/themes';
import { useSkinFacts } from '../utils/skinFacts';

export default function RarityLine({ name }) {
  const facts = useSkinFacts(name);
  if (!facts) return null;
  return (
    <span
      aria-hidden="true"
      className="rarity-line absolute inset-0 rounded-[inherit] pointer-events-none"
      style={{ '--rarity': RARITY_COLORS[facts.tier] }}
    />
  );
}
