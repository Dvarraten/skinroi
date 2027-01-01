// Builds a ready-to-paste Steam Community trading forum post (title + BBCode
// body) from the items the user holds. Used by the owner-only Forum Post page
// (pages/ForumPostPage.jsx). Pure: reads items, never changes them.
//
// Copies of the same item (same name, wear, Doppler phase and stickers) are
// grouped into one line ("2x ..."). Items worth less than `minPrice` are left out.
// Icons are the user's own: emoji (🔪 🧤 🔥) and Steam emoticons such as
// :emeraldgem:, which Steam shows when the poster owns that emoticon.
import { realApplied } from "./stickers";
import { sellPricesFor } from "./sellPrices";
import { sellPriceTarget } from "../shared/dopplerPhase";
import { patternPercent } from "../shared/patternPercent";

export const TITLE_MAX = 100;

export const DEFAULT_ICONS = {
  knife: "🔪",
  glove: "🧤",
  // Titles take turns with these, space separated.
  titles: "🔥 💎 🚨 😱 💰 👀 ⚡ 🚀",
  // One rule a line: "<text in the item's name> = <emoticon>".
  rare: "Gamma Doppler Emerald = :emeraldgem:",
};

const WEARS = {
  "Factory New": "FN", "Minimal Wear": "MW", "Field-Tested": "FT",
  "Well-Worn": "WW", "Battle-Scarred": "BS",
};
const WEAR_RE = /\s*\((Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)\s*$/;
const RARE_PHASES = ["Emerald", "Ruby", "Sapphire", "Black Pearl"];

const GEM_ICONS = { EMERALD: "💚", RUBY: "❤️", SAPPHIRE: "💙", "BLACK PEARL": "🖤" };

const isGlove = (name) => /Gloves|Hand Wraps/i.test(name);

// 'knives' | 'gloves' | 'skins'
export function categoryOf(name = "") {
  if (!name.includes("★")) return "skins";
  return isGlove(name) ? "gloves" : "knives";
}

// "★ StatTrak™ Karambit | Doppler (Factory New)" → "ST™ Karambit | Doppler (FN)"
export function shortName(name = "") {
  return name
    .replace(/^★\s*/, "")
    .replace(/StatTrak™\s*/, "ST™ ")
    .replace(/\((Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)/, (_, w) => `(${WEARS[w]})`)
    .trim();
}

// Name with the Doppler phase put in front of the wear:
// "Butterfly Knife | Gamma Doppler Emerald (FN)".
export function itemLabel(item) {
  const { name, phase } = sellPriceTarget(item);
  if (!phase) return shortName(name);
  const wear = name.match(WEAR_RE);
  const base = wear ? name.slice(0, wear.index) : name;
  return shortName(`${base} ${phase}${wear ? ` (${wear[1]})` : ""}`);
}

// Short name for the title: "Butterfly EMERALD", "Karambit Doppler P2",
// "Sport Gloves Vice", "AK-47 Vulcan".
export function titleLabel(item) {
  const { name, phase } = sellPriceTarget(item);
  const [weapon, finish = ""] = name.replace(WEAR_RE, "").replace(/^★\s*/, "").replace(/StatTrak™\s*/, "ST ").split(" | ");
  const w = weapon.replace(/ Knife$/, "");
  if (phase) {
    if (RARE_PHASES.includes(phase)) return `${w} ${phase.toUpperCase()}`;
    return `${w} ${finish} ${phase.replace("Phase ", "P")}`.replace(/\s+/g, " ");
  }
  return `${w} ${finish}`.trim();
}

// Lowest fresh listing price (USD) of YouPin / CSFloat, or null.
export function listPrice(prices, item, now = Date.now()) {
  if (!prices) return null;
  const ok = sellPricesFor(prices, item, now).rows.filter((r) => r.state === "ok");
  return ok.length ? Math.min(...ok.map((r) => r.priceUsd)) : null;
}

const money = (n) => `$${n >= 100 ? Math.round(n).toLocaleString("en-US") : n.toFixed(2)}`;

// Whole-inventory figure for the title: $20K, $8.4K, $950.
export function roundTotal(n) {
  if (n >= 9950) return `$${Math.round(n / 1000)}K`;
  if (n >= 1000) return `$${Number((n / 1000).toFixed(1))}K`;
  return `$${Math.round(n)}`;
}

// "Hellraisers (Holo) | Katowice 2015" four times →
// "4x Hellraisers (Holo) Katowice 2015"; different ones are joined with " + ".
// Stickers whose name is unknown are only counted ("2 stickers").
export function stickerText(stickers) {
  const byName = new Map();
  let unnamed = 0;
  for (const s of realApplied(stickers)) {
    const name = String(s?.name || "").replace(/^Sticker \| /, "").replace(/ \| /g, " ").trim();
    if (!name || name === "Sticker") unnamed += 1;
    else byName.set(name, (byName.get(name) || 0) + 1);
  }
  const parts = [...byName]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name, n]) => (n > 1 ? `${n}x ${name}` : name));
  if (unnamed) parts.push(`${unnamed} sticker${unnamed === 1 ? "" : "s"}`);
  return parts.join(" + ");
}

