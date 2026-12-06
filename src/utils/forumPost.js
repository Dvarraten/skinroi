// Builds a ready-to-paste Steam Community trading forum post (title + BBCode
// body) from the items the user holds. Used by the owner-only Forum post page
// (pages/ForumPostPage.jsx). Pure: reads items, never changes them.
//
// Copies of the same item (same name, wear and Doppler phase) are grouped
// into one line ("2x ..."). Items worth less than `minPrice` are left out.
// Icons are the user's own: emoji (🔪 🧤 🔥) and Steam emoticons such as
// :emeraldgem:, which Steam shows when the poster owns that emoticon.
import { sellPricesFor } from "./sellPrices";
import { sellPriceTarget } from "../shared/dopplerPhase";

export const TITLE_MAX = 100;

export const DEFAULT_ICONS = {
  knife: "🔪",
  glove: "🧤",
  title: "🔥",
  // One rule a line: "<text in the item's name> = <emoticon>".
  rare: "Gamma Doppler Emerald = :emeraldgem:",
};

const WEARS = {
  "Factory New": "FN", "Minimal Wear": "MW", "Field-Tested": "FT",
  "Well-Worn": "WW", "Battle-Scarred": "BS",
};
const WEAR_RE = /\s*\((Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)\s*$/;
const RARE_PHASES = ["Emerald", "Ruby", "Sapphire", "Black Pearl"];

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

// Whole-inventory figure for the title: $20,000, $8,400, $950.
export function roundTotal(n) {
  if (n >= 1000) return `$${(Math.round(n / 100) * 100).toLocaleString("en-US")}`;
  return `$${Math.round(n)}`;
}

// Held items (not sold, not transactions) grouped by name + wear + phase.
// Each group: { key, label, title, category, items, count, price, unit, onHold }.
// `unit` is the per-copy value used for sorting, the $ filter and the title
// total: the listing price, else what it cost.
export function forumGroups(items, prices, { holds = true, minPrice = 0 } = {}, now = Date.now()) {
  const groups = new Map();
  for (const item of items || []) {
    if (item.sold || item.isTransaction || !item.itemName) continue;
    if (!holds && item.pending) continue;
    const key = sellPriceTarget(item).key;
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        label: itemLabel(item),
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
      return { ...g, count: g.items.length, unit: g.price ?? cost, onHold: g.items.some((i) => i.pending) };
    })
    .filter((g) => !(minPrice > 0) || g.unit >= minPrice)
    .sort((a, b) => b.unit - a.unit);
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

function groupText(group, opts, icons, rules) {
  const icon = lineIcon(group, icons, rules);
  const parts = [`${icon ? `${icon} ` : ""}${group.count > 1 ? `${group.count}x ` : ""}${group.label}`];
  const one = group.items[0];
  if (opts.floats) {
    const floats = group.items.map((i) => i.floatValue).filter((f) => typeof f === "number").sort((a, b) => a - b);
    if (floats.length) {
      const shown = floats.slice(0, 3).map((f) => f.toFixed(4)).join(" / ");
      parts.push(floats.length > 3 ? `${shown} …` : shown);
    }
    if (group.count === 1 && typeof one.paintSeed === "number") parts.push(`seed ${one.paintSeed}`);
  }
  if (group.count === 1) {
    const stickers = one.stickers?.length || 0;
    if (stickers) parts.push(`${stickers} sticker${stickers === 1 ? "" : "s"}`);
    if (one.keychains?.length) parts.push("charm");
  }
  if (opts.prices && group.price != null) parts.push(`${money(group.price)}${group.count > 1 ? " ea" : ""}`);
  if (group.onHold) parts.push("on hold");
  return parts.join(" · ");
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
  const lines = ["inventory/"];
  sections.forEach((s, si) => {
    const last = si === sections.length - 1;
    const icon = s.icon ? icons[s.icon] : "";
    lines.push(`${last ? "└──" : "├──"} ${icon ? `${icon} ` : ""}${s.label} (${copies(s.groups)})`);
    const pad = (last ? sp : "│") + sp.repeat(3);
    s.groups.forEach((g, gi) => {
      lines.push(`${pad}${gi === s.groups.length - 1 ? "└──" : "├──"} ${groupText(g, opts, icons, rules)}`);
    });
  });
  return lines.join("\n");
}

const fit = (t) => (t.length > TITLE_MAX ? `${t.slice(0, TITLE_MAX - 1)}…` : t);
const totalOf = (groups) => groups.reduce((s, g) => s + g.unit * g.count, 0);

// Main title: "🔥 $20,000 inv - Butterfly EMERALD, Karambit RUBY, etc 🔥",
// as many of the most valuable items (knives and gloves first) as fit.
export function mainTitle(groups, icons = DEFAULT_ICONS) {
  const fire = icons.title ? `${icons.title} ` : "";
  const end = icons.title ? ` ${icons.title}` : "";
  const ordered = [
    ...groups.filter((g) => g.category !== "skins"),
    ...groups.filter((g) => g.category === "skins"),
  ];
  const head = `${fire}${roundTotal(totalOf(groups))} inv - `;
  const names = [];
  for (const g of ordered) {
    const name = g.count > 1 ? `${g.count}x ${g.title}` : g.title;
    const more = names.length + 1 < ordered.length ? ", etc" : "";
    if ((head + [...names, name].join(", ") + more + end).length > TITLE_MAX) break;
    names.push(name);
  }
  const rest = names.length < ordered.length ? ", etc" : "";
  return fit(`${head}${names.join(", ")}${rest}${end}`);
}

// The main title first, then a few other clickbait styles (shuffle button).
export function titleOptions(groups, icons = DEFAULT_ICONS) {
  if (!groups.length) return [];
  const fire = icons.title || "";
  const wrap = (t) => (fire ? `${fire} ${t} ${fire}` : t);
  const big = groups.filter((g) => g.category !== "skins").slice(0, 2).map((g) => g.title);
  const total = roundTotal(totalOf(groups));
  const n = copies(groups);
  const out = [mainTitle(groups, icons)];
  if (big.length) out.push(wrap(`[H] ${big.join(" + ")} + ${count(Math.max(0, n - big.length), "more skin")} [W] Offers`));
  out.push(wrap(`CLEARING ${total} INVENTORY - ${groups[0].title} & more - fast trades`));
  out.push(wrap(`[H] ${count(n, "skin")} worth ${total} [W] Your best offer`));
  return [...new Set(out.map(fit))];
}

// BBCode body for the post.
export function forumBody(groups, opts = {}) {
  const icons = { ...DEFAULT_ICONS, ...(opts.icons || {}) };
  const knives = copies(groups.filter((g) => g.category === "knives"));
  const gloves = copies(groups.filter((g) => g.category === "gloves"));
  const skins = copies(groups) - knives - gloves;
  const headline = [
    knives && count(knives, "KNIFE", "KNIVES"),
    gloves && count(gloves, "GLOVE"),
    skins && count(skins, "SKIN"),
  ].filter(Boolean).join(" ✦ ");
  const fire = icons.title || "";
  const tree = inventoryTree(groups, opts);

  const lines = [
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
  if (opts.tradeUrl?.trim()) {
    lines.push("", `[h2]➤ [url=${opts.tradeUrl.trim()}]SEND ME A TRADE OFFER[/url][/h2]`);
  } else {
    lines.push("", "[h2]➤ Add me or comment with your offer[/h2]");
  }
  lines.push(opts.prices
    ? "[i]No lowballs, no scam links. Prices are the lowest YouPin / CSFloat listings.[/i]"
    : "[i]No lowballs, no scam links.[/i]");
  return lines.join("\n");
}

// The CS2 trading forum; "Start a New Discussion" is on this page.
export const CS2_TRADING_FORUM_URL = "https://steamcommunity.com/app/730/tradingforum/";
