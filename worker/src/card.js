// Draws an alert as a SkinROI item card (the site's Dark theme) for the
// Discord message, since Discord has no styling of its own. The card is a
// small HTML page photographed by a headless browser of its own, never the
// csfloat.com tab. Shape 4:3, the biggest Discord shows without shrinking it.

import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { BLUE_TABLE } from '../../src/shared/blueTable.js';
import { patternPercent } from '../../src/shared/patternPercent.js';
import { WEAR_BANDS, floatColor, floatStep, skinFacts } from '../../src/shared/skinFacts.js';
import {
  CARD_COLORS as C, DOPPLER_PHASE_COLORS, LOSS_COLOR, PATTERN_COLORS, PROFIT_COLOR, RARITY_COLORS, WARN_COLOR,
} from '../../src/themes/themes.js';
import { alertScore, watchProfits } from '../../src/utils/watchProfit.js';
import { launchOptions } from './browser.js';

const WIDTH = 400;
const HEIGHT = 300;
// Pictures that are slower than this are left out of the card.
const PICTURE_MS = 4000;

const root = new URL('../../', import.meta.url);
const file = (path) => readFileSync(new URL(path, root));
const dataUrl = (path, type) => `data:${type};base64,${file(path).toString('base64')}`;

const FONTS = [
  ['Inter', 500, 'inter-latin-500-normal'],
  ['Inter', 600, 'inter-latin-600-normal'],
  ['JetBrains Mono', 500, 'jetbrains-mono-latin-500-normal'],
];