// Held items (not sold, not transactions) grouped by name + wear + phase +
// stickers, so a copy with stickers gets a line of its own.
// Each group: { key, label, stickers, title, category, items, count, price, unit, onHold }.
// `unit` is the per-copy value used for sorting, the $ filter and the title
// total: the listing price, else what it cost, else null (unknown).
export function forumGroups(items, prices, { holds = true, minPrice = 0 } = {}, now = Date.now()) {
  const groups = new Map();
  for (const item of items || []) {
    if (item.sold || item.isTransaction || !item.itemName) continue;
    if (!holds && item.pending) continue;
    const stickers = stickerText(item.stickers);
    const key = `${sellPriceTarget(item).key}#${stickers}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        label: itemLabel(item),
        stickers,
        title: titleLabel(item),
        category: categoryOf(item.itemName),
        items: [],
        price: listPrice(prices, item, now),
      };
      groups.set(key, g);
    }
    g.items.push(item);
  }
  return [...groups.values()]
    .map((g) => {
      const cost = g.items.reduce((s, i) => s + (Number(i.purchasePrice) || 0), 0) / g.items.length;
      // No price and no known cost: value unknown, so it is never filtered out.
      const unit = g.price ?? (cost > 0 ? cost : null);
      return { ...g, count: g.items.length, unit, onHold: g.items.some((i) => i.pending) };
    })
    .filter((g) => !(minPrice > 0) || g.unit == null || g.unit >= minPrice)
    .sort((a, b) => (b.unit ?? -1) - (a.unit ?? -1));
}

// Steam inventory rows (GET /api/inventory/state?steamInventory=1) as items
// for forumGroups. They carry float, stickers and the Doppler paint
// index read from the icon. What was paid comes from the portfolio (same
// assetid, else the average of unsold items with that name); items still in
// trade protection count as "on hold". Copies already marked sold in the
// portfolio are left out, also while the Steam copy still shows them.
export function itemsFromInventory(rows, portfolio = []) {
  const owned = (portfolio || []).filter((i) => !i.sold && !i.isTransaction && i.itemName);
  const soldIds = new Set((portfolio || []).filter((i) => i.sold && i.assetid != null).map((i) => String(i.assetid)));
  const byAsset = new Map(owned.filter((i) => i.assetid != null).map((i) => [String(i.assetid), i]));
  const costByName = new Map();
  for (const i of owned) {
    const k = i.itemName.toLowerCase();
    const c = costByName.get(k) || { sum: 0, n: 0 };
    c.sum += Number(i.purchasePrice) || 0;
    c.n += 1;
    costByName.set(k, c);
  }
  return (rows || []).filter((r) => r?.name && !soldIds.has(String(r.assetid))).map((r) => {
    const mine = byAsset.get(String(r.assetid));
    const c = costByName.get(r.name.toLowerCase());
    return {
      id: `inv-${r.assetid}`,
      assetid: r.assetid,
      itemName: r.name,
      purchasePrice: mine ? mine.purchasePrice : (c ? c.sum / c.n : 0),
      floatValue: r.floatValue,
      paintIndex: r.paintIndex ?? mine?.paintIndex,
      paintSeed: r.paintSeed ?? mine?.paintSeed,
      stickers: r.stickers,
      keychains: r.keychains,
      pending: r.tradable === false,
      sold: false,
    };
  });
}

// Portfolio items with the Doppler phase (and float / stickers when missing)
// taken from the Steam inventory: by assetid, or by name when every copy of
// that name in the inventory has the same phase.
export function withInventoryDetails(items, rows) {
  if (!rows?.length) return items;
  const byAsset = new Map(rows.map((r) => [String(r.assetid), r]));
  const phaseByName = new Map();
  for (const r of rows) {
    if (r.paintIndex == null) continue;
    const k = r.name.toLowerCase();
    phaseByName.set(k, phaseByName.has(k) && phaseByName.get(k) !== r.paintIndex ? null : r.paintIndex);
  }
  return (items || []).map((i) => {
    if (!i.itemName || i.sold) return i;
    const row = i.assetid != null ? byAsset.get(String(i.assetid)) : null;
    const patch = {};
    if (i.paintIndex == null) {
      const pi = row?.paintIndex ?? phaseByName.get(i.itemName.toLowerCase());
      if (pi != null) patch.paintIndex = pi;
    }
    if (row && typeof i.floatValue !== "number" && Number.isFinite(row.floatValue)) patch.floatValue = row.floatValue;
    if (row && typeof i.paintSeed !== "number" && Number.isFinite(row.paintSeed)) patch.paintSeed = row.paintSeed;
    if (row?.stickers?.length && !i.stickers?.length) patch.stickers = row.stickers;
    return Object.keys(patch).length ? { ...i, ...patch } : i;
  });
}

// What the list is made of, as { "name|phase": copies }. Saved when the post is
// copied, so the page can say what came and went since then. By name, not
// assetid: Steam gives an item a new assetid when trade protection ends.
export function heldCounts(items) {
  const out = {};
  for (const i of items || []) {
    if (i.sold || i.isTransaction || !i.itemName) continue;
    const { key } = sellPriceTarget(i);
    out[key] = (out[key] || 0) + 1;
  }
  return out;
}

export function countChanges(before, after) {
  let added = 0;
  let removed = 0;
  for (const key of new Set([...Object.keys(before || {}), ...Object.keys(after || {})])) {
    const d = (after?.[key] || 0) - (before?.[key] || 0);
    if (d > 0) added += d;
    else removed -= d;
  }
  return { added, removed };
}

// A real "Who can send me trade offers" link, or "" when it isn't one.
export function cleanTradeUrl(text = "") {
  const url = String(text || "").trim();
  return /^https:\/\/steamcommunity\.com\/tradeoffer\/new\/?\?partner=\d+(&token=[\w-]+)?$/.test(url) ? url : "";
}

// "Gamma Doppler Emerald = :emeraldgem:" lines → [{ match, icon }].
export function parseRareRules(text = "") {
  return String(text)
    .split("\n")
    .map((line) => line.split("="))
    .filter((p) => p.length >= 2 && p[0].trim() && p.slice(1).join("=").trim())
    .map(([match, ...icon]) => ({ match: match.trim().toLowerCase(), icon: icon.join("=").trim() }));
}

function lineIcon(group, icons, rules) {
  const hay = group.label.toLowerCase();
  const rare = rules.find((r) => hay.includes(r.match));
  if (rare) return rare.icon;
  if (group.category === "knives") return icons.knife || "";
  if (group.category === "gloves") return icons.glove || "";
  return "";
}

// Steam's forum column is about 38 em of text wide and wraps longer rows back
// to the left edge, which breaks the tree. So rows are measured here (Arial
// widths, within 2% of Steam's own font) and kept under this many em after the
// "├── ". Rows under an item start one level further in.
const ROW_EM = 34.5;
const SUBROW_EM = 32.5;
const CHAR_EM = Object.entries({
  "'": 0.19, "ijl": 0.22, "|": 0.26, " \u00a0!,./:;I[]ft": 0.28, "()-r·": 0.33, "ckvsxyzJ": 0.5,
  "+=<>~": 0.58, "FTZ": 0.61, "ABEKPSVXY&": 0.67, "CDHNRUw": 0.72, "GOQ": 0.78, "mM": 0.83, "%": 0.89, "W": 0.94,
}).reduce((map, [chars, em]) => { [...chars].forEach((c) => map.set(c, em)); return map; }, new Map());

export function textEm(text, monospace = false) {
  // A Steam emoticon (:emeraldgem:) shows as one small picture.
  const chars = [...String(text).replace(/:[a-z]\w*:/gi, "🔪")];
  if (monospace) return chars.length * 0.6;
  return chars.reduce((sum, c) => {
    if (c > "\u2fff") return sum + 1.3; // emoji
    return sum + (CHAR_EM.get(c) ?? (c > "\u00ff" ? 1 : 0.56));
  }, 0);
}

// "FURIA (Holo) Copenhagen 2024" → "FURIA Holo CPH 24", with the short names
// traders use.
const SHORT_NAMES = [
  ["Katowice", "Kato"], ["Copenhagen", "CPH"], ["Stockholm", "Sthlm"],
  ["Natus Vincere", "NaVi"], ["Ninjas in Pyjamas", "NiP"], ["Virtus.pro", "VP"],
];
const shortSticker = (t) => SHORT_NAMES
  .reduce((out, [long, short]) => out.replace(long, short), t)
  .replace(/\((Holo|Foil|Glitter|Gold|Lenticular)\)/g, "$1")
  .replace(/ 20(\d\d)$/, " $1");
const stickerCount = (t) => Number(t.match(/^(\d+)(?:x| sticker)/)?.[1] || 1);

// One item as { row, below }: the text after "├── " and any rows under it.
// A row that fits stays whole. One that would wrap follows `opts.longRows`:
// "below" keeps name and numbers and moves stickers and charm to rows under
// the item; "short" shortens sticker names, then leaves the last ones out.
function groupRows(group, opts, icons, rules) {
  const icon = lineIcon(group, icons, rules);
  const label = `${icon ? `${icon} ` : ""}${group.count > 1 ? `${group.count}x ` : ""}${group.label}`;
  const stickers = group.stickers ? group.stickers.split(" + ") : [];
  const facts = [];
  // Fade % / blue %, best first ("Fade 98.2% / 91.0%").
  const patterns = group.items
    .map((i) => patternPercent(i.itemName, i.paintSeed, opts.blueTable))
    .filter(Boolean)
    .sort((a, b) => b.percent - a.percent);
  if (patterns.length) {
    const shown = patterns.slice(0, 3).map((p, n) => (n ? p.text.replace(/^\w+ /, "") : p.text)).join(" / ");
    facts.push(patterns.length > 3 ? `${shown} …` : shown);
  }
  if (opts.floats) {
    const floats = group.items.map((i) => i.floatValue).filter((f) => typeof f === "number").sort((a, b) => a - b);
    if (floats.length) {
      const shown = floats.slice(0, 3).map((f) => f.toFixed(4)).join(" / ");
      facts.push(floats.length > 3 ? `${shown} …` : shown);
    }
  }
  let charm = "";
  if (group.count === 1 && group.items[0].keychains?.length) {
    const name = String(group.items[0].keychains[0]?.name || "").replace(/^Charm \| /, "");
    charm = name && name !== "Charm" ? `${name} charm` : "charm";
  }
  const end = [];
  if (opts.prices && group.price != null) end.push(`${money(group.price)}${group.count > 1 ? " ea" : ""}`);
  if (group.onHold) end.push("on hold");

  const fits = (text, em = ROW_EM) => textEm(text, opts.monospace) <= em;
  const build = (list, charmText) => [
    `${label}${list.length ? ` (${list.join(" + ")})` : ""}`, ...facts, charmText, ...end,
  ].filter(Boolean).join(" · ");

  const whole = build(stickers, charm);
  if (fits(whole)) return { row: whole, below: [] };

  if (opts.longRows === "short") {
    const short = stickers.map(shortSticker);
    const tries = [build(short, charm), build(short, charm && "charm")];
    for (let keep = short.length - 1; keep > 0; keep--) {
      const left = short.slice(keep).reduce((n, t) => n + stickerCount(t), 0);
      tries.push(build([...short.slice(0, keep), `${left} more`], charm && "charm"));
    }
    const total = short.reduce((n, t) => n + stickerCount(t), 0);
    if (total) tries.push(build([count(total, "sticker")], charm && "charm"));
    return { row: tries.find((t) => fits(t)) || tries[tries.length - 1], below: [] };
  }

  const head = [label, ...facts, ...end];
  const moved = [];
  while (head.length > 1 && !fits(head.join(" · "))) moved.unshift(head.pop());
  // Stickers fill rows up to the width, breaking only between two stickers.
  const below = [];
  const add = (text, glue) => {
    const joined = below.length ? `${below[below.length - 1]}${glue}${text}` : text;
    if (below.length && fits(joined, SUBROW_EM)) below[below.length - 1] = joined;
    else below.push(text);
  };
  moved.forEach((t) => add(t, " · "));
  stickers.forEach((t, i) => add(t, i ? " + " : " · "));
  if (charm) add(charm, " · ");
  return { row: head.join(" · "), below };
}

const SECTIONS = [
  { id: "knives", label: "KNIVES", icon: "knife" },
  { id: "gloves", label: "GLOVES", icon: "glove" },
  { id: "skins", label: "SKINS", icon: null },
];

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const copies = (groups) => groups.reduce((s, g) => s + g.count, 0);

// The directory tree. Outside a [code] box Steam squashes runs of spaces, so
// the indent uses no-break spaces unless `monospace` is set.
export function inventoryTree(groups, opts = {}) {
  const icons = { ...DEFAULT_ICONS, ...(opts.icons || {}) };
  const rules = parseRareRules(icons.rare);
  const sections = SECTIONS
    .map((s) => ({ ...s, groups: groups.filter((g) => g.category === s.id) }))
    .filter((s) => s.groups.length);
  const sp = opts.monospace ? " " : " ";
  // Where a "│" would be under a last row. Outside [code] it is about two
  // no-break spaces wide.
  const gap = opts.monospace ? sp : sp.repeat(2);
  const lines = ["inventory/"];
  sections.forEach((s, si) => {
    const last = si === sections.length - 1;
    const icon = s.icon ? icons[s.icon] : "";
    lines.push(`${last ? "└──" : "├──"} ${icon ? `${icon} ` : ""}${s.label} (${copies(s.groups)})`);
    const pad = (last ? gap : "│") + sp.repeat(3);
    s.groups.forEach((g, gi) => {
      const lastItem = gi === s.groups.length - 1;
      const { row, below } = groupRows(g, opts, icons, rules);
      lines.push(`${pad}${lastItem ? "└──" : "├──"} ${row}`);
      const subPad = `${pad}${lastItem ? gap : "│"}${sp.repeat(3)}`;
      below.forEach((t, i) => lines.push(`${subPad}${i === below.length - 1 ? "└──" : "├──"} ${t}`));
    });
  });
  return lines.join("\n");
}

const fit = (t) => (t.length > TITLE_MAX ? `${t.slice(0, TITLE_MAX - 1)}…` : t);
const SHORT_TITLE = 60;
const totalOf = (groups) => groups.reduce((s, g) => s + (g.unit || 0) * g.count, 0);

// Short clickbait titles, one per style (the shuffle button steps through
// them). They lead with the most valuable item and the total, because the forum
// list cuts long titles, and each has its own emotes from `icons.titles`.
export function titleOptions(groups, icons = DEFAULT_ICONS) {
  if (!groups.length) return [];
  const pool = String(icons.titles || "").split(/\s+/).filter(Boolean);
  const e = (i) => (pool.length ? pool[i % pool.length] : "");
  const names = [...new Set(groups.map((g) => g.title))];
  const gem = Object.entries(GEM_ICONS).find(([k]) => names[0].endsWith(k))?.[1];
  const hero = pool.length && gem ? `${names[0]} ${gem}` : names[0];
  const total = roundTotal(totalOf(groups));
  const more = copies(groups) - 1;
  const two = names[1] ? `${e(0)} ${names[0]} + ${names[1]} ${e(1)} ${total} INV` : "";
  const out = [
    two && two.length <= SHORT_TITLE ? two : `${e(0)} ${hero} ${e(1)} ${total} INV`,
    `${e(2)} [H] ${hero} [W] OFFERS ${e(2)}`,
    `${e(3)} ${total} INVENTORY ${e(3)} ${hero}${more > 0 ? " & MORE" : ""}`,
    `${e(4)} ${total} ${e(4)} ALL UP FOR TRADE`,
    `${e(5)} WHO WANTS THIS ${hero}? ${e(5)}`,
    `${e(6)} ${hero}${more > 0 ? ` + ${count(more, "SKIN", "SKINS")}` : ""} ${e(7)} SEND OFFER`,
  ];
  return [...new Set(out.map((t) => fit(t.replace(/\s+/g, " ").trim())))];
}

// BBCode body for the post.
export function forumBody(groups, opts = {}) {
  const icons = { ...DEFAULT_ICONS, ...(opts.icons || {}) };
  const knives = copies(groups.filter((g) => g.category === "knives"));
  const gloves = copies(groups.filter((g) => g.category === "gloves"));
  const skins = copies(groups) - knives - gloves;
  const headline = [
    knives && count(knives, "KNIFE", "KNIVES"),
    gloves && count(gloves, "GLOVE", "GLOVES"),
    skins && count(skins, "SKIN", "SKINS"),
  ].filter(Boolean).join(" ✦ ");
  const fire = String(icons.titles || "").split(/\s+/)[0];
  // The trade link opens and closes the post.
  const url = cleanTradeUrl(opts.tradeUrl);
  const tradeLine = url && `[h2]➤ [url=${url}]SEND ME A TRADE OFFER[/url][/h2]`;
  const tree = inventoryTree(groups, opts);

  const lines = [
    ...(tradeLine ? [tradeLine, ""] : []),
    `[h1]${[fire, headline, "✦ ALL UP FOR TRADE", fire].filter(Boolean).join(" ")}[/h1]`,
    "[b]➤ Everything below is tradable. Send your best offer, quick replies guaranteed.[/b]",
    "",
    ...(opts.monospace ? ["[code]", tree, "[/code]"] : [tree]),
    "",
    "[hr][/hr]",
    "[h2]✔ What I'm looking for[/h2]",
    "[list]",
    ...(opts.wants || ["Overpay in skins or keys", "Upgrades to knives / gloves", "Fair quick-sell offers"]).map((w) => `[*] ${w}`),
    "[/list]",
  ];
  if (opts.note?.trim()) lines.push("", opts.note.trim());
  lines.push("", opts.prices
    ? "[i]No lowballs, no scam links. Prices are the lowest YouPin / CSFloat listings.[/i]"
    : "[i]No lowballs, no scam links.[/i]");
  lines.push("", tradeLine || "[h2]➤ Add me or comment with your offer[/h2]");
  return lines.join("\n");
}

// The CS2 trading forum; "Start a New Discussion" is on this page.
export const CS2_TRADING_FORUM_URL = "https://steamcommunity.com/app/730/tradingforum/";
