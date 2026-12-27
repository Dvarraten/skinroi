// Draws the Daily Recap on a canvas, in two shapes X shows uncropped: wide
// (16:9) and tall (4:5). Colours are the site's Dark ones whatever theme is on;
// the typeface is the site's own.
import { LOSS_COLOR, PROFIT_COLOR, RARITY_COLORS, RECAP_COLORS as C } from '../themes/themes';
import { parseItemName } from '../components/itemCardParts';
import { splitSkinName } from '../shared/skinName';
import { longDate, TREND_DAYS } from './dayRecap';
import { fitted, logo, LOGO_S, percent, text, usd } from './recapImage';

// Everything is placed in these units; the file is SCALE times larger.
const SCALE = 1.25;
const FORMATS = {
  wide: {
    w: 1600, h: 900, pad: 72,
    mark: { x: 800, y: -200, size: 870 },
    label: 246, headline: 420, headlineSize: 148, headlineRoom: 740, figures: 520, figureGap: 200,
    hero: { cx: 1190, cy: 296, w: 640, h: 400 },
    caption: { x: 1528, y: 574, align: 'right', room: 700 },
    strip: { y: 660, h: 176, tile: 256, chart: 368 },
  },
  tall: {
    w: 1080, h: 1350, pad: 64,
    mark: { x: 540, y: 524, size: 580 },
    label: 224, headline: 392, headlineSize: 148, headlineRoom: 952, figures: 488, figureGap: 210,
    hero: { cx: 540, cy: 760, w: 760, h: 440 },
    caption: { x: 64, y: 1028, align: 'left', room: 952 },
    strip: { y: 1102, h: 184, tile: 208, chart: 270 },
  },
};
export const RECAP_FORMATS = Object.keys(FORMATS);
const GAP = 16;

export const formatSize = (format) => ({ width: FORMATS[format].w * SCALE, height: FORMATS[format].h * SCALE });

const pageFont = () => getComputedStyle(document.body).fontFamily || 'sans-serif';
const makeFont = (family) => (weight, size) => `${weight} ${size}px ${family}`;

export function loadDayRecapFonts() {
  const font = makeFont(pageFont());
  if (!document.fonts?.load) return Promise.resolve();
  return Promise.all([500, 600].map((w) => document.fonts.load(font(w, 30), 'S0$+★'))).catch(() => {});
}

const money = (v) => usd(v).slice(1);
const toneOf = (v) => (v >= 0 ? PROFIT_COLOR : LOSS_COLOR);
const nameOf = (item) => splitSkinName(parseItemName(item.itemName).baseName);

function box(ctx, x, y, w, h, r, color) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = color; ctx.fill();
}

function picture(ctx, img, cx, cy, maxW, maxH, lift) {
  if (!img) return;
  const k = Math.min(maxW / img.width, maxH / img.height);
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  // Canvas shadows ignore the scale, so it is worked in here.
  ctx.shadowColor = C.shadow; ctx.shadowBlur = lift * SCALE; ctx.shadowOffsetY = lift * 0.6 * SCALE;
  ctx.drawImage(img, cx - (img.width * k) / 2, cy - (img.height * k) / 2, img.width * k, img.height * k);
  ctx.restore();
}

// The logo's tile with its S, very large and barely lighter than the page.
function mark(ctx, { x, y, size }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 48, size / 48);
  box(ctx, 3, 3, 42, 42, 11, C.mark);
  ctx.strokeStyle = C.bg; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
  ctx.stroke(new Path2D(LOGO_S));
  ctx.restore();
}

// Profit per day: bars from a zero line, the picked day in full colour.
function trend(ctx, values, b, font) {
  box(ctx, b.x, b.y, b.w, b.h, 20, C.tile);
  text(ctx, `Last ${TREND_DAYS} days`, b.x + 22, b.y + 38, { font: font(500, 20), color: C.subtext });
  const area = { x: b.x + 22, y: b.y + 60, w: b.w - 44, h: b.h - 84 };
  const hi = Math.max(0, ...values);
  const lo = Math.min(0, ...values);
  const span = hi - lo || 1;
  const zero = area.y + (hi / span) * area.h;
  const step = area.w / values.length;
  const bar = Math.min(step * 0.62, 40);
  values.forEach((v, i) => {
    const x = area.x + i * step + (step - bar) / 2;
    if (!v) { box(ctx, x, zero - 2, bar, 4, 2, C.line); return; }
    const h = Math.max(5, (Math.abs(v) / span) * area.h);
    ctx.globalAlpha = i === values.length - 1 ? 1 : 0.38;
    box(ctx, x, v > 0 ? zero - h : zero, bar, h, Math.min(5, h / 2), toneOf(v));
    ctx.globalAlpha = 1;
  });
}

function tile(ctx, entry, b, font, showAmounts) {
  const { item, sale, img, tier } = entry;
  box(ctx, b.x, b.y, b.w, b.h, 20, C.tile);
  picture(ctx, img, b.x + b.w / 2, b.y + 60, b.w - 60, 92, 12);
  const room = b.w - 36;
  text(ctx, nameOf(item).skin, b.x + 18, b.y + b.h - 48, { font: font(600, 20), color: C.text, maxWidth: room });
  const value = sale ? (showAmounts ? usd(item.profit || 0) : percent(item.profitPercent || 0)) : `Bought${showAmounts ? ` ${money(item.purchasePrice || 0)}` : ''}`;
  text(ctx, value, b.x + 18, b.y + b.h - 20, { font: font(500, 20), color: sale ? toneOf(item.profit || 0) : C.subtext, maxWidth: room });
  if (tier != null) box(ctx, b.x + 18, b.y + 110 - (184 - b.h), 28, 3, 1.5, RARITY_COLORS[tier]);
}

