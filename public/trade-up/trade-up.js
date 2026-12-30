// The trade up calculator. The sums are done by lib/tradeUp.js, a copy of
// src/shared (scripts/copy-pattern-lib.js). A contract lives in the address
// after the #, so nothing is sent anywhere when it changes.
// Loaded in load(), so that a file that doesn't come is a message and not a page
// that says "Loading" for ever.
let RARITIES;
let COVERT, WEAR_NAMES, aheadChance, averageFor, contractFromHash, contractSize, contractToHash, evaluate;
let inputKind, inputProblem, openCatalog, priceOf, resultsOf, wearOf, wearsOf;

async function loadMaths() {
  const [facts, maths] = await Promise.all([import('/pattern-tools/lib/skinFacts.js'), import('/pattern-tools/lib/tradeUp.js')]);
  ({ RARITIES } = facts);
  ({
    COVERT, WEAR_NAMES, aheadChance, averageFor, contractFromHash, contractSize, contractToHash, evaluate,
    inputKind, inputProblem, openCatalog, priceOf, resultsOf, wearOf, wearsOf,
  } = maths);
}

const MAX_ROWS = 10;
const MAX_HITS = 30;
// What after the # is a contract.
const CONTRACT_HASH = /^#(st=|i=)/;
const FIRST_OUTCOMES = 24;

const root = document.getElementById('trade-up');
const $ = (name) => root.querySelector(`[data-${name}]`);
const rarityColors = root.dataset.rarity.split(',');
const search = document.getElementById('tu-q');
const listbox = document.getElementById('tu-list');
const typeButtons = [...root.querySelectorAll('[data-st]')];

let catalog = null;
let images = {};
let rows = []; // the contract: { skin, float, count, souvenir, price }
let statTrak = false;
let showAll = false;
let hits = [];
let active = -1;

function element(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
  node.append(...children);
  return node;
}

const usd = (cents) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const signed = (cents) => `${Math.round(cents) > 0 ? '+' : Math.round(cents) < 0 ? '-' : ''}${usd(Math.abs(cents))}`;
const percent = (share, digits = 1) => (share > 0 && share < 0.001 ? '<0.1%' : `${Number((share * 100).toFixed(digits))}%`);
const middle = ({ from, to }) => Number(((from + to) / 2).toFixed(6));
const total = () => rows.reduce((n, r) => n + r.count, 0);
const kindNow = () => (statTrak ? 'statTrak' : 'normal');
const notice = (text) => { $('notice').textContent = text; };

function picture(skin) {
  const img = element('img', { alt: '', width: '128', height: '96', loading: 'lazy', 'data-slug': skin.slug });
  // A broken picture is worse than an empty box.
  img.addEventListener('error', () => { img.hidden = true; });
  if (images[skin.slug]) img.src = `https://community.akamai.steamstatic.com/economy/image/${images[skin.slug]}/128fx96f`;
  const box = element('span', { class: 'tu-pic' }, img);
  box.style.setProperty('--rarity', rarityColors[skin.tier] || 'transparent');
  return box;
}

// ── Search ──────────────────────────────────────────────────────────────────

// The wear where the skin is cheapest right now, the first one when none is listed.
function cheapestWear(skin) {
  const listed = wearsOf(skin)
    .map((w) => ({ ...w, price: priceOf(skin, kindNow(), middle(w)).price }))
    .sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  return listed[0];
}

// "ak47" and "queens gambit" find AK-47 and Queen's Gambit.
const squeeze = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

function find(query) {
  const words = query.split(/[\s|]+/).map(squeeze).filter(Boolean);
  if (!words.length) return null;
  const tier = rows[0]?.skin.tier;
  const found = catalog.skins.filter((skin) => {
    if (tier != null && skin.tier !== tier) return false;
    if (!resultsOf(skin, statTrak).length) return false;
    const text = squeeze(`${skin.name} ${skin.set.name} ${RARITIES[skin.tier]}`);
    return words.every((w) => text.includes(w));
  });
  // Matches in the skin's own name before those in a collection or rarity.
  const own = (skin) => (words.every((w) => squeeze(skin.name).includes(w)) ? 0 : 1);
  return found.sort((a, b) => own(a) - own(b) || a.name.localeCompare(b.name));
}

