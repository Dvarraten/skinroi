// What is under the picture on a sticker's, charm's or agent's page: the button for the 3D
// view, with a slider for a charm's pattern or for how scraped a sticker is. An agent looks
// the same every time. The view is the skins' (float-preview.js); it reads the item as inspect data.
import { encodeInspectExtra } from '../../../src/shared/inspectLink.js';

const ASSETS = '<link rel="stylesheet" href="/skin-pages/float-preview.css">\n<script type="module" src="/skin-pages/item-preview.js"></script>';
// The highest pattern a charm can have.
const PATTERNS = 100_000;

const scale = (max, label, from, to) => `<div class="float-scale plain"><div class="wears" aria-hidden="true"><span style="width:100%"><i></i><small>${from}</small></span><small>${to}</small></div>
<input type="range" min="0" max="${max}" value="0" aria-label="${label}" autocomplete="off"></div>`;

// type: 'stickers', 'charms' or 'agents'. `id` 0 = not in the view.
export function itemPreview(type, id, varies) {
  if (!id) return '';
  const charm = type === 'charms';
  const slider = type === 'stickers' || (charm && varies);
  const head = charm && varies
    ? `<label class="pattern">Pattern<input type="number" min="0" max="${PATTERNS}" value="0" inputmode="numeric" autocomplete="off"></label>`
    : `<output>${slider ? 'Scraped <b>0%</b>' : ''}</output>`;
  return `${ASSETS}
<div class="preview" role="group" aria-label="3D preview" data-item="${encodeInspectExtra(type, id)}">
<div class="head">${head}<button type="button" class="button">Show in 3D</button></div>
${slider ? (charm ? scale(PATTERNS, 'Pattern', 0, PATTERNS.toLocaleString('en-US')) : scale(100, 'How scraped the sticker is, in percent', '0%', '100%')) : ''}
<p class="note" role="status">${charm && !varies ? 'This charm looks the same in every pattern.' : ''}</p>
</div>`;
}
