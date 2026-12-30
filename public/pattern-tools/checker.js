// The pattern checker on the pattern pages. The inspect link is read here in the
// browser; only the 3D view (viewer.js), run by another site, is given it. The
// code in lib/ is a copy of src/shared (scripts/copy-pattern-lib.js).
import { PAINT_INDEX_PHASES } from './lib/dopplerPhase.js';
import { LINK_PROBLEMS, decodeInspectLink, encodeInspectItem } from './lib/inspectLink.js';
import { patternKind, patternPercent } from './lib/patternPercent.js';
import { WEAR_BANDS, floatColor, floatStep } from './lib/skinFacts.js';
import { viewer } from './viewer.js';

const WEARS = { FN: 'Factory New', MW: 'Minimal Wear', FT: 'Field-Tested', WW: 'Well-Worn', BS: 'Battle-Scarred' };
let skins = null;
let blue = null;

const loadSkins = () => (skins ||= fetch('/pattern-tools/skins.json').then((r) => {
  if (!r.ok) throw new Error(r.status);
  return r.json();
}).catch((err) => { skins = null; throw err; }));
const loadBlue = () => (blue ||= import('./lib/blueTable.js').then((m) => m.BLUE_TABLE)
  .catch((err) => { blue = null; throw err; }));

// The finish's picture from Steam. It shows the skin, not this copy's own
// pattern or wear, and the text under it says so. Shown when the 3D view can't.
// No picture is not an error.
async function preview(defIndex, paintIndex, name) {
  const res = await fetch(`/pattern-tools/images/${defIndex}.json`).catch(() => null);
  const hash = res?.ok ? (await res.json())[paintIndex] : null;
  if (!hash) return [];
  const figure = element('figure', '');
  figure.append(
    element('img', '', { src: `https://community.akamai.steamstatic.com/economy/image/${hash}/512fx384f`, alt: name, width: '512', height: '384' }),
    element('figcaption', 'Standard picture. Your copy\'s pattern and wear can look different.'),
  );
  return [figure];
}

async function pattern(name, seed) {
  return patternPercent(name, seed, patternKind(name) === 'blue' ? await loadBlue() : null);
}

function show(box, parts) {
  box.textContent = '';
  box.append(...parts);
}

function element(tag, text, attributes = {}) {
  const node = document.createElement(tag);
  node.textContent = text;
  Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
  return node;
}

const WEAR_SLUGS = { FN: 'factory-new', MW: 'minimal-wear', FT: 'field-tested', WW: 'well-worn', BS: 'battle-scarred' };
const pct = (share) => `${Math.min(100, Math.max(0, share * 100))}%`;
const bar = (className, at, ...parts) => {
  const node = element('div', '', { class: `bar ${className}`, 'aria-hidden': 'true' });
  const tick = element('b', '');
  tick.style.left = pct(at);
  node.append(...parts, tick);
  return node;
};
function scale(marks) {
  const node = element('div', '', { class: 'scale', 'aria-hidden': 'true' });
  marks.forEach(([text, at]) => {
    const mark = element('span', text);
    mark.style.left = pct(at);
    node.append(mark);
  });
  return node;
}

// The app's float bar (components/FloatBar.jsx): the wears from FN to BS, the copy's own in
// the colour of how good its float is, what the skin can have stronger than the rest.
function floatBar(value, min, max) {
  const own = floatStep(value);
  const bands = WEAR_BANDS.map((b) => {
    const size = b.to - b.from;
    const band = element('span', '');
    band.style.flex = `${size} 0 0`;
    if (b.short === own.band) {
      band.className = 'own';
      band.style.color = floatColor(own.step, 'var(--profit)', 'var(--warn)', 'var(--loss)');
    }
    const [from, to] = [Math.max(b.from, min), Math.min(b.to, max)];
    if (to > from) {
      const part = element('i', '');
      part.style.left = pct((from - b.from) / size);
      part.style.width = pct((to - from) / size);
      band.append(part);
    }
    return band;
  });
  return [bar('float-bar', value, ...bands), scale(WEAR_BANDS.map((b) => [b.short, (b.from + b.to) / 2]))];
}

const fact = (name, value, note, ...bars) => {
  const node = element('div', '', { class: 'fact' });
  const head = element('p', '');
  head.append(element('span', name), element('strong', value), ...(note ? [element('small', note)] : []));
  node.append(head, ...bars);
  return node;
};

