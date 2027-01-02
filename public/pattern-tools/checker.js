// The pattern checker on the pattern pages. The inspect link is read here in the
// browser; only the 3D view (viewer.js), run by another site, is given it. The
// code in lib/ is a copy of src/shared (scripts/copy-pattern-lib.js).
import { PAINT_INDEX_PHASES } from './lib/dopplerPhase.js';
import { LINK_PROBLEMS, decodeInspectLink, encodeInspectItem } from './lib/inspectLink.js';
import { MAX_SEED, patternKind, patternPercent } from './lib/patternPercent.js';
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

// The finish's picture from Steam. It shows the skin, not this copy's own pattern or
// wear. No picture is not an error.
async function picture(defIndex, paintIndex) {
  const res = await fetch(`/pattern-tools/images/${defIndex}.json`).catch(() => null);
  const hash = res?.ok ? (await res.json())[paintIndex] : null;
  return hash ? `https://community.akamai.steamstatic.com/economy/image/${hash}/512fx384f` : null;
}

async function pattern(name, seed) {
  return patternPercent(name, seed, patternKind(name) === 'blue' ? await loadBlue() : null);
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

// The pattern's place among all of them, counted as on the skin's pattern page.
async function rank(name, seed, percent) {
  const table = patternKind(name) === 'blue' ? await loadBlue() : null;
  let place = 1;
  for (let other = 0; other <= MAX_SEED; other += 1) {
    const its = patternPercent(name, other, table).percent;
    if (its > percent || (its === percent && other < seed)) place += 1;
  }
  return place;
}

const statBoxes = (figures) => {
  const list = element('dl', '', { class: 'stats' });
  figures.filter(([, value]) => value).forEach(([name, value]) => {
    const box = element('div', '');
    box.append(element('dt', name), element('dd', value));
    list.append(box);
  });
  return list;
};

const linkCard = (href, kind, title, image) => {
  const link = element('a', '', { href });
  const text = element('span', title);
  text.prepend(element('small', kind));
  if (image) link.append(element('img', '', { src: image.replace('512fx384f', '96fx72f'), alt: '', width: '48', height: '36' }));
  link.append(text);
  return link;
};

// The rarity and the lowest price as the skin's own page has them: taken from that page,
// which the CDN keeps, so the two never disagree and no price list has to be downloaded.
// Only a page for the item's own wear has its price: the skin's page shows its cheapest version.
async function fromSkinPage(slug, version) {
  let res = await fetch(`/skins/${slug}${version}`);
  const exact = res.ok && version;
  if (!res.ok && version) res = await fetch(`/skins/${slug}`);
  if (!res.ok) return {};
  const page = new DOMParser().parseFromString(await res.text(), 'text/html');
  const kind = page.querySelector('.summary .kind');
  const dot = kind?.querySelector('.dot');
  return { dot, rarity: dot?.nextSibling?.textContent, price: exact && page.querySelector('.summary div.price') };
}

// The picture, which the 3D view takes the place of once it has loaded. `views` are what
// to ask the view for, in order: the next one when it can't show the one before.
function picturePanel(image, name, views, blue) {
  const panel = element('section', '', { class: 'panel' });
  const hero = element('div', '', { class: 'hero' });
  if (image) hero.append(element('img', '', { src: image, alt: name || '', width: '512', height: '384' }));
  // The same sign as on the skin pages (skin-pages/view-3d.js).
  const sign = element('div', '', { class: 'loading-sign', role: 'status' });
  sign.append(element('i', ''), element('b', 'Loading 3D view'));
  hero.append(sign);
  hero.classList.add('loading-3d');
  const line = element('i', '');
  const save = element('button', 'Loading 3D', { type: 'button', class: 'button', disabled: '' });
  let figure = null;
  const next = () => {
    if (!views.length) {
      hero.classList.remove('loading-3d');
      save.replaceWith(element('p', image ? 'The 3D view did not load. This is the standard picture, not your copy.' : 'The 3D view did not load.', { class: 'note' }));
      return [];
    }
    const [target, options] = views.shift();
    figure = viewer(target, options, next, 'bg=transparent');
    figure.addEventListener('loaded', () => {
      hero.classList.replace('loading-3d', 'in-3d');
      save.textContent = 'Save picture';
      save.disabled = false;
      // Where its colours differ from the game's enough to matter for what a pattern is worth.
      if (blue && !panel.querySelector('.note')) panel.append(element('p', 'The blue in 3D is close to the game, not exact.', { class: 'note' }));
    });
    return [figure];
  };
  save.addEventListener('click', () => figure.save());
  panel.append(hero, line, save);
  hero.append(...next());
  return { panel, line };
}

// item: { defIndex, paintIndex, seed, float, statTrak }, seed and float null when not known.
async function card(item, skin, views) {
  const { seed, float } = item;
  const name = skin ? skin[2] : null;
  // Paint 1482 is Case Hardened on the newer knife models. The blue table was
  // counted on the older one (paint 44), so no percentage for it.
  const newModel = item.paintIndex === 1482;
  const found = name && seed != null && !newModel ? await pattern(name, seed) : null;
  const phase = name?.includes('Doppler') ? PAINT_INDEX_PHASES[item.paintIndex] : null;
  const wear = float == null ? null : floatStep(float).band;
  const [min, max] = [skin?.[4] ?? 0, skin?.[5] ?? 1];
  const image = skin && await picture(item.defIndex, item.paintIndex);
  const { panel, line } = picturePanel(image, name, views, found?.kind === 'blue');

  // "★ StatTrak™ Karambit | Fade", as the markets write it.
  const fullName = item.statTrak && name ? (name.startsWith('★ ') ? `★ StatTrak™ ${name.slice(2)}` : `StatTrak™ ${name}`) : name;
  const kind = element('p', [wear && WEARS[wear], phase].filter(Boolean).join(' · '), { class: 'kind' });
  const heading = element('div', '');
  heading.append(element('h2', fullName || 'A skin we don\'t know yet'), kind);

  const facts = element('div', '', { class: 'facts' });
  if (float != null) facts.append(fact('Float', String(Number(float.toFixed(12))), '', ...floatBar(float, min, max)));
  if (found) facts.append(...patternBars(found));

  const summary = element('section', '', { class: 'panel summary' });
  summary.append(heading, statBoxes([
    ['Pattern', seed != null && `#${seed}`],
    ['Rank', found && `${(await rank(name, seed, found.percent)).toLocaleString('en-US')} of 1,001`],
    ['Float range', skin?.[4] != null && `${min} – ${max}`],
  ]), facts);
  if (newModel) summary.append(element('p', 'Blue % is not known for this newer version of the finish.', { class: 'note' }));

  if (skin) {
    const version = wear && skin[4] != null && float >= min && float <= max && (!item.statTrak || skin[6]) ? `/${item.statTrak ? 'stattrak-' : ''}${phase ? `${phase.toLowerCase().replace(' ', '-')}-` : ''}${WEAR_SLUGS[wear]}` : '';
    const cards = element('div', '', { class: 'cards' });
    cards.append(linkCard(`/skins/${skin[3]}${version}`, 'Prices', version ? 'Every market' : 'Every wear and market', image));
    if (found) cards.append(linkCard(`/patterns/${skin[3]}`, 'Patterns', 'All 1,001 ranked', image));
    summary.append(cards);
    fromSkinPage(skin[3], version).then(({ dot, rarity, price }) => {
      if (dot && rarity) {
        line.style.background = dot.style.background;
        kind.prepend(document.importNode(dot), rarity, ...(kind.textContent ? [element('span', '·')] : []));
      }
      // Without a wear it is the skin's page, whose price is the cheapest phase's.
      if (price && (!phase || version)) {
        // The markets' lowest is for an ordinary pattern, not for a rare one like this may be.
        if (found) price.querySelector('small').textContent = 'Lowest price, any pattern';
        heading.after(document.importNode(price, true));
      }
    }).catch(() => {});
  }
  const box = element('div', '', { class: 'top still checked' });
  box.append(panel, summary);
  return box;
}

const itemBox = document.querySelector('[data-item]');
const message = document.querySelector('[data-message]');
const examples = document.querySelector('[data-examples]');

// Either a checked item or what was wrong with the question.
function answer(result) {
  const text = typeof result === 'string';
  message.textContent = text ? result : '';
  itemBox.replaceChildren(...(text ? [] : [result]));
  examples.hidden = !text;
  // On a phone it lands under the form, out of sight.
  if (!text && itemBox.getBoundingClientRect().top > window.innerHeight / 2) itemBox.scrollIntoView({ block: 'start' });
}

async function checkLink(input) {
  const item = decodeInspectLink(input);
  if (item.problem) return LINK_PROBLEMS[item.problem];
  const rows = await loadSkins();
  // Vanilla knives have paint 0.
  const skin = rows.find((r) => r[0] === item.defIndex && r[1] === item.paintIndex);
  return card(item, skin, [[{ inspect: item.payload }]]);
}

// A pattern page: the picture and the name are there already.
async function checkSeed(name, seed) {
  const found = await pattern(name, seed);
  if (!found) return 'Enter a whole number from 0 to 1000.';
  const facts = element('div', '', { class: 'facts' });
  facts.append(fact('Pattern', `#${seed}`, ''), ...patternBars(found));
  return facts;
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

async function checkPicked(data) {
  const skin = picked;
  if (!skin) return 'Pick a skin from the list.';
  const text = String(data.get('float') || '').trim().replace(',', '.');
  const float = text ? Number(text) : null;
  if (float != null && !(float >= skin[4] && float <= skin[5] && float > 0)) return `The float of this skin is ${skin[4]} to ${skin[5]}.`;
  const seed = data.get('seed') === '' ? null : Number(data.get('seed'));
  const item = { defIndex: skin[0], paintIndex: skin[1], seed, float, statTrak: data.has('stattrak') };
  // Without a float the view shows its own standard copy of the skin.
  const standard = [{ def: skin[0], paint: skin[1] }, seed ? { seed } : undefined];
  return card(item, skin, float == null ? [standard] : [[{ inspect: encodeInspectItem({ ...item, seed: seed || 0 }) }], standard]);
}

// A slower, older check must not overwrite a newer one.
let latest = 0;
async function run(check, tell) {
  const mine = ++latest;
  const result = await check().catch(() => 'Something could not be loaded. Try again.');
  if (mine === latest) tell(result);
}

const onSubmit = (form, check, tell) => form.addEventListener('submit', (event) => {
  event.preventDefault();
  run(() => check(new FormData(form)), tell);
});

const seedForm = document.querySelector('[data-seed-form]');
if (seedForm) {
  const box = document.querySelector('[data-result]');
  onSubmit(seedForm, (data) => checkSeed(seedForm.dataset.name, Number(data.get('seed'))), (result) => box.replaceChildren(result));
}
if (pickForm) {
  const linkForm = document.querySelector('[data-link-form]');
  onSubmit(linkForm, () => checkLink(linkForm.querySelector('input').value), answer);
  skinPicker(document.getElementById('pick-skin'), document.getElementById('pick-list'));
  onSubmit(pickForm, checkPicked, answer);
  examples.addEventListener('click', (event) => {
    const example = event.target.closest('button');
    if (example) run(() => checkLink(example.dataset.example), answer);
  });
  document.querySelectorAll('.head button:disabled').forEach((button) => { button.disabled = false; });
}