function closeList() {
  listbox.hidden = true;
  search.setAttribute('aria-expanded', 'false');
  search.removeAttribute('aria-activedescendant');
  active = -1;
}

function mark(index) {
  active = index;
  [...listbox.querySelectorAll('button')].forEach((b, i) => b.setAttribute('aria-selected', String(i === index)));
  const chosen = listbox.querySelectorAll('button')[index];
  if (!chosen) return search.removeAttribute('aria-activedescendant');
  search.setAttribute('aria-activedescendant', chosen.id);
  return chosen.scrollIntoView({ block: 'nearest' });
}

function openList() {
  const found = catalog && find(search.value);
  if (!found) return closeList();
  hits = found.slice(0, MAX_HITS);
  listbox.textContent = '';
  hits.forEach((skin, i) => {
    const wear = cheapestWear(skin);
    const button = element('button', { type: 'button', role: 'option', id: `tu-hit-${i}`, tabindex: '-1', 'aria-selected': 'false' },
      picture(skin),
      element('span', { class: 'tu-name' }, element('strong', {}, skin.name), element('small', {}, `${skin.set.name} · ${RARITIES[skin.tier]}`)),
      element('span', { class: 'tu-price' }, wear?.price ? usd(wear.price) : 'No listing'));
    // The field keeps the focus, so the list doesn't close before the click.
    button.addEventListener('mousedown', (e) => e.preventDefault());
    button.addEventListener('click', () => add(skin));
    listbox.append(button);
  });
  const tier = rows[0]?.skin.tier;
  if (!hits.length) listbox.append(element('p', {}, tier == null ? 'No skin found.' : `No ${RARITIES[tier]} skin found.`));
  if (found.length > hits.length) listbox.append(element('p', {}, `${hits.length} of ${found.length}. Type more.`));
  listbox.hidden = false;
  search.setAttribute('aria-expanded', 'true');
  listbox.scrollTop = 0;
  return mark(hits.length ? 0 : -1);
}

search.addEventListener('input', openList);
search.addEventListener('focus', openList);
search.addEventListener('blur', (e) => { if (!listbox.contains(e.relatedTarget)) closeList(); });
search.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    if (listbox.hidden) search.value = '';
    return closeList();
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (listbox.hidden) return openList();
    if (!hits.length) return undefined;
    return mark((active + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length);
  }
  if (e.key === 'Enter') {
    e.preventDefault();
    if (!listbox.hidden && hits[active]) add(hits[active]);
  }
  return undefined;
});

// ── The contract ────────────────────────────────────────────────────────────

function add(skin) {
  closeList();
  search.value = '';
  notice('');
  if (rows.length >= MAX_ROWS) return notice('Ten rows at most. Remove one first.');
  let count = contractSize(skin.tier) - total();
  if (count < 1) {
    const biggest = rows.reduce((a, b) => (b.count > a.count ? b : a));
    if (biggest.count < 2) return notice('The contract is full. Remove a skin first.');
    biggest.count -= 1;
    count = 1;
  }
  const wear = cheapestWear(skin);
  rows.push({ skin, float: wear ? middle(wear) : NaN, count, souvenir: false, price: null });
  // On a phone the keyboard would cover what was just added.
  if (matchMedia('(pointer: coarse)').matches) search.blur();
  renderRows();
  return update();
}

// "1,234.50", "1.234,50", "$12" or "12,5" in cents; null when empty, NaN when it
// isn't a price or could be two of them ("1.234").
function readPrice(text) {
  const value = text.replace(/[$\s]/g, '');
  if (!value) return null;
  const parts = value.match(/^(\d*|\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+)(?:[.,](\d{1,2})?)?$/);
  if (!parts || !/\d/.test(value) || /^\d+\.\d{3}$/.test(value)) return NaN;
  const cents = Number(parts[1].replace(/[.,]/g, '') || 0) * 100 + Number((parts[2] || '').padEnd(2, '0'));
  return cents < 1e9 ? cents : NaN;
}

