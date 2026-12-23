import test from 'node:test';
import assert from 'node:assert/strict';
import { alertMessage } from '../src/discord.js';

const AK = 'AK-47 | Redline (Field-Tested)';

test('the message shows fade % and blue %, also in the notification line', () => {
  const base = { id: '7', priceUsd: 100, float: 0.02, reasons: [{ type: 'buff', pct: 9.1 }] };
  const fade = alertMessage({ ...base, name: '★ Karambit | Fade (Factory New)', paintSeed: 412 });
  assert.match(fade.content, /Karambit \| Fade \(Factory New\), fade 100%/);
  const blue = alertMessage({ ...base, name: 'AK-47 | Case Hardened (Field-Tested)', paintSeed: 661 });
  assert.match(blue.content, /, blue 97\.6%/);
  assert.equal(blue.embeds[0].fields.find((f) => f.name === 'Pattern').value, 'Top 97.6%, magazine 19.2% blue (#661)');
  const other = alertMessage({ ...base, name: AK, paintSeed: 661 });
  assert.equal(other.embeds[0].fields.some((f) => f.name === 'Pattern'), false);
});
