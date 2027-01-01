// The price chart on a page about one item. Only its frame is in the HTML: the browser asks
// for the prices when it comes into view (public/skin-pages/trend.js, _lib/price-trend.js).
import { esc } from './render.js';

const RANGES = [[30, '30d'], [90, '90d'], [365, '1y'], [0, 'All']];

// choices: [{ name (at the markets), label }]; with more than one there is a menu. `open`
// is the name to start with, `note` what to say under the chart.
export function trendPanel(choices, { open = choices[0]?.name, note = '' } = {}) {
  if (!choices.length) return '';
  return `<link rel="stylesheet" href="/skin-pages/trend.css">
<script type="module" src="/skin-pages/trend.js"></script>
<section class="panel trend" data-trend="${esc(open)}"><div class="trend-head"><h2>Price trend</h2>
${choices.length > 1 ? `<select aria-label="Version" autocomplete="off">${choices.map((c) => `<option value="${esc(c.name)}"${c.name === open ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}</select>` : ''}
<div class="ranges" role="group" aria-label="Period">${RANGES.map(([days, label]) => `<button type="button" data-days="${days}" aria-pressed="${days === 90}">${label}</button>`).join('')}</div></div>
<div class="figures" aria-live="polite"></div>
<div class="plot"><noscript>The chart needs JavaScript.</noscript></div>
<p class="note" data-note="${esc(note)}"></p></section>`;
}