// Fade from 80 (purple) to 100 % (yellow), blue from 0 to 100 % for each side of the item.
function patternBars(found) {
  if (found.kind === 'fade') {
    return [fact('Fade', `${found.percent}%`, '', bar('fade-bar', (found.percent - 80) / 20), scale([80, 85, 90, 95, 100].map((n) => [`${n}%`, (n - 80) / 20])))];
  }
  return found.sides.map(([side, value]) => fact(`${side} blue`, `${value}%`, '', bar('blue-bar', value / 100)));
}

// second: what to ask the 3D view for when it can't show `target`.
// item: { defIndex, paintIndex, seed, float, statTrak }, seed and float null when not known.
async function card(item, skin, target, options, second) {
  const { seed, float } = item;
  const name = skin ? skin[2] : null;
  // Paint 1482 is Case Hardened on the newer knife models. The blue table was
  // counted on the older one (paint 44), so no percentage for it.
  const newModel = item.paintIndex === 1482;
  const found = name && seed != null && !newModel ? await pattern(name, seed) : null;
  const phase = name?.includes('Doppler') ? PAINT_INDEX_PHASES[item.paintIndex] : null;
  const wear = float == null ? null : floatStep(float).band;
  const [min, max] = [skin?.[4] ?? 0, skin?.[5] ?? 1];

  const chips = element('p', '', { class: 'chips' });
  // "★ StatTrak™ Karambit | Fade", as the markets write it.
  const fullName = item.statTrak && name ? (name.startsWith('★ ') ? `★ StatTrak™ ${name.slice(2)}` : `StatTrak™ ${name}`) : name;
  if (wear) chips.append(element('span', WEARS[wear]));
  if (phase) chips.append(element('span', phase));
  if (found) chips.append(element('span', found.text, { class: found.kind }));

  const facts = element('div', '', { class: 'facts' });
  facts.append(element('h3', fullName || 'A skin we don\'t know yet'), chips);
  if (float != null) {
    facts.append(fact('Float', String(Number(float.toFixed(12))), skin?.[4] != null ? `This skin: ${min} to ${max}` : '', ...floatBar(float, min, max)));
  }
  if (seed != null) facts.append(fact('Pattern', `#${seed}`, newModel ? 'Blue is not known for this newer version of the finish' : ''));
  if (found) facts.append(...patternBars(found));
  if (skin) {
    const links = element('p', '', { class: 'actions' });
    const version = wear && skin[4] != null && float >= min && float <= max && (!item.statTrak || skin[6]) ? `/${item.statTrak ? 'stattrak-' : ''}${WEAR_SLUGS[wear]}` : '';
    links.append(element('a', 'See prices', { class: 'button', href: `/skins/${skin[3]}${version}` }));
    if (found) links.append(element('a', 'All patterns', { class: 'button', href: `/patterns/${skin[3]}` }));
    facts.append(links);
  }
  const still = () => (skin ? preview(item.defIndex, item.paintIndex, name) : []);
  const box = element('div', '', { class: 'checked' });
  box.append(viewer(target, options, second ? () => [viewer(...second, still)] : still), facts);
  return box;
}

async function checkLink(input, box, stale) {
  const item = decodeInspectLink(input);
  if (item.problem) return show(box, [element('p', LINK_PROBLEMS[item.problem])]);
  const rows = await loadSkins();
  // Vanilla knives have paint 0.
  const skin = rows.find((r) => r[0] === item.defIndex && r[1] === item.paintIndex);
  const result = await card(item, skin, { inspect: item.payload });
  return stale() ? undefined : show(box, [result]);
}

// A pattern page: the picture and the name are there already.
async function checkSeed(name, seed, box, stale) {
  const found = await pattern(name, seed);
  if (stale()) return;
  if (!found) return show(box, ['Enter a whole number from 0 to 1000.']);
  const facts = element('div', '', { class: 'facts' });
  facts.append(fact('Pattern', `#${seed}`, ''), ...patternBars(found));
  return show(box, [facts]);
}

// ── Describing an item by hand ──────────────────────────────────────────────

const pickForm = document.querySelector('[data-pick-form]');
const MAX_HITS = 30;
const squeeze = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const label = (row) => {
  const phase = row[2].includes('Doppler') && PAINT_INDEX_PHASES[row[1]];
  return phase ? `${row[2]} (${phase})` : row[2];
};
let picked = null;

