// Draws the monthly recap on a canvas (1080 × 1350, the tallest shape Discord,
// X and Instagram show uncropped). Plain canvas calls, so the file the user
// shares is exactly the preview. Amounts can be left out: then the return in
// percent is the headline.
import { LOSS_COLOR, PROFIT_COLOR, RARITY_COLORS, RECAP_COLORS as C } from '../themes/themes';
import { parseItemName } from '../components/itemCardParts';
import { monthLabel } from './monthRecap';
import { largeImage } from './itemImages';

export const RECAP_WIDTH = 1080;
export const RECAP_HEIGHT = 1350;
const PAD = 80;
const RIGHT = RECAP_WIDTH - PAD;

const sans = (weight, size) => `${weight} ${size}px Inter, sans-serif`;
const mono = (weight, size) => `${weight} ${size}px "JetBrains Mono", monospace`;
export const sign = (v) => (v >= 0 ? '+' : '−');
export const usd = (v) => `${sign(v)}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const percent = (v) => `${sign(v)}${Math.abs(v).toFixed(1)}%`;

// Steam's image server doesn't allow its pictures on a canvas that is saved
// as a file, so they come through our own address (rewrite in vercel.json).
export function canvasImageUrl(url) {
  const path = /\/economy\/image\/(.+)$/.exec(largeImage(url) || '')?.[1];
  return path ? `${process.env.PUBLIC_URL || ''}/steam-image/${path}` : null;
}

export function loadCanvasImage(url) {
  const src = canvasImageUrl(url);
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function loadRecapFonts() {
  if (!document.fonts?.load) return Promise.resolve();
  return Promise.all([sans(500, 30), sans(600, 30), mono(500, 30)].map((f) => document.fonts.load(f, 'S0$+'))).catch(() => {});
}

export function text(ctx, value, x, y, { font, color, align = 'left', maxWidth } = {}) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  let out = value;
  if (maxWidth && ctx.measureText(out).width > maxWidth) {
    while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1).trimEnd();
    out = `${out}…`;
  }
  ctx.fillText(out, x, y);
}

// The biggest size (down to `min`) at which the text fits.
export function fitted(ctx, value, make, size, min, maxWidth) {
  let s = size;
  for (; s > min; s -= 4) {
    ctx.font = make(s);
    if (ctx.measureText(value).width <= maxWidth) break;
  }
  return make(s);
}

// The S from components/Logo.jsx, in its 48 x 48 box.
export const LOGO_S = 'M32.5 15.5H21.25a5.25 5.25 0 0 0 0 10.5h5.5a5.25 5.25 0 0 1 0 10.5H15.5';

export function logo(ctx, x, y, size, font = sans) {
  const k = size / 48;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.fillStyle = C.text;
  ctx.beginPath();
  ctx.roundRect(3, 3, 42, 42, 11);
  ctx.fill();
  ctx.strokeStyle = C.bg;
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.stroke(new Path2D(LOGO_S));
  ctx.restore();
  text(ctx, 'skin', x + size + 14, y + size * 0.7, { font: font(600, size * 0.74), color: C.text });
  const w = ctx.measureText('skin').width;
  text(ctx, 'roi', x + size + 14 + w, y + size * 0.7, { font: font(500, size * 0.74), color: C.subtext });
}

function curve(ctx, values, days, box, color) {
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const span = hi - lo || 1;
  const px = (i) => box.x + (i / days) * box.w;
  const py = (v) => box.y + box.h - ((v - lo) / span) * box.h;
  const line = () => values.forEach((v, i) => (i ? ctx.lineTo(px(i), py(v)) : ctx.moveTo(px(i), py(v))));
  const last = values.length - 1;

  // The zero line runs the whole month, so an unfinished month shows as one.
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(box.x, py(0)); ctx.lineTo(box.x + box.w, py(0)); ctx.stroke();

  const fill = ctx.createLinearGradient(0, box.y, 0, box.y + box.h);
  fill.addColorStop(0, `${color}40`);
  fill.addColorStop(1, `${color}00`);
  ctx.beginPath(); line(); ctx.lineTo(px(last), py(0)); ctx.lineTo(px(0), py(0)); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();

  ctx.beginPath(); line();
  ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(px(last), py(values[last]), 9, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
}

// `picture`: the best trade's image (loadCanvasImage) or null. `tier`: its
// rarity tier for the light behind it, or null.
export function drawRecap(canvas, recap, { showAmounts = true, picture = null, tier = null } = {}) {
  canvas.width = RECAP_WIDTH;
  canvas.height = RECAP_HEIGHT;
  const ctx = canvas.getContext('2d');
  const color = recap.profit >= 0 ? PROFIT_COLOR : LOSS_COLOR;

  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, RECAP_WIDTH, RECAP_HEIGHT);

  logo(ctx, PAD - 4, 72, 56);
  text(ctx, monthLabel(recap.month), RIGHT, 111, { font: sans(500, 32), color: C.subtext, align: 'right' });

  text(ctx, showAmounts ? 'Profit' : 'Return', PAD, 222, { font: sans(500, 32), color: C.subtext });
  const headline = showAmounts ? usd(recap.profit) : percent(recap.roi);
  text(ctx, headline, PAD - 4, 350, { font: fitted(ctx, headline, (s) => mono(500, s), 120, 64, RIGHT - PAD), color });

  curve(ctx, recap.curve, recap.daysInMonth, { x: PAD, y: 410, w: RIGHT - PAD, h: 190 }, color);

  const figures = [
    showAmounts ? ['Return', percent(recap.roi)] : ['Bought', String(recap.boughtCount)],
    ['Sold', String(recap.salesCount)],
    ['Profitable sales', `${Math.round(recap.winRate)}%`],
  ];
  figures.forEach(([label, value], i) => {
    const x = PAD + i * 320;
    text(ctx, label, x, 678, { font: sans(500, 28), color: C.subtext });
    text(ctx, value, x, 732, { font: mono(500, 44), color: C.text });
  });

  // Best trade: the picture on the site's dark inset, in its rarity colour.
  const box = { x: PAD, y: 790, w: RIGHT - PAD, h: 470 };
  ctx.save();
  ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 28); ctx.clip();
  ctx.fillStyle = C.inset; ctx.fillRect(box.x, box.y, box.w, box.h);
  const cx = box.x + box.w / 2;
  const cy = box.y + 180;
  if (tier != null) {
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 420);
    glow.addColorStop(0, `${RARITY_COLORS[tier]}66`);
    glow.addColorStop(1, `${RARITY_COLORS[tier]}00`);
    ctx.fillStyle = glow; ctx.fillRect(box.x, box.y, box.w, box.h);
  }
  if (picture) {
    const scale = Math.min(560 / picture.width, 300 / picture.height);
    const w = picture.width * scale; const h = picture.height * scale;
    ctx.shadowColor = C.shadow; ctx.shadowBlur = 40; ctx.shadowOffsetY = 24;
    ctx.drawImage(picture, cx - w / 2, cy - h / 2, w, h);
  }
  ctx.restore();

  if (recap.best) {
    const { best } = recap;
    const result = showAmounts ? usd(best.profit) : percent(best.profitPercent || 0);
    const font = mono(500, 40);
    ctx.font = font;
    const room = box.w - 80 - ctx.measureText(result).width - 40;
    text(ctx, 'Best trade', box.x + 40, box.y + box.h - 86, { font: sans(500, 26), color: C.subtext });
    text(ctx, parseItemName(best.itemName).baseName, box.x + 40, box.y + box.h - 40, { font: sans(600, 34), color: C.text, maxWidth: room });
    text(ctx, result, box.x + box.w - 40, box.y + box.h - 40, { font, color: best.profit >= 0 ? PROFIT_COLOR : LOSS_COLOR, align: 'right' });
  }
  text(ctx, 'skinroi.com', RECAP_WIDTH / 2, 1312, { font: sans(500, 26), color: C.subtext, align: 'center' });
}
