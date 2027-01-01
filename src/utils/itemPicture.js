// A picture of the user's own copy: its float, pattern, stickers and charm, drawn by the
// same 3D view as the public skin pages (public/pattern-tools/viewer.js) and put on a
// canvas with the item's facts. This file works out what to ask the view for, and draws.
import { RARITY_COLORS, RECAP_COLORS as C } from '../themes/themes';
import { parseItemName } from '../components/itemCardParts';
import { PAINT_INDEX_PHASES, displayPhase, needsPhase, sellPriceTarget } from '../shared/dopplerPhase';
import { decodeInspectLink, encodeInspectItem } from '../shared/inspectLink';
import { skinName, WEAR_BANDS } from '../shared/skinFacts';
import { splitSkinName } from '../shared/skinName';
import { patchFrom } from './inventoryDetails';
import { fitted, logo, text } from './recapImage';
import { withStickerIds } from './stickers';

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || '';
const INVENTORY_MS = 10 * 60 * 1000;

// ── What to draw ────────────────────────────────────────────────────────────

let inventory = null; // { at, rows: Promise }
function inventoryRows() {
  if (!inventory || Date.now() - inventory.at > INVENTORY_MS) {
    const rows = fetch(`${BASE}/api/inventory/state?steamInventory=1`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => [...(data?.items || []), ...(data?.held || [])])
      .catch(() => [])
      // No answer: the next picture asks again.
      .then((list) => { if (!list.length) inventory = null; return list; });
    inventory = { at: Date.now(), rows };
  }
  return inventory.rows;
}

// This copy in the Steam inventory: by asset id, else by name and float.
export function ownRow(item, rows) {
  const same = rows.filter((r) => r.name === item.itemName);
  const id = item.assetid == null ? null : String(item.assetid);
  return (id && same.find((r) => String(r.assetid) === id || String(r.fromAssetid) === id))
    || same.find((r) => typeof item.floatValue === 'number' && Math.abs(r.floatValue - item.floatValue) < 1e-6)
    || null;
}

// The row of pattern-tools/skins.json for an item: [weapon id, paint index, name, …].
export function finishOf(item, finishes) {
  const name = skinName(item.itemName);
  const rows = finishes.filter((r) => r[2] === name);
  const exact = rows.find((r) => r[1] === item.paintIndex);
  if (exact || !needsPhase(name)) return exact || rows[0] || null;
  const { phase } = sellPriceTarget(item);
  return (phase && rows.find((r) => PAINT_INDEX_PHASES[r[1]] === phase)) || null;
}

const loadFinishes = () => fetch('/pattern-tools/skins.json').then((r) => {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
});

export const PICTURE_PROBLEMS = {
  float: 'The float of this item is not known yet.',
  phase: 'The Doppler phase of this item is not known yet.',
  skin: 'There is no 3D model of this item yet.',
};

// → { inspect, item, note } or { problem } (a key of PICTURE_PROBLEMS). `item` has the details
// Steam knew and the portfolio didn't; `note` says what in the picture may differ from the copy.
export async function pictureTarget(saved, { rows = inventoryRows, finishes = loadFinishes } = {}) {
  const statTrak = saved.itemName.includes('StatTrak™');
  const applied = saved.stickers?.length || saved.keychains?.length || statTrak;
  const incomplete = typeof saved.floatValue !== 'number' || typeof saved.paintSeed !== 'number'
    || (needsPhase(saved.itemName) && !sellPriceTarget(saved).phase);
  // Steam has the whole copy, also where its stickers sit. A sold one is gone from there.
  const row = !saved.demo && !saved.sold && (applied || incomplete) ? ownRow(saved, await rows()) : null;
  const item = row ? { ...saved, ...patchFrom(saved, row) } : saved;
  if (row?.inspect && !decodeInspectLink(row.inspect).problem) return { inspect: row.inspect, item, note: '' };

  if (typeof item.floatValue !== 'number') return { problem: 'float' };
  const finish = finishOf(item, await finishes());
  if (!finish) return { problem: needsPhase(item.itemName) && !sellPriceTarget(item).phase ? 'phase' : 'skin' };

  const [stickers, charms] = await Promise.all([withStickerIds(item.stickers), withStickerIds(item.keychains, true)]);
  const known = (s) => s.stickerId !== null;
  const missing = [...stickers, ...charms].filter((s) => !known(s)).length;
  const notes = [
    typeof item.paintSeed !== 'number' && 'The pattern is not known, so it can look different.',
    missing > 0 && `${missing} ${missing === 1 ? 'sticker or charm is' : 'stickers or charms are'} missing.`,
    statTrak && 'The StatTrak™ count is not known, so it shows 0.',
    stickers.some(known) && 'Stickers are shown in their standard places.',
  ].filter(Boolean);
  const inspect = encodeInspectItem({
    defIndex: finish[0],
    paintIndex: finish[1],
    // The view has no pattern 0 and no float 0.
    seed: item.paintSeed || 1,
    float: Math.max(item.floatValue, 0.0001),
    statTrak,
    stickers: stickers.map((s, i) => ({ id: s.stickerId, slot: s.slot ?? i, wear: s.wear || 0 })).filter((s) => s.id !== null),
    charms: charms.filter(known).map((s) => ({ id: s.stickerId, pattern: s.pattern || 0 })),
  });
  return { inspect, item, note: notes.join(' ') };
}