// Read from disk once, the first time a card is drawn.
let assets = null;
function loadAssets() {
  assets = assets || {
    skins: JSON.parse(file('public/skins.json').toString('utf8')),
    fonts: FONTS.map(([family, weight, name]) => `@font-face{font-family:'${family}';font-weight:${weight};src:url(${
      dataUrl(`extension/src/popup/fonts/${name}.woff2`, 'font/woff2')}) format('woff2')}`).join(''),
    logos: Object.fromEntries(['buff163', 'youpin']
      .map((m) => [m, dataUrl(`src/assets/platforms/${m}.webp`, 'image/webp')])),
  };
  return assets;
}

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const usd = (n) => `$${n.toFixed(2)}`;
const signed = (n) => `${n < 0 ? '−' : '+'}$${Math.abs(n).toFixed(2)}`;
const pct = (v) => `${Math.min(100, Math.max(0, v * 100)).toFixed(2)}%`;
const steamImage = (url) => (/^https:\/\/[a-z0-9.-]+\.steamstatic\.com\//.test(url || '') ? url : null);

const WEARS = { 'Factory New': 'FN', 'Minimal Wear': 'MW', 'Field-Tested': 'FT', 'Well-Worn': 'WW', 'Battle-Scarred': 'BS' };

function splitName(name) {
  const m = /^(.*) \(([^()]+)\)$/.exec(name);
  return m && WEARS[m[2]] ? { base: m[1], wear: WEARS[m[2]] } : { base: name, wear: null };
}

const gem = (text, colors, stops) => `<span class="chip gem" style="color:${colors.text}"><i style="background:linear-gradient(135deg,${stops})"></i>${esc(text)}</span>`;

// Doppler phase, or fade / blue %: no skin has both.
function gemChip(a) {
  const finish = /\bGamma Doppler\b/.test(a.name) ? 'Gamma Doppler' : 'Doppler';
  const phase = a.phase && DOPPLER_PHASE_COLORS[finish][a.phase];
  if (phase) return gem(a.phase, phase, `${phase.from} 35%,${phase.to} 65%`);
  const pattern = patternPercent(a.name, a.paintSeed, BLUE_TABLE);
  if (!pattern) return '';
  const c = PATTERN_COLORS[pattern.kind];
  return gem(pattern.text, c, `${c.from} 15%,${c.via} 50%,${c.to} 85%`);
}

// The same bar as components/FloatBar.jsx.
function floatBar(value, facts) {
  if (value == null) return '';
  const min = facts?.minFloat ?? 0;
  const max = facts?.maxFloat ?? 1;
  const step = floatStep(value);
  const color = floatColor(step.step, PROFIT_COLOR, WARN_COLOR, LOSS_COLOR);
  const bands = WEAR_BANDS.map((b) => {
    const size = b.to - b.from;
    const from = Math.max(b.from, min);
    const to = Math.min(b.to, max);
    const mine = b.short === step.band;
    const own = to > from ? `<b style="${mine ? `background:${color};` : ''}left:${pct((from - b.from) / size)};width:${pct((to - from) / size)}"></b>` : '';
    return `<span style="flex:${size} 0 0">${own}</span>`;
  }).join('');
  return `<div class="bar">${bands}<em style="left:${pct(value)}"></em></div>`;
}

const age = (at, now) => {
  const min = Math.max(1, Math.round((now - at) / 60000));
  return min < 60 ? `${min} min` : `${Math.round(min / 60)} h`;
};

export function cardHtml(a, now = Date.now()) {
  const { skins, fonts, logos } = loadAssets();
  const { base, wear } = splitName(a.name);
  const facts = skinFacts(skins, a.name);
  const score = a.score ?? alertScore(a)?.score ?? null;
  const image = steamImage(a.image);
  const applied = (a.applied || []).filter((s) => steamImage(s.image)).slice(0, 6);
  const color = (n) => (n >= 0 ? PROFIT_COLOR : LOSS_COLOR);
  const scoreColor = score >= 70 ? PROFIT_COLOR : score >= 40 ? WARN_COLOR : C.subtext;

  const profits = watchProfits(a).map((p) => `<li><img src="${logos[p.market]}" alt="">
    <span style="color:${color(p.profitUsd)}">${signed(p.profitUsd)}</span><small>${(p.roi * 100).toFixed(1)}%</small></li>`).join('');
  const stat = (label, value, style = '') => `<div><p>${label}</p><strong${style ? ` style="${style}"` : ''}>${value}</strong></div>`;
  const stats = [
    stat('Liquidity', a.liquidity ?? '–'),
    stat(a.orderUsd && a.orderAt ? `Buy order, ${age(a.orderAt, now)}` : 'Buy order', a.orderUsd ? usd(a.orderUsd) : '–'),
    a.trendPct == null ? stat('7 days', '–')
      : stat('7 days', `${a.trendPct > 0 ? '+' : ''}${a.trendPct}%`, a.trendPct ? `color:${color(a.trendPct)}` : ''),
  ].join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${fonts}
*{box-sizing:border-box;margin:0;padding:0}
html{zoom:2}
body{width:${WIDTH}px;height:${HEIGHT}px;background:transparent;font:500 12px/1.25 Inter,sans-serif;color:${C.text};-webkit-font-smoothing:antialiased}
.card{width:100%;height:100%;padding:8px;border-radius:14px;background:${C.card};display:flex;flex-direction:column}
.media{position:relative;height:118px;flex:none;border-radius:9px;overflow:hidden;background:${facts ? `linear-gradient(${RARITY_COLORS[facts.tier]},${RARITY_COLORS[facts.tier]}) bottom/100% 2px no-repeat,` : ''}${C.inset};display:flex;align-items:center;justify-content:center}
.media>img{height:104px;max-width:220px;object-fit:contain;filter:drop-shadow(0 6px 10px rgba(0,0,0,.45))}
.chip{position:absolute;display:inline-flex;align-items:center;gap:5px;height:21px;padding:0 7px;border-radius:6px;background:${C.chip};font-size:12px;font-weight:600;letter-spacing:.02em}
.wear{top:8px;left:8px}.score{top:8px;right:8px}.gem{bottom:9px;right:8px}
.gem i{width:9px;height:9px;border-radius:50%}
.stickers{position:absolute;left:8px;bottom:8px;display:flex;flex-wrap:wrap-reverse;gap:3px;width:81px}
.stickers img{width:25px;height:25px;object-fit:contain}
.info{padding:9px 4px 0;flex:1;display:flex;flex-direction:column;justify-content:space-between;min-height:0}
h1{font-size:16px;font-weight:600;letter-spacing:-.01em;line-height:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sub{display:flex;justify-content:space-between;color:${C.subtext};margin-top:2px}
.bar{position:relative;display:flex;gap:1px;height:4px;margin-top:6px}
.bar span{position:relative;height:100%;border-radius:1px;overflow:hidden;background:rgb(255 255 255/.1)}
.bar b{position:absolute;top:0;bottom:0;background:rgb(255 255 255/.25)}
.bar em{position:absolute;top:-2px;width:2px;height:8px;border-radius:2px;background:${C.text};transform:translateX(-50%)}
.row{display:flex;justify-content:space-between;align-items:center}
.row p,.stats p{color:${C.subtext};font-size:11px;white-space:nowrap}
.price strong{display:block;font:500 27px/32px 'JetBrains Mono',monospace;letter-spacing:-.03em}
.profit p{text-align:right;margin-bottom:2px}
ul{list-style:none;justify-content:end;display:grid;gap:2px}
li{display:grid;grid-template-columns:15px auto 42px;align-items:center;gap:6px;font:500 13px/16px 'JetBrains Mono',monospace;text-align:right}
li img{width:15px;height:15px;border-radius:4px}
li small{font-size:12px;color:${C.subtext}}
.stats{display:grid;grid-template-columns:1fr 1.25fr .75fr;gap:8px;padding-bottom:2px}
.stats strong{font:500 13px/17px 'JetBrains Mono',monospace}
</style></head><body><div class="card">
<div class="media">${image ? `<img src="${esc(image)}" alt="">` : ''}
${wear ? `<span class="chip wear">${wear}</span>` : ''}
${score == null ? '' : `<span class="chip score">Score <span style="color:${scoreColor}">${score}</span></span>`}
${applied.length ? `<div class="stickers">${applied.map((s) => `<img src="${esc(s.image)}" alt="" style="opacity:${s.wear > 0 ? Math.max(0.35, 1 - s.wear * 0.7) : 1}">`).join('')}</div>` : ''}
${gemChip(a)}</div>
<div class="info"><div><h1>${esc(base)}</h1>
<div class="sub"><span>${a.float == null ? '&nbsp;' : `Float ${a.float.toFixed(4)}`}</span><span>${a.paintSeed == null ? '' : `#${esc(a.paintSeed)}`}</span></div>
${floatBar(a.float, facts)}</div>
<div class="row"><div class="price"><p>Price</p><strong>${usd(a.priceUsd)}</strong></div>${profits ? `<div class="profit"><p>Profit after fees</p><ul>${profits}</ul></div>` : ''}</div>
<div class="stats">${stats}</div></div></div></body></html>`;
}

// → { render(alert) → PNG, start(), close() }. One card at a time.
// sparePage() → a new page in a browser that is already open (the watch's own),
// for when a separate one can't be started or fails.
export function createCardRenderer({ launch = () => chromium.launch(browserOptions()), sparePage = null } = {}) {
  let own = null;
  let spare = null;
  let queue = Promise.resolve();
  const usable = (page) => page && !page.isClosed();

  async function openOwn() {
    if (!usable(own)) {
      const browser = await launch();
      own = await browser.newPage();
    }
    return own;
  }

  async function openSpare() {
    if (!usable(spare)) spare = await sparePage();
    return spare;
  }

  async function draw(page, alert) {
    // Twice the size by zoom, not deviceScaleFactor: the spare page has a fixed one.
    await page.setViewportSize({ width: WIDTH * 2, height: HEIGHT * 2 });
    await page.setContent(cardHtml(alert), { waitUntil: 'domcontentloaded', timeout: 5000 });
    await page.evaluate((ms) => Promise.race([
      Promise.all([
        document.fonts.ready,
        ...[...document.images].map((img) => img.decode().catch(() => { img.style.visibility = 'hidden'; })),
      ]),
      new Promise((r) => { setTimeout(r, ms); }),
    ]).then(() => {}), PICTURE_MS);
    return page.screenshot({ type: 'png', omitBackground: true, timeout: 5000 });
  }

  async function closeOwn() {
    const browser = own?.context().browser();
    own = null;
    await browser?.close().catch(() => {});
  }

  async function drawAny(alert) {
    try {
      return await draw(await openOwn(), alert);
    } catch (err) {
      // A browser that failed once is not trusted again: the next card gets a new one.
      await closeOwn();
      if (!sparePage) throw err;
      try {
        return await draw(await openSpare(), alert);
      } catch (spareErr) {
        await spare?.close().catch(() => {});
        spare = null;
        throw new Error(`${firstLine(err)}; in the watch's browser: ${firstLine(spareErr)}`);
      }
    }
  }

  const inTurn = (job) => {
    const run = queue.then(job);
    queue = run.catch(() => {});
    return run;
  };

  return {
    // Opens the browser ahead of the first alert.
    start: () => inTurn(async () => { await openOwn(); }),
    render: (alert) => inTurn(() => drawAny(alert)),
    close: closeOwn,
  };
}

const firstLine = (err) => String(err?.message || err).split('\n')[0];

function browserOptions() {
  const { channel, executablePath } = launchOptions();
  return { headless: true, channel, executablePath };
}