function rowNode(row) {
  const { skin } = row;
  const wear = element('select', {}, ...wearsOf(skin).map((w) => element('option', { value: String(w.wear) }, WEAR_NAMES[w.wear])));
  const float = element('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off' });
  const fewer = element('button', { type: 'button', 'aria-label': `One fewer ${skin.name}` }, '−');
  const more = element('button', { type: 'button', 'aria-label': `One more ${skin.name}` }, '+');
  const count = element('output', {});
  const price = element('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off' });
  const warn = element('p', { class: 'tu-warn', role: 'status' });
  const remove = element('button', { type: 'button', class: 'tu-x', 'aria-label': `Remove ${skin.name}` }, '×');
  const fields = element('div', { class: 'tu-fields' },
    element('label', {}, 'Wear', wear),
    element('label', {}, 'Float', float),
    element('div', { class: 'tu-field' }, element('span', {}, 'Count'), element('div', { class: 'tu-count' }, fewer, count, more)),
    element('label', {}, 'Price (USD)', price));

  float.value = Number.isFinite(row.float) ? String(row.float) : '';
  price.value = row.price == null ? '' : (row.price / 100).toFixed(2);

  // Brings everything that follows from the row's values up to date.
  row.refresh = () => {
    const inRange = row.float >= skin.min && row.float <= skin.max;
    wear.value = inRange ? String(wearOf(row.float, skin)) : '';
    count.textContent = String(row.count);
    fewer.disabled = row.count <= 1;
    more.disabled = row.count >= contractSize(skin.tier);
    const listed = inRange ? priceOf(skin, inputKind(row, statTrak), row.float).price : null;
    price.placeholder = listed == null ? 'No listing' : (listed / 100).toFixed(2);
    const badPrice = Number.isNaN(readPrice(price.value));
    float.setAttribute('aria-invalid', String(!inRange));
    price.setAttribute('aria-invalid', String(badPrice));
    warn.textContent = [
      inRange ? '' : `Float must be ${skin.min} to ${skin.max}.`,
      badPrice ? 'Not a price: the listing is used.' : '',
    ].filter(Boolean).join(' ');
  };

  wear.addEventListener('change', () => {
    row.float = middle(wearsOf(skin).find((w) => String(w.wear) === wear.value));
    float.value = String(row.float);
    update();
  });
  float.addEventListener('input', () => {
    const text = float.value.trim().replace(',', '.');
    row.float = text ? Number(text) : NaN;
    update();
  });
  price.addEventListener('input', () => {
    const cents = readPrice(price.value);
    row.price = Number.isNaN(cents) ? null : cents;
    update();
  });
  fewer.addEventListener('click', () => { row.count -= 1; update(); });
  more.addEventListener('click', () => { row.count += 1; update(); });
  remove.addEventListener('click', () => {
    rows = rows.filter((r) => r !== row);
    notice('');
    renderRows();
    update();
    if (!matchMedia('(pointer: coarse)').matches) search.focus({ preventScroll: true });
  });

  if (skin.prices.souvenir && !statTrak) {
    const box = element('input', { type: 'checkbox' });
    box.checked = row.souvenir;
    box.addEventListener('change', () => { row.souvenir = box.checked; update(); });
    fields.append(element('label', { class: 'tu-check' }, box, 'Souvenir'));
  }

  const li = element('li', { class: 'tu-row' },
    element('div', { class: 'tu-skin' }, picture(skin),
      element('span', { class: 'tu-name' }, element('strong', {}, skin.name), element('small', {}, skin.set.name)), remove),
    fields, warn);
  li.style.setProperty('--rarity', rarityColors[skin.tier] || 'transparent');
  return li;
}

function renderRows() {
  showAll = false;
  $('rows').replaceChildren(...rows.map(rowNode));
}

function status() {
  if (!rows.length) return 'Pick 10 skins, or 5 Covert';
  const { tier } = rows[0].skin;
  const left = contractSize(tier) - total();
  if (left > 0) return `Add ${left} more${tier === COVERT ? ' Covert' : ''}`;
  if (left < 0) return `Remove ${-left}`;
  const bad = rows.some((r) => inputProblem(r, tier, statTrak));
  return `${total()} of ${contractSize(tier)}${bad ? ' · check the float' : ''}`;
}

// ── The result ──────────────────────────────────────────────────────────────

function nextWear(skin, wear) {
  if (wear == null) return null;
  const better = wearsOf(skin).filter((w) => w.wear < wear).at(-1);
  if (!better) return null;
  // Rounded down, so the limit given is never one that is too high.
  const limit = Math.floor(averageFor(skin, better.wear) * 10000 + 1e-6) / 100;
  return `${WEAR_NAMES[better.wear]} below ${limit}% average wear`;
}