// `entries`: the day's trades, the highlighted one first, each
// { item, sale, img, tier } (img from loadCanvasImage or null).
export function drawDayRecap(canvas, recap, entries, { format = 'wide', showAmounts = true, showBought = true } = {}) {
  const f = FORMATS[format];
  const { width, height } = formatSize(format);
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.scale(SCALE, SCALE);
  const font = makeFont(pageFont());
  const right = f.w - f.pad;
  const sold = recap.sales.length > 0;

  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, f.w, f.h);
  mark(ctx, f.mark);

  logo(ctx, f.pad - 4, 60, 58, font);
  text(ctx, 'skinroi.com', right, 99, { font: font(500, 26), color: C.subtext, align: 'right' });

  // The day and its result.
  text(ctx, 'Daily recap', f.pad, f.label - 38, { font: font(600, 32), color: C.text });
  text(ctx, longDate(recap.day), f.pad, f.label, { font: font(500, 26), color: C.subtext });
  let headline;
  if (sold) headline = showAmounts ? usd(recap.profit) : percent(recap.roi);
  else headline = showAmounts ? money(recap.spent) : `${recap.bought.length} bought`;
  text(ctx, headline, f.pad - 6, f.headline, {
    font: fitted(ctx, headline, (s) => font(600, s), f.headlineSize, 64, f.headlineRoom),
    color: sold ? toneOf(recap.profit) : C.text,
  });
  const figures = sold ? [
    [showAmounts ? 'ROI' : 'Profitable', showAmounts ? percent(recap.roi) : `${recap.sales.filter((i) => i.profit > 0).length} of ${recap.sales.length}`],
    ['Sold', String(recap.sales.length)],
    showBought && ['Bought', String(recap.bought.length)],
  ] : [showAmounts && [recap.bought.length === 1 ? 'Skin bought' : 'Skins bought', String(recap.bought.length)]];
  let x = f.pad;
  figures.filter(Boolean).forEach(([label, value]) => {
    text(ctx, value, x, f.figures, { font: font(600, 40), color: C.text });
    const next = x + Math.max(f.figureGap, ctx.measureText(value).width + 48);
    text(ctx, label, x, f.figures + 36, { font: font(500, 24), color: C.subtext });
    x = next;
  });

  // The highlighted trade, free on the page over the big logo.
  const [hero, ...rest] = entries;
  if (hero) {
    picture(ctx, hero.img, f.hero.cx, f.hero.cy, f.hero.w, f.hero.h, 48);
    const { item, sale } = hero;
    const value = sale ? (showAmounts ? usd(item.profit || 0) : percent(item.profitPercent || 0)) : showAmounts ? money(item.purchasePrice || 0) : '';
    const what = !sale ? 'Bought' : item === recap.sales[0] && item.profit > 0 && recap.sales.length > 1 ? 'Best trade' : 'Sold';
    const { x: edge, y, align, room } = f.caption;
    const { baseName, wear } = parseItemName(item.itemName);
    text(ctx, baseName, edge, y - 36, { font: font(600, 34), color: C.text, align, maxWidth: room });
    // One line in two colours, laid out from its measured parts.
    const facts = [what, wear].filter(Boolean).join(' · ');
    const valueFont = font(600, 26);
    const factsFont = font(500, 26);
    ctx.font = valueFont;
    const valueW = value ? ctx.measureText(value).width + 16 : 0;
    ctx.font = factsFont;
    const start = align === 'right' ? edge - ctx.measureText(facts).width - valueW : edge;
    if (value) text(ctx, value, start, y, { font: valueFont, color: sale ? toneOf(item.profit || 0) : C.text });
    text(ctx, facts, start + valueW, y, { font: factsFont, color: C.subtext });
  }

  // The rest of the day beside the last two weeks, which fills what is left.
  const s = f.strip;
  const full = right - f.pad;
  const fits = Math.floor((full - s.chart) / (s.tile + GAP));
  const shown = rest.length > fits ? rest.slice(0, fits - 1) : rest;
  const more = rest.length - shown.length;
  const count = shown.length + (more ? 1 : 0);
  const chartW = full - count * (s.tile + GAP);
  trend(ctx, recap.trend, { x: f.pad, y: s.y, w: chartW, h: s.h }, font);
  const at = (i) => ({ x: f.pad + chartW + GAP + i * (s.tile + GAP), y: s.y, w: s.tile, h: s.h });
  shown.forEach((entry, i) => tile(ctx, entry, at(i), font, showAmounts));
  if (more) {
    const b = at(shown.length);
    box(ctx, b.x, b.y, b.w, b.h, 20, C.tile);
    text(ctx, `+${more}`, b.x + b.w / 2, b.y + b.h / 2 + 4, { font: font(600, 44), color: C.text, align: 'center' });
    text(ctx, 'more', b.x + b.w / 2, b.y + b.h / 2 + 36, { font: font(500, 22), color: C.subtext, align: 'center' });
  }
}
