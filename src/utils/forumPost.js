// Builds a ready-to-paste Steam Community trading forum post (title + BBCode
// body) from the items the user holds. Used by the owner-only Forum post page
// (pages/ForumPostPage.jsx). Pure: reads items, never changes them.
//
// Steam's forums drop most 4-byte emoji (🔥, 💎 ...) when a post is saved, so
// the post only uses symbols from the Basic Multilingual Plane, which Steam
// keeps: ★ ✦ ⚡ ✔ ➤ ► ♦ ❗ ✪ and the box-drawing characters for the tree.
import { sellPricesFor } from "./sellPrices";
import { displayPhase } from "../shared/dopplerPhase";

export const TITLE_MAX = 100;

const WEARS = {
  "Factory New": "FN", "Minimal Wear": "MW", "Field-Tested": "FT",
  "Well-Worn": "WW", "Battle-Scarred": "BS",
};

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

// Name without wear, for titles: "Karambit | Doppler".
const titleName = (name) => shortName(name).replace(/\s*\((FN|MW|FT|WW|BS)\)\s*$/, "");

// Lowest fresh listing price (USD) of YouPin / CSFloat, or null.
export function listPrice(prices, item, now = Date.now()) {
  if (!prices) return null;
  const ok = sellPricesFor(prices, item, now).rows.filter((r) => r.state === "ok");
  return ok.length ? Math.min(...ok.map((r) => r.priceUsd)) : null;
}

const money = (n) => `$${n >= 100 ? Math.round(n).toLocaleString("en-US") : n.toFixed(2)}`;

// Sort key: listing price, else what it cost.
const worth = (r) => r.price ?? (Number(r.item.purchasePrice) || 0);

// Held items (not sold, not transactions), each with category and price.
// Items on trade hold are kept and flagged, since they can be traded later.
export function forumRows(items, prices, now = Date.now()) {
  return (items || [])
    .filter((i) => !i.sold && !i.isTransaction && i.itemName)
    .map((i) => ({
      item: i,
      category: categoryOf(i.itemName),
      price: listPrice(prices, i, now),
      onHold: !!i.pending,
    }))
    .sort((a, b) => worth(b) - worth(a));
}

function rowText(row, opts) {
  const { item } = row;
  const parts = [shortName(item.itemName)];
  const phase = displayPhase(item);
  if (phase) parts[0] += ` ${phase}`;
  if (opts.floats && typeof item.floatValue === "number") parts.push(`${item.floatValue.toFixed(4)}`);
  if (opts.floats && typeof item.paintSeed === "number") parts.push(`seed ${item.paintSeed}`);
  const stickers = item.stickers?.length || 0;
  if (stickers) parts.push(`${stickers} sticker${stickers === 1 ? "" : "s"}`);
  if (item.keychains?.length) parts.push("charm");
  if (opts.prices && row.price != null) parts.push(money(row.price));
  if (row.onHold) parts.push("on hold");
  return parts.join(" · ");
}

const SECTIONS = [
  { id: "knives", label: "★ KNIVES" },
  { id: "gloves", label: "★ GLOVES" },
  { id: "skins", label: "⚡ SKINS" },
];

// The directory tree, plain text (goes inside [code] so it stays aligned).
export function inventoryTree(rows, opts = {}) {
  const groups = SECTIONS
    .map((s) => ({ ...s, rows: rows.filter((r) => r.category === s.id) }))
    .filter((g) => g.rows.length);
  const lines = ["inventory/"];
  groups.forEach((g, gi) => {
    const lastGroup = gi === groups.length - 1;
    lines.push(`${lastGroup ? "└──" : "├──"} ${g.label} (${g.rows.length})`);
    const pad = lastGroup ? "    " : "│   ";
    g.rows.forEach((r, ri) => {
      lines.push(`${pad}${ri === g.rows.length - 1 ? "└──" : "├──"} ${rowText(r, opts)}`);
    });
  });
  return lines.join("\n");
}

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// Clickbait titles in the trading forum's [H] / [W] convention. `variant`
// picks one (the page's shuffle button steps through them).
export function titleOptions(rows) {
  const knives = rows.filter((r) => r.category === "knives");
  const gloves = rows.filter((r) => r.category === "gloves");
  const top = rows[0];
  const lowFloat = rows
    .filter((r) => typeof r.item.floatValue === "number" && r.item.floatValue < 0.03)
    .sort((a, b) => a.item.floatValue - b.item.floatValue)[0];
  const bigs = [...knives, ...gloves].slice(0, 2).map((r) => titleName(r.item.itemName));
  const total = rows.length;

  const out = [];
  if (bigs.length) out.push(`★ [H] ${bigs.join(" + ")} + ${count(Math.max(0, total - bigs.length), "skin")} ★ [W] Offers ⚡`);
  if (lowFloat) out.push(`⚡ LOW FLOAT ${titleName(lowFloat.item.itemName)} (${lowFloat.item.floatValue.toFixed(4)}) ✦ [W] Offers / Overpay`);
  if (top) out.push(`❗ CLEARING INVENTORY ❗ ${titleName(top.item.itemName)} & more ✦ Fast trades ✔`);
  if (knives.length || gloves.length) {
    const kg = [knives.length && count(knives.length, "knife", "knives"), gloves.length && count(gloves.length, "glove")].filter(Boolean).join(" + ");
    out.push(`✦ [H] ${kg} ✦ ${count(total, "item")} ✦ [W] Your best offer ➤`);
  }
  out.push(`★ [H] ${count(total, "skin")} — everything must go ★ [W] Offers ⚡`);
  return [...new Set(out)].map((t) => (t.length > TITLE_MAX ? `${t.slice(0, TITLE_MAX - 1)}…` : t));
}

// BBCode body for the post.
export function forumBody(rows, opts = {}) {
  const knives = rows.filter((r) => r.category === "knives").length;
  const gloves = rows.filter((r) => r.category === "gloves").length;
  const skins = rows.length - knives - gloves;
  const headline = [
    knives && count(knives, "KNIFE", "KNIVES"),
    gloves && count(gloves, "GLOVE"),
    skins && count(skins, "SKIN"),
  ].filter(Boolean).join(" ✦ ");

  const lines = [
    `[h1]★ ${headline} ✦ ALL UP FOR TRADE ★[/h1]`,
    `[b]➤ Everything below is tradable. Send your best offer, quick replies guaranteed.[/b]`,
    "",
    "[code]",
    inventoryTree(rows, opts),
    "[/code]",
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

// Steam's "start a new discussion" page for the CS2 trading forum.
export const CS2_TRADING_FORUM_URL = "https://steamcommunity.com/app/730/tradingforum/";