function outcomeNode(o, cost, afterFees) {
  const value = afterFees ? o.net : o.price;
  const next = nextWear(o.skin, o.wear);
  const name = element('span', { class: 'tu-name' },
    element('a', { href: `/skins/${o.skin.slug}` }, o.skin.name),
    element('small', {}, o.wear == null ? 'No wear' : `${WEAR_NAMES[o.wear]} · ${o.float.toFixed(6)}`),
    ...(o.skin.name.includes('Doppler') ? [element('small', {}, 'cheapest phase')] : []),
    ...(next ? [element('small', {}, next)] : []));
  const numbers = element('span', { class: 'tu-numbers' },
    element('strong', {}, percent(o.chance)),
    element('span', {}, value == null ? 'No listing' : usd(value)));
  if (value != null && cost != null) numbers.append(element('span', { class: value > cost ? 'tu-gain' : 'tu-loss' }, signed(value - cost)));
  const bar = element('i', {});
  bar.style.width = `${o.chance * 100}%`;
  name.append(element('i', { class: 'tu-bar' }, bar));
  const li = element('li', {}, picture(o.skin), name, numbers);
  li.style.setProperty('--rarity', rarityColors[o.skin.tier] || 'transparent');
  return li;
}

function showResult() {
  const result = evaluate(rows, statTrak);
  $('result').hidden = !result;
  if (!result) return;
  const { cost, outcomes, unpriced } = result;
  const afterFees = $('fees').checked;
  const average = afterFees ? result.net : result.value;
  const difference = cost == null ? null : average - cost;
  const ahead = aheadChance(result, afterFees);

  $('cost').textContent = cost == null ? '–' : usd(cost);
  $('value').textContent = `${unpriced > 0 ? 'min. ' : ''}${usd(average)}`;
  $('diff').textContent = difference == null ? '–' : `${signed(difference)}${cost > 0 ? ` (${difference > 0 ? '+' : ''}${percent(difference / cost)})` : ''}`;
  $('tone').className = difference == null ? '' : difference > 0 ? 'tu-up' : 'tu-down';
  $('ahead').textContent = ahead == null ? '–' : percent(ahead);
  $('ahead-bar').style.width = `${(ahead || 0) * 100}%`;
  const missing = rows.filter((r) => r.price == null && priceOf(r.skin, inputKind(r, statTrak), r.float).price == null);
  $('need').textContent = missing.length ? `No listing: type a price for ${missing.map((r) => `${r.skin.name} (${WEAR_NAMES[wearOf(r.float, r.skin)]})`).join(', ')}.` : '';
  // The listing is the cheapest copy of the wear, seldom one with a low float.
  const low = rows.some((r) => r.price == null && r.float < middle(wearsOf(r.skin).find((w) => w.wear === wearOf(r.float, r.skin))));
  $('low').textContent = low ? 'Cost is the cheapest copy of each wear. Low floats cost more: type your price.' : '';
  $('unpriced').textContent = unpriced > 0 ? `${percent(unpriced)} of the results have no listing and count as $0.` : '';
  $('average').textContent = `Average wear: ${percent(result.average, 2)} of each skin's float range.`;

  const sorted = [...outcomes].sort((a, b) => b.chance - a.chance || (b.price ?? -1) - (a.price ?? -1));
  $('outcomes').replaceChildren(...(showAll ? sorted : sorted.slice(0, FIRST_OUTCOMES)).map((o) => outcomeNode(o, cost, afterFees)));
  $('more').hidden = showAll || sorted.length <= FIRST_OUTCOMES;
  $('more').textContent = `Show all ${sorted.length}`;
}

