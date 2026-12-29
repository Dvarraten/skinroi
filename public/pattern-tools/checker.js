// The pattern checker on the pattern pages. Everything happens here in the
// browser; the inspect link is never sent. The code in lib/ is a copy of
// src/shared (scripts/copy-pattern-lib.js).
import { PAINT_INDEX_PHASES } from './lib/dopplerPhase.js';
import { LINK_PROBLEMS, decodeInspectLink } from './lib/inspectLink.js';
import { patternKind, patternPercent } from './lib/patternPercent.js';
import { floatStep } from './lib/skinFacts.js';

const WEARS = { FN: 'Factory New', MW: 'Minimal Wear', FT: 'Field-Tested', WW: 'Well-Worn', BS: 'Battle-Scarred' };
let skins = null;
let blue = null;

const loadSkins = () => (skins ||= fetch('/pattern-tools/skins.json').then((r) => {
  if (!r.ok) throw new Error(r.status);
  return r.json();
}).catch((err) => { skins = null; throw err; }));
const loadBlue = () => (blue ||= import('./lib/blueTable.js').then((m) => m.BLUE_TABLE)
  .catch((err) => { blue = null; throw err; }));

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

async function checkLink(input, box) {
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
  return show(box, [title, list, links]);
}

async function checkSeed(name, seed, box) {
  const found = await pattern(name, seed);
  show(box, [found ? element('strong', `Pattern ${seed}: ${found.detail}`) : 'Enter a whole number from 0 to 1000.']);
}

function onSubmit(form, box, run) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run(new FormData(form)).catch(() => show(box, ['Something could not be loaded. Try again.']));
  });
}

const linkForm = document.querySelector('[data-link-form]');
if (linkForm) {
  const box = document.querySelector('[data-link-result]');
  onSubmit(linkForm, box, () => checkLink(linkForm.querySelector('input').value, box));
  linkForm.querySelector('button').disabled = false;
}
const seedForm = document.querySelector('[data-seed-form]');
if (seedForm) {
  const box = document.querySelector('[data-result]');
  onSubmit(seedForm, box, (data) => checkSeed(seedForm.dataset.name || data.get('skin'), Number(data.get('seed')), box));
}