// The search field with a list under it, as in the trade up calculator.
function skinPicker(field, list) {
  let hits = [];
  let active = -1;
  const buttons = () => [...list.querySelectorAll('button')];
  const close = () => {
    list.hidden = true;
    field.setAttribute('aria-expanded', 'false');
    field.removeAttribute('aria-activedescendant');
  };
  const mark = (index) => {
    active = index;
    buttons().forEach((b, i) => b.setAttribute('aria-selected', String(i === index)));
    if (!buttons()[index]) return;
    field.setAttribute('aria-activedescendant', buttons()[index].id);
    buttons()[index].scrollIntoView({ block: 'nearest' });
  };
  const pick = (row) => {
    picked = row;
    field.value = label(row);
    const { float, stattrak } = pickForm.elements;
    float.disabled = row[4] == null;
    float.placeholder = row[4] == null ? 'None' : `${row[4]}–${row[5]}`;
    if (row[4] == null) float.value = '';
    stattrak.disabled = !row[6];
    if (!row[6]) stattrak.checked = false;
    close();
  };
  const open = async () => {
    const rows = await loadSkins().catch(() => null);
    if (document.activeElement !== field) return;
    if (!rows) {
      list.replaceChildren(element('p', 'The skins could not be loaded.'));
    } else {
      const words = picked ? [] : field.value.split(/[\s|]+/).map(squeeze).filter(Boolean);
      if (!words.length) return close();
      const found = rows.filter((r) => { const text = squeeze(label(r)); return words.every((w) => text.includes(w)); });
      hits = found.slice(0, MAX_HITS);
      list.replaceChildren(...hits.map((row, i) => {
        const button = element('button', label(row), { type: 'button', role: 'option', id: `pick-${i}`, tabindex: '-1', 'aria-selected': 'false' });
        // The field keeps the focus, so the list doesn't close before the click.
        button.addEventListener('mousedown', (e) => e.preventDefault());
        button.addEventListener('click', () => pick(row));
        return button;
      }));
      if (!hits.length) list.append(element('p', 'No skin found.'));
      if (found.length > hits.length) list.append(element('p', `${hits.length} of ${found.length}. Type more.`));
    }
    list.hidden = false;
    field.setAttribute('aria-expanded', 'true');
    mark(hits.length ? 0 : -1);
  };
  field.addEventListener('input', () => { picked = null; open(); });
  field.addEventListener('focus', () => { if (picked) field.select(); else open(); });
  field.addEventListener('blur', close);
  field.addEventListener('keydown', (e) => {
    if (list.hidden) return;
    if (e.key === 'Escape') close();
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && hits.length) mark((active + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length);
    else if (e.key === 'Enter' && hits[active]) pick(hits[active]);
    else return;
    e.preventDefault();
  });
}

async function checkPicked(data, box, stale) {
  const skin = picked;
  if (!skin) return show(box, ['Pick a skin from the list.']);
  const text = String(data.get('float') || '').trim().replace(',', '.');
  const float = text ? Number(text) : null;
  if (float != null && !(float >= skin[4] && float <= skin[5] && float > 0)) return show(box, [`The float of this skin is ${skin[4]} to ${skin[5]}.`]);
  const seed = data.get('seed') === '' ? null : Number(data.get('seed'));
  const item = { defIndex: skin[0], paintIndex: skin[1], seed, float, statTrak: data.has('stattrak') };
  // Without a float the view shows its own standard copy of the skin.
  const standard = [{ def: skin[0], paint: skin[1] }, seed ? { seed } : undefined];
  const result = float == null
    ? await card(item, skin, ...standard)
    : await card(item, skin, { inspect: encodeInspectItem({ ...item, seed: seed || 0 }) }, undefined, standard);
  return stale() ? undefined : show(box, [result]);
}

// A slower, older check must not overwrite a newer one.
function onSubmit(form, box, run) {
  let latest = 0;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const mine = ++latest;
    const stale = () => mine !== latest;
    run(new FormData(form), stale).catch(() => !stale() && show(box, ['Something could not be loaded. Try again.']));
  });
}

const linkForm = document.querySelector('[data-link-form]');
if (linkForm) {
  const box = document.querySelector('[data-link-result]');
  onSubmit(linkForm, box, (data, stale) => checkLink(linkForm.querySelector('input').value, box, stale));
  linkForm.querySelector('button').disabled = false;
}
const seedForm = document.querySelector('[data-seed-form]');
if (seedForm) {
  const box = document.querySelector('[data-result]');
  onSubmit(seedForm, box, (data, stale) => checkSeed(seedForm.dataset.name, Number(data.get('seed')), box, stale));
}
if (pickForm) {
  const box = document.querySelector('[data-pick-result]');
  skinPicker(document.getElementById('pick-skin'), document.getElementById('pick-list'));
  onSubmit(pickForm, box, (data, stale) => checkPicked(data, box, stale));
  pickForm.querySelector('button.strong').disabled = false;
}