function update() {
  rows.forEach((r) => r.refresh());
  typeButtons.forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.st === '1') === statTrak)));
  $('status').textContent = status();
  $('actions').hidden = !rows.length;
  // The contract's slots, and the step of the rarities it is on, in the rarity's colour.
  const tier = rows[0]?.skin.tier;
  root.style.setProperty('--rarity', rarityColors[tier] || 'transparent');
  $('slots').replaceChildren(...Array.from({ length: tier == null ? 10 : contractSize(tier) }, (_, i) => element('i', i < total() ? { class: 'on' } : {})));
  const result = tier === COVERT ? 7 : tier + 1;
  document.querySelectorAll('.tu-ladder li').forEach((li) => {
    li.classList.toggle('on', Number(li.dataset.tier) === tier || Number(li.dataset.tier) === result);
    li.classList.toggle('off', tier != null && !li.classList.contains('on'));
  });
  // A link leaves out what can't be used, so there is none to copy until that is put right.
  $('copy').disabled = rows.length > 0 && (total() > contractSize(rows[0].skin.tier) || rows.some((r) => inputProblem(r, rows[0].skin.tier, statTrak)));
  $('address').hidden = true;
  showResult();
  // Only what can be read back goes in the address.
  const hash = contractToHash(rows.filter((r) => r.float >= r.skin.min && r.float <= r.skin.max), statTrak);
  const old = window.location.hash;
  if (hash !== old && (hash || CONTRACT_HASH.test(old))) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${hash}`);
}

// Loads the contract in the address. Other things after the # are left alone.
function readHash() {
  const { hash } = window.location;
  if (hash && !CONTRACT_HASH.test(hash)) {
    update();
    return false;
  }
  const read = contractFromHash(hash, catalog);
  const asked = (new URLSearchParams(hash.slice(1)).get('i') || '').split(';').filter(Boolean).length;
  const dropped = asked - read.inputs.length;
  rows = read.inputs;
  statTrak = read.statTrak;
  notice(dropped > 0 ? `${dropped} ${dropped === 1 ? 'skin' : 'skins'} from the link could not be used.` : '');
  renderRows();
  update();
  return Boolean(hash);
}

const showTool = () => $('tool').scrollIntoView();

typeButtons.forEach((button) => button.addEventListener('click', () => {
  const next = button.dataset.st === '1';
  if (next === statTrak) return;
  const kept = rows.filter((r) => resultsOf(r.skin, next).length);
  const removed = rows.length - kept.length;
  const souvenirs = next && kept.some((r) => r.souvenir);
  // A price typed for the one kind says nothing about the other.
  kept.forEach((r) => { r.price = null; if (next) r.souvenir = false; });
  rows = kept;
  statTrak = next;
  notice([
    removed ? `Removed ${removed} ${removed === 1 ? 'skin' : 'skins'} with no StatTrak™ trade up.` : '',
    souvenirs ? 'Souvenir unticked: it can\'t be StatTrak™.' : '',
  ].filter(Boolean).join(' '));
  closeList();
  renderRows();
  update();
}));

$('fees').addEventListener('change', showResult);
$('more').addEventListener('click', () => { showAll = true; showResult(); });
$('clear').addEventListener('click', () => {
  rows = [];
  notice('');
  renderRows();
  update();
});
$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(window.location.href);
    notice('Link copied.');
    $('copy').textContent = 'Copied';
    setTimeout(() => { $('copy').textContent = 'Copy link'; }, 2000);
  } catch {
    const field = $('address');
    field.value = window.location.href;
    field.hidden = false;
    field.focus();
    field.select();
  }
});

window.addEventListener('hashchange', () => { if (catalog && readHash()) showTool(); });
// A case link to the contract already shown changes nothing in the address.
document.addEventListener('click', (e) => {
  const link = e.target.closest('a[data-contract]');
  if (link && link.getAttribute('href') === window.location.hash) showTool();
});

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(res.status);
  return res.json();
}

async function load() {
  $('error').hidden = true;
  $('status').textContent = 'Loading skins…';
  let data;
  try {
    [data] = await Promise.all([getJson('/api/items?tradeUp=data'), loadMaths()]);
    catalog = openCatalog(data);
  } catch {
    $('status').textContent = '';
    $('error').hidden = false;
    return;
  }
  // Pictures come when they come; the calculator works without them.
  getJson('/api/items?tradeUp=images').then((found) => {
    images = found;
    root.querySelectorAll('img[data-slug]').forEach((img) => {
      if (images[img.dataset.slug]) img.src = `https://community.akamai.steamstatic.com/economy/image/${images[img.dataset.slug]}/128fx96f`;
    });
  }).catch(() => {});
  search.disabled = false;
  typeButtons.forEach((b) => { b.disabled = false; });
  const shared = readHash();
  if (data.at == null) notice('No market prices right now: type your own.');
  if (shared) showTool();
}

$('retry').addEventListener('click', load);
load();
