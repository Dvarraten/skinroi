// "Float preview" on a skin's pages: a slider that shows the skin in 3D at any float
// it can have. The 3D view is the pattern checker's (public/pattern-tools/viewer.js).
import { encodeInspectItem } from '../../../src/shared/inspectLink.js';
import { WEAR_BANDS } from '../../../src/shared/skinFacts.js';
import { WEARS } from './skins.js';

// The skins that have it, with their weapon and paint index (public/pattern-tools/skins.json
// has them for every skin). Only one while the owner tries it out.
const PREVIEWS = { 'ak-47-redline': [7, 282] };

const ASSETS = '<link rel="stylesheet" href="/skin-pages/float-preview.css">\n<script type="module" src="/skin-pages/float-preview.js"></script>';

// The skin's whole float range, or one wear's.
export function floatPreview(skin, { variant = 'Normal', wear } = {}) {
  const ids = PREVIEWS[skin.slug];
  if (!ids) return '';
  const bands = WEAR_BANDS
    .map((b, i) => ({ short: b.short, name: WEARS[i], from: Math.max(b.from, skin.minFloat), to: Math.min(b.to, skin.maxFloat) }))
    .filter((b) => b.from < b.to && (!wear || b.name === wear));
  const from = bands[0].from;
  const to = bands.at(-1).to;
  // Where a wear ends the next one starts: 0.38 is Well-Worn already.
  const max = to < skin.maxFloat ? to - 0.001 : to;
  const item = encodeInspectItem({ defIndex: ids[0], paintIndex: ids[1], seed: 1, float: from, statTrak: variant === 'StatTrak™' });
  const share = (v) => `${Math.round(((v - from) / (to - from)) * 1000) / 10}%`;
  return `${ASSETS}
<section class="panel preview" data-item="${item}">
<h2>Float preview</h2>
<label><output><b>${from.toFixed(3)}</b> <span>${bands[0].name}</span></output>
<input type="range" min="${from}" max="${max.toFixed(3)}" step="0.001" value="${from}" aria-label="Float" autocomplete="off"></label>
<div class="ends" aria-hidden="true">${wear ? `<span>${from}</span><span>${to}</span>`
    : bands.map((b) => `<span style="width:${share(from + b.to - b.from)}">${b.short}</span>`).join('')}</div>
<div class="view"><button type="button" class="button strong">Show in 3D</button><p class="note">Up to 45 MB the first time.</p></div>
<script type="application/json">${JSON.stringify(bands.map((b) => [b.from, b.name]))}</script>
</section>`;
}
