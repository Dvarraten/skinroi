// The float preview under the picture on a skin's pages: a slider that swaps the picture
// for the skin in 3D, at any float it can have. The 3D view is the pattern checker's (public/pattern-tools/viewer.js); what
// it needs to know about the skin is looked up in the browser when it starts.
import { WEAR_BANDS } from '../../../src/shared/skinFacts.js';
import { patternPageUrl } from '../pattern-pages/pages.js';
import { WEARS } from './skins.js';

// Not in the 3D view's catalogue (checked for every skin 2026-12-30).
export const NOT_IN_VIEW = new Set(['pp-bizon-judgement-of-anubis']);
// No wear is drawn narrower than this share of the slider: a skin from 0.06 has 0.01 of
// Factory New, which could be neither seen nor hit at its real size.
const NARROWEST = 0.12;

const ASSETS = '<link rel="stylesheet" href="/skin-pages/float-preview.css">\n<script type="module" src="/skin-pages/float-preview.js"></script>';

const phasesOf = (name) => {
  if (!/\bDoppler\b/.test(name)) return [];
  return ['Phase 1', 'Phase 2', 'Phase 3', 'Phase 4', ...(/Gamma/.test(name) ? ['Emerald'] : ['Ruby', 'Sapphire', 'Black Pearl'])];
};

// The skin's whole float range, or one wear's.
export function floatPreview(skin, { variant = 'Normal', wear } = {}) {
  if (skin.minFloat == null || NOT_IN_VIEW.has(skin.slug)) return '';
  const bands = WEAR_BANDS
    .map((b, i) => ({ short: b.short, name: WEARS[i], from: Math.max(b.from, skin.minFloat), to: Math.min(b.to, skin.maxFloat) }))
    .filter((b) => b.from < b.to && (!wear || b.name === wear));
  if (!bands.length) return '';
  const from = bands[0].from;
  const to = bands.at(-1).to;
  const parts = bands.map((b) => Math.max(NARROWEST, (b.to - b.from) / (to - from)));
  const whole = parts.reduce((a, b) => a + b, 0);
  const phases = phasesOf(skin.name);
  return `${ASSETS}
<div class="preview" role="group" aria-label="Float preview" data-skin="${skin.slug}"${variant === 'StatTrak™' ? ' data-stattrak' : ''}>
<div class="head"><output><b>${from.toFixed(3)}</b> <span>${bands[0].name}</span></output>${phases.length ? `<select aria-label="Phase" autocomplete="off">${phases.map((p) => `<option>${p}</option>`).join('')}</select>` : ''}<button type="button" class="button">Show in 3D</button></div>
<div class="float-scale${wear ? ' one' : ''}">
<div class="wears" aria-hidden="true">${bands.map((b, i) => `<span class="${b.short}" style="width:${Math.round((parts[i] / whole) * 10000) / 100}%" data-from="${b.from}" data-to="${b.to}" data-name="${b.name}"${b.to === skin.maxFloat ? ' data-last' : ''}><i></i>${wear ? '' : b.short}<small>${b.from}</small></span>`).join('')}<small>${to}</small></div>
<input type="range" min="0" max="1000" value="0" aria-label="Float" autocomplete="off">
</div>
<p class="note" role="status">3D view by cstema.lt, up to 45 MB the first time. Close to the game, not exact.${patternPageUrl(skin) ? ' Shows pattern 1.' : ''}</p>
</div>`;
}
