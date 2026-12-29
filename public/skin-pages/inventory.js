// /tools/inventory-value. The pasted inventory is read here and never sent; only
// the price list is downloaded. The code in lib/ is a copy of src/shared and
// api/_lib/doppler-icons.js (scripts/copy-pattern-lib.js).
import { DOPPLER_ICON_PAINT_INDEX } from '/pattern-tools/lib/doppler-icons.js';
import { inventoryUrl, parseInventory, steamIdIn, valueInventory } from '/pattern-tools/lib/inventoryValue.js';

const FIREFOX = 'In Firefox, use Copy at the top of the page.';
const PROBLEMS = {
  empty: 'Nothing to read.',
  broken: `That isn't the whole page. Select all, copy and paste again. ${FIREFOX}`,
  private: 'Steam showed no inventory. Set it to public in your privacy settings, or try again in a few minutes.',
  none: 'That inventory has no CS2 items.',
  other: 'That isn\'t Steam inventory data. Use the link in step 1.',
};
const MARKETS = { skinport: 'Skinport', whitemarket: 'White.market' };

const $ = (selector) => document.querySelector(selector);
const usd = (cents) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const plural = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
function element(tag, text = '', attributes = {}, children = []) {
  const node = document.createElement(tag);
  node.textContent = text;
  Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
  node.append(...children);
  return node;
}

const idForm = $('[data-id-form]');
const box = $('#paste');
const status = $('[data-status]');
const result = $('[data-result]');
const clear = $('[data-clear]');
// By asset id, so the same page pasted twice counts once.
const items = new Map();
let steamId = null;
let feed = null;

const loadPrices = () => (feed ||= fetch('/api/items?skinPrices=all').then((r) => {
  if (!r.ok) throw new Error(r.status);
  return r.json();
}).catch((err) => { feed = null; throw err; }));

const link = (url, text) => element('a', text, { href: url, target: '_blank', rel: 'noopener noreferrer', class: 'button strong' });

idForm.querySelector('button').disabled = false;
idForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const id = steamIdIn(idForm.querySelector('input').value);
  const out = $('[data-link]');
  out.textContent = '';
  if (!id) {
    out.textContent = 'That has no Steam ID in it (17 digits). A /id/name link doesn\'t: see below.';
    return;
  }
  // Another account's inventory starts from nothing.
  if (steamId && steamId !== id) startOver();
  steamId = id;
  out.append(link(inventoryUrl(id), 'Open my inventory data'));
});

function row({ name, phase, icon, count, cents, market }) {
  const picture = element('div', '', { class: 'pic' }, icon
    ? [element('img', '', { src: `https://community.akamai.steamstatic.com/economy/image/${icon}/96fx72f`, alt: '', width: '96', height: '72', loading: 'lazy' })] : []);
  const label = element('span', `${name}${phase ? ` (${phase})` : /\bDoppler\b/.test(name) ? ' (unknown phase, cheapest price)' : ''}`, {}, [
    element('small', cents === null ? `${count} ×, no listing` : `${count} × ${usd(cents)} on ${MARKETS[market] || market}`),
  ]);
  return element('li', '', {}, [picture, label, element('strong', cents === null ? '–' : usd(cents * count))]);
}

async function show(next) {
  status.textContent = 'Getting prices…';
  let prices;
  try {
    prices = await loadPrices();
  } catch {
    status.textContent = 'Prices could not be loaded. Try again soon.';
    result.textContent = '';
    result.append(element('button', 'Try again', { type: 'button', class: 'button' }));
    result.firstChild.addEventListener('click', () => show(next));
    return;
  }
  if (!items.size) return; // "Start over" was pressed while the prices loaded
  const value = valueInventory([...items.values()], prices, DOPPLER_ICON_PAINT_INDEX);
  status.textContent = `${plural(items.size, 'item')} read.`;
  if (next) {
    status.textContent += ' Steam has more: open the next part and paste it too. ';
    if (steamId) status.append(link(inventoryUrl(steamId, next), 'Open the next part'));
    else status.append(`Add &start_assetid=${next} to the address.`);
  }
  const total = (label, text) => element('div', '', {}, [element('span', label), element('strong', text)]);
  result.textContent = '';
  result.append(element('section', '', { class: 'panel totals' }, [
    total('Inventory value', usd(value.total)),
    total('After seller fees', usd(value.net)),
    total('Items with a price', `${value.priced.toLocaleString('en-US')} of ${(value.priced + value.unpriced).toLocaleString('en-US')}`),
  ]));
  if (value.rows.length) result.append(element('section', '', { class: 'panel' }, [element('ul', '', { class: 'items' }, value.rows.map(row))]));
  const read = new Date(Math.min(...Object.values(prices.at))).toLocaleString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const down = prices.markets.filter((m) => !prices.at[m]).map((m) => MARKETS[m] || m);
  if (down.length) result.append(element('p', `${down.join(' and ')} prices are missing right now.`, { class: 'note' }));
  result.append(element('p', `Lowest listings, read ${read} UTC.${value.skipped ? ` ${plural(value.skipped, 'item')} that can't be sold right now left out.` : ''}`, { class: 'note' }));
}

function read(text) {
  const parsed = parseInventory(text);
  if (parsed.problem) {
    status.textContent = PROBLEMS[parsed.problem];
    return;
  }
  parsed.items.forEach((item) => items.set(item.assetid, item));
  if (!items.size) {
    status.textContent = PROBLEMS.none;
    return;
  }
  steamId ||= steamIdIn(idForm.querySelector('input').value);
  box.value = '';
  clear.hidden = false;
  show(parsed.next);
}

// The text is taken straight from the clipboard: putting megabytes into the box
// first can freeze the page.
box.addEventListener('paste', (e) => {
  const text = e.clipboardData?.getData('text');
  if (!text) return;
  e.preventDefault();
  read(text);
});
// Phones and drag and drop don't always fire a paste with the text.
box.addEventListener('change', () => { if (box.value.trim()) read(box.value); });
$('input[type=file]').addEventListener('change', async (e) => {
  const [file] = e.target.files;
  if (file) read(await file.text());
  e.target.value = '';
});
function startOver() {
  items.clear();
  steamId = null;
  box.value = '';
  status.textContent = '';
  result.textContent = '';
  clear.hidden = true;
}
clear.addEventListener('click', startOver);
