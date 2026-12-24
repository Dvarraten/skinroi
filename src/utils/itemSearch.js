// Item name search for the Add item field. Plain functions, no React, so the
// ranking can be unit tested (itemSearch.test.js).
//
// Every item in items.json becomes one entry with its full market name, plus
// one entry per Doppler / Gamma Doppler phase ("★ Karambit | Doppler Phase 2
// (Factory New)"), since the site prices phases apart (shared/dopplerPhase.js).
//
// A query is split into words and every word has to match a word of the name:
// the same word, the start of one ("redl" → Redline), or a short form we add
// per entry (fn / mw / ft / ww / bs, st for StatTrak™, sv for Souvenir, p2 for
// Phase 2, bp for Black Pearl, deagle, bfk, knife, gloves, and initials such as
// mf for Marble Fade). Word order doesn't matter, so "redline ak ft" works.
// Typing "st" or "souvenir" is the only way StatTrak™ / Souvenir copies rank
// first; otherwise the normal copy comes first.

const EXTERIORS = [
  ["Factory New", "fn"],
  ["Minimal Wear", "mw"],
  ["Field-Tested", "ft"],
  ["Well-Worn", "ww"],
  ["Battle-Scarred", "bs"],
];
const EXTERIOR_ABBR = Object.fromEntries(EXTERIORS);
const EXTERIOR_ORDER = Object.fromEntries(EXTERIORS.map(([name], i) => [name, i]));

const DOPPLER_PHASES = ["Phase 1", "Phase 2", "Phase 3", "Phase 4", "Ruby", "Sapphire", "Black Pearl"];
const GAMMA_PHASES = ["Phase 1", "Phase 2", "Phase 3", "Phase 4", "Emerald"];

// Short names people type for weapons.
const WEAPON_ALIASES = {
  "Desert Eagle": ["deagle"],
  "Butterfly Knife": ["bfk", "butter"],
  "M9 Bayonet": ["m9"],
  "Huntsman Knife": ["hunts"],
  "Shadow Daggers": ["daggers", "sd"],
  "Glock-18": ["glock"],
  "R8 Revolver": ["revolver", "r8"],
  "Zeus x27": ["zeus"],
  "CZ75-Auto": ["cz", "cz75"],
};

// Query words that ask for a StatTrak™ / Souvenir / Doppler phase copy.
const STATTRAK_WORDS = new Set(["st", "stat", "statt", "stattr", "stattra", "stattrak"]);
const SOUVENIR_WORDS = new Set(["sv", "souv", "souve", "souven", "souveni", "souvenir"]);
const PHASE_WORDS = /^(p[1-4]|ph[1-4]?|phase|ruby|sap\w*|bp|black|pearl|em\w*)$/;

export function normalize(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[★™]/g, " ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\u00c0-\uffff]+/g, " ")
    .trim();
}

const words = (s) => normalize(s).split(" ").filter(Boolean);
const initials = (s) => {
  const w = words(s);
  return w.length >= 2 ? w.map((x) => x[0]).join("") : null;
};

// One searchable entry.
function makeEntry(name, item, phase = null) {
  const tokens = new Set(words(name));
  // "AK-47" → also "ak47", "M4A1-S" → "m4a1s", so both spellings match.
  for (const part of String(name).toLowerCase().split(/[\s|()★™]+/)) {
    if (part.includes("-")) tokens.add(part.replace(/[^a-z0-9]/g, ""));
  }
  if (item.exterior && EXTERIOR_ABBR[item.exterior]) tokens.add(EXTERIOR_ABBR[item.exterior]);
  if (item.stattrak) tokens.add("st");
  if (item.souvenir) tokens.add("sv");
  const weapon = item.weapon || "";
  for (const a of WEAPON_ALIASES[weapon] || []) tokens.add(a);
  if (String(name).startsWith("★") && weapon) {
    tokens.add(/Gloves|Hand Wraps/.test(weapon) ? "gloves" : "knife");
  }
  // Initials ("mf" Marble Fade, "tt" Tiger Tooth) match only as a whole word
  // and a little weaker than a real word, so "st" still means StatTrak™.
  const abbrs = new Set();
  for (const s of [weapon, item.finish, phase]) {
    const i = s && initials(s);
    if (i && !tokens.has(i)) abbrs.add(i);
  }
  // The item's first part (the weapon, or "Charm" / the agent's name): a
  // match there ranks a bit higher, so "kara" puts Karambit before charms.
  const lead = new Set(words(weapon || String(name).split("|")[0]));
  if (phase) {
    const m = phase.match(/^Phase ([1-4])$/);
    if (m) { tokens.add(`p${m[1]}`); tokens.add(`ph${m[1]}`); }
  }
  const base = item.exterior ? String(name).replace(` (${item.exterior})`, "") : String(name);
  return {
    name,
    norm: normalize(name),
    base,
    baseLen: normalize(base).length,
    tokens: [...tokens],
    abbrs: [...abbrs],
    lead,
    exterior: item.exterior || null,
    wearOrder: item.exterior ? EXTERIOR_ORDER[item.exterior] ?? 9 : -1,
    stattrak: !!item.stattrak,
    souvenir: !!item.souvenir,
    phase,
    image: item.image || null,
    color: item.color || null,
  };
}