// ── The picture ─────────────────────────────────────────────────────────────

export const PICTURE_WIDTH = 1920;
export const PICTURE_HEIGHT = 1200;
const PAD = 80;
const RIGHT = PICTURE_WIDTH - PAD;
const STAGE = { x: PAD, y: 210, w: RIGHT - PAD, h: 780 };
const GAP = 36;
const GAP_BESIDE = 180;

const font = (weight, size) => `${weight} ${size}px ${getComputedStyle(document.body).fontFamily || 'sans-serif'}`;

export function loadPictureFonts() {
  if (!document.fonts?.load) return Promise.resolve();
  return Promise.all([500, 600].map((w) => document.fonts.load(font(w, 30), 'S0#★™'))).catch(() => {});
}

// Guns are wide and go one above the other, knives and gloves stand side by side. Both
// sides get the same scale. Returns where each picture goes: [{ x, y, w, h }].
export function placeSides(sizes, stage = STAGE) {
  const [a, b] = sizes;
  const stacked = Math.min((stage.h - GAP) / (a.height + b.height), stage.w / Math.max(a.width, b.width));
  const beside = Math.min((stage.w - GAP_BESIDE) / (a.width + b.width), stage.h / Math.max(a.height, b.height));
  const over = stacked >= beside;
  const k = Math.max(stacked, beside);
  const gap = over ? GAP : GAP_BESIDE;
  const long = (over ? a.height + b.height : a.width + b.width) * k + gap;
  let at = over ? stage.y + (stage.h - long) / 2 : stage.x + (stage.w - long) / 2;
  return sizes.map((size) => {
    const [w, h] = [size.width * k, size.height * k];
    const box = over
      ? { x: stage.x + (stage.w - w) / 2, y: at, w, h }
      : { x: at, y: stage.y + (stage.h - h) / 2, w, h };
    at += (over ? h : w) + gap;
    return box;
  });
}

function floatScale(ctx, value, x, y, w) {
  const own = WEAR_BANDS.find((b) => value < b.to) || WEAR_BANDS[WEAR_BANDS.length - 1];
  for (const band of WEAR_BANDS) {
    ctx.fillStyle = band === own ? C.subtext : C.line;
    ctx.fillRect(x + band.from * w + 1, y, (band.to - band.from) * w - 2, 8);
  }
  ctx.fillStyle = C.text;
  ctx.beginPath(); ctx.roundRect(x + value * w - 3, y - 9, 6, 26, 3); ctx.fill();
}

// `sides`: the front and the back as images. `pattern`: what patternPercent says, or null.
export function drawPicture(canvas, item, sides, { tier = null, pattern = null } = {}) {
  canvas.width = PICTURE_WIDTH;
  canvas.height = PICTURE_HEIGHT;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, PICTURE_WIDTH, PICTURE_HEIGHT);

  const cx = PICTURE_WIDTH / 2;
  const cy = STAGE.y + STAGE.h / 2;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 900);
  glow.addColorStop(0, C.line);
  glow.addColorStop(1, C.bg);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, PICTURE_WIDTH, PICTURE_HEIGHT);

  ctx.imageSmoothingQuality = 'high';
  // Drawn whole: the 3D view's mark is part of each picture and has to stay.
  placeSides(sides).forEach((box, i) => ctx.drawImage(sides[i], box.x, box.y, box.w, box.h));

  const { baseName, wear } = parseItemName(item.itemName);
  const { weapon, skin } = splitSkinName(baseName);
  const title = [skin, displayPhase(item)].filter(Boolean).join(' ');
  text(ctx, weapon, PAD, 104, { font: font(500, 34), color: C.subtext });
  text(ctx, title, PAD - 2, 170, { font: fitted(ctx, title, (s) => font(600, s), 64, 36, 1300), color: C.text });
  if (tier != null) { ctx.fillStyle = RARITY_COLORS[tier]; ctx.fillRect(PAD, 196, 72, 5); }
  logo(ctx, RIGHT - 190, 66, 56, font);

  const facts = [
    wear && ['Wear', wear],
    ['Float', String(Number(item.floatValue.toFixed(9)))],
    typeof item.paintSeed === 'number' && ['Pattern', `#${item.paintSeed}`],
    pattern && [pattern.kind === 'fade' ? 'Fade' : 'Blue', pattern.text.replace(/^\D+/, '')],
  ].filter(Boolean);
  let x = PAD;
  for (const [label, value] of facts) {
    text(ctx, label, x, 1068, { font: font(500, 26), color: C.subtext });
    text(ctx, value, x, 1114, { font: font(600, 38), color: C.text });
    x += Math.max(200, ctx.measureText(value).width + 64);
  }
  floatScale(ctx, item.floatValue, RIGHT - 560, 1096, 560);
}
