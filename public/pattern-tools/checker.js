// The pattern checker on the pattern pages. The inspect link is read here in the
// browser; only the 3D view (viewer.js), run by another site, is given it. The
// code in lib/ is a copy of src/shared (scripts/copy-pattern-lib.js).
import { PAINT_INDEX_PHASES } from './lib/dopplerPhase.js';
import { LINK_PROBLEMS, decodeInspectLink } from './lib/inspectLink.js';
import { patternKind, patternPercent } from './lib/patternPercent.js';
import { floatStep } from './lib/skinFacts.js';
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

async function checkLink(input, box, stale) {
  const item = decodeInspectLink(input);
  if (item.problem) return show(box, [element('p', LINK_PROBLEMS[item.problem])]);
  const rows = await loadSkins();
  // Vanilla knives have paint 0.
  const skin = rows.find((r) => r[0] === item.defIndex && r[1] === item.paintIndex);
  const name = skin ? skin[2] : null;
  // Paint 1482 is Case Hardened on the newer knife models. The blue table was
  // counted on the older one (paint 44), so no percentage for it.
  const newModel = item.paintIndex === 1482;
  const found = name && !newModel ? await pattern(name, item.seed) : null;
  const phase = PAINT_INDEX_PHASES[item.paintIndex];

  const facts = [
    ['Float', String(Number(item.float.toFixed(12)))],
    ['Wear', WEARS[floatStep(item.float).band]],
    ['Pattern number', String(item.seed)],
    ...(phase && name?.includes('Doppler') ? [['Doppler phase', phase]] : []),
    ...(newModel ? [['Blue', 'Not known for this newer version of the finish']] : []),
    ...(found ? [[found.kind === 'fade' ? 'Fade' : 'Blue', found.detail]] : []),
    ...(skin && skin[4] != null ? [['Float range of this skin', `${skin[4]} to ${skin[5]}`]] : []),
  ];
  const list = element('dl', '');
  facts.forEach(([term, value]) => list.append(element('dt', term), element('dd', value)));
  // "★ StatTrak™ Karambit | Fade", as the markets write it.
  const fullName = item.statTrak && name ? (name.startsWith('★ ') ? `★ StatTrak™ ${name.slice(2)}` : `StatTrak™ ${name}`) : name;
  const title = element('h3', fullName || 'A skin we don\'t know yet');
  const links = element('p', '');
  if (skin) {
    links.append(element('a', 'See prices', { href: `/skins/${skin[3]}` }));
    if (found) links.append(' · ', element('a', 'All patterns of this skin', { href: `/patterns/${skin[3]}` }));
  }
  const picture = viewer({ inspect: item.payload }, undefined, () => (skin ? preview(item.defIndex, item.paintIndex, name) : []));
  return stale() ? undefined : show(box, [title, picture, list, links]);
}

async function checkSeed(name, seed, box, stale) {
  const found = await pattern(name, seed);
  // The pattern pages have the picture already; only the checker's list needs one.
  const skin = found && !seedForm.dataset.name ? (await loadSkins()).find((r) => r[2] === name) : null;
  const picture = skin
    ? [viewer({ def: skin[0], paint: skin[1] }, seed ? { seed } : undefined, () => preview(skin[0], skin[1], name))]
    : [];
  if (stale()) return;
  show(box, [found ? element('strong', `Pattern ${seed}: ${found.detail}`) : 'Enter a whole number from 0 to 1000.', ...picture]);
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
  onSubmit(seedForm, box, (data, stale) => checkSeed(seedForm.dataset.name || data.get('skin'), Number(data.get('seed')), box, stale));
}