// items.json object → array of entries. Built once per session.
export function buildSearchIndex(itemsData) {
  const out = [];
  for (const [key, item] of Object.entries(itemsData || {})) {
    const name = item["full-name"] || key;
    out.push(makeEntry(name, item));
    const phases = item.finish === "Doppler" ? DOPPLER_PHASES
      : item.finish === "Gamma Doppler" ? GAMMA_PHASES : null;
    if (phases) {
      for (const p of phases) {
        out.push(makeEntry(name.replace(`| ${item.finish}`, `| ${item.finish} ${p}`), item, p));
      }
    }
  }
  return out;
}

// How well one query word matches an entry: 3 for a whole word, 1–2 for the
// start of a word (more for a longer share of it), 0.5 for a piece inside a
// word ("line" in Redline, 3+ letters only), 2.5 for initials, 0 for no
// match.
// A match in the item's first part (the weapon) gets 0.3 more.
function wordScore(entry, q) {
  let best = 0;
  for (const t of entry.tokens) {
    let s = 0;
    if (t === q) s = 3;
    else if (t.startsWith(q)) s = 1 + q.length / t.length;
    if (s && entry.lead.has(t)) s += 0.3;
    if (s > best) best = s;
  }
  if (best) return best;
  if (entry.abbrs.includes(q)) return 2.5;
  if (q.length >= 3 && entry.norm.includes(q)) return 0.5;
  return 0;
}

// ── Filtering a list the user already has (Portfolio, Trades, Snipes) ──────
// Same short forms as above, but for one name without items.json: the weapon,
// finish and wear are read from the name itself.
const entryCache = new Map();
const CACHE_MAX = 5000;

function entryForName(name, phase) {
  const key = `${name}|${phase || ""}`;
  const hit = entryCache.get(key);
  if (hit) return hit;
  const wear = EXTERIORS.find(([w]) => name.endsWith(`(${w})`))?.[0] || null;
  const plain = (wear ? name.slice(0, name.lastIndexOf("(")) : name).trim();
  const [first, finish = null] = plain.split(" | ");
  const weapon = first.replace(/★|StatTrak™|Souvenir /g, " ").replace(/\s+/g, " ").trim();
  const entry = makeEntry(name, {
    exterior: wear, weapon, finish,
    stattrak: name.includes("StatTrak™"), souvenir: name.startsWith("Souvenir "),
  }, phase || null);
  if (phase) for (const w of words(phase)) entry.tokens.push(w);
  if (entryCache.size >= CACHE_MAX) entryCache.clear();
  entryCache.set(key, entry);
  return entry;
}

// Does a name match everything typed? Every word has to match a word of the
// name ("ak red ft", "bfk"), its Doppler phase, or one of `extra` (a note, a
// paint seed). An empty query matches everything.
export function matchesItem(query, name, { phase = null, extra = [] } = {}) {
  const qWords = words(query);
  if (!qWords.length) return true;
  const entry = entryForName(String(name || ""), phase);
  const rest = extra.map((x) => normalize(x)).filter(Boolean);
  return qWords.every((q) => wordScore(entry, q) > 0 || rest.some((x) => x.includes(q)));
}

// Query → ranked entries (at most `limit`).
export function searchItems(index, query, limit = 40) {
  const qNorm = normalize(query);
  if (!index || !qNorm) return [];
  const qWords = [...new Set(qNorm.split(" "))];
  const wantsSt = qWords.some((w) => STATTRAK_WORDS.has(w));
  const wantsSv = qWords.some((w) => SOUVENIR_WORDS.has(w));
  const wantsPhase = qWords.some((w) => PHASE_WORDS.test(w));

  const hits = [];
  for (const e of index) {
    let score = 0;
    let ok = true;
    for (const q of qWords) {
      const s = wordScore(e, q);
      if (!s) { ok = false; break; }
      score += s;
    }
    if (!ok) continue;
    if (e.norm === qNorm) score += 100;
    if (e.stattrak && !wantsSt) score -= 1.5;
    if (e.souvenir && !wantsSv) score -= 2;
    if (e.phase && !wantsPhase) score -= 0.5;
    hits.push({ e, score });
  }
  hits.sort((a, b) =>
    b.score - a.score
    || a.e.baseLen - b.e.baseLen
    || a.e.base.localeCompare(b.e.base)
    || a.e.wearOrder - b.e.wearOrder);
  return hits.slice(0, limit).map((h) => h.e);
}

// Smaller Steam picture for the result list.
export function thumbUrl(url) {
  if (!url) return null;
  return /\/economy\/image\/[^/]+$/.test(url) ? `${url}/96fx96f` : url;
}
