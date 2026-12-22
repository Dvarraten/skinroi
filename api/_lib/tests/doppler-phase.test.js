// Doppler phase read from the Steam icon, incl. the Glock-18 Gamma Doppler.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DOPPLER_ICON_PAINT_INDEX } from '../doppler-icons.js';
import { PAINT_INDEX_PHASES, sellPriceTarget, withPortfolioPhase } from '../doppler-phase.js';

const GLOCK = 'Glock-18 | Gamma Doppler (Factory New)';
const iconOf = (idx) => Object.keys(DOPPLER_ICON_PAINT_INDEX).find((k) => DOPPLER_ICON_PAINT_INDEX[k] === idx);
const url = (idx) => `https://community.akamai.steamstatic.com/economy/image/${iconOf(idx)}/96fx96f`;

test('every phase icon has a phase name', () => {
  for (const idx of Object.values(DOPPLER_ICON_PAINT_INDEX)) assert.ok(PAINT_INDEX_PHASES[idx], `paint index ${idx}`);
});

test('a saved Glock Gamma Doppler gets its phase from its own icon', () => {
  for (const [idx, phase] of [[1119, 'Emerald'], [1120, 'Phase 1'], [1121, 'Phase 2'], [1122, 'Phase 3'], [1123, 'Phase 4']]) {
    const item = withPortfolioPhase({ itemName: GLOCK, assetid: '1', iconUrl: url(idx) });
    assert.equal(sellPriceTarget(item).phase, phase);
  }
});

test('items added by hand, or with a known phase, are left alone', () => {
  const byHand = { itemName: GLOCK, iconUrl: url(1123) };
  assert.equal(withPortfolioPhase(byHand), byHand);
  const known = { itemName: GLOCK, assetid: '1', iconUrl: url(1123), paintIndex: 1119 };
  assert.equal(withPortfolioPhase(known), known);
});
