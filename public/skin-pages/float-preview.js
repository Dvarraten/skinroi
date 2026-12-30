// The float preview on a skin's page (api/_lib/skin-pages/float-preview.js): the slider
// changes the float of the 3D view, which loads the first time it is asked for.
import { PAINT_INDEX_PHASES } from '/pattern-tools/lib/dopplerPhase.js';
import { encodeInspectItem } from '/pattern-tools/lib/inspectLink.js';
import { viewer } from '/pattern-tools/viewer.js';

const panel = document.querySelector('.preview');
const slider = panel.querySelector('input');
const phase = panel.querySelector('select');
const button = panel.querySelector('button');
const note = panel.querySelector('.note');
const about = note.textContent;
const hero = panel.closest('.panel').querySelector('.hero');
const wears = [...panel.querySelectorAll('.wears span')].map((element) => ({
  element,
  name: element.dataset.name,
  from: Number(element.dataset.from),
  to: Number(element.dataset.to),
  last: 'last' in element.dataset,
  width: parseFloat(element.style.width),
}));
let float = wears[0].from;
let paints = null;
let figure = null;
let starting = false;
let frame = 0;

// Each wear has its own scale (the narrow ones are drawn wider), so the slider's place is
// first a wear and then a float in it.
function read() {
  let left = (Number(slider.value) / Number(slider.max)) * wears.reduce((sum, w) => sum + w.width, 0);
  let open = wears[0];
  for (const wear of wears) {
    open = wear;
    if (left < wear.width || wear === wears[wears.length - 1]) break;
    left -= wear.width;
  }
  const { from, to, name, last } = open;
  // 0.38 is Well-Worn already, so Field-Tested stops just before it.
  const exact = from + (to - from) * Math.min(1, left / open.width);
  float = Math.min(Number(exact.toFixed(3)), last ? to : Number((to - 0.001).toFixed(3)));
  for (const wear of wears) wear.element.classList.toggle('on', wear === open);
  panel.querySelector('output b').textContent = float.toFixed(3);
  panel.querySelector('output span').textContent = name;
  slider.setAttribute('aria-valuetext', `${float.toFixed(3)}, ${name}`);
}

// Some finishes have two paint indexes for one look: the first is as good as the other.
async function item() {
  if (!paints) {
    const answer = await fetch('/pattern-tools/skins.json');
    if (!answer.ok) throw new Error(answer.status);
    paints = (await answer.json()).filter((row) => row[3] === panel.dataset.skin);
  }
  const [defIndex, paintIndex] = paints.find((row) => !phase || PAINT_INDEX_PHASES[row[1]] === phase.value);
  return { inspect: encodeInspectItem({ defIndex, paintIndex, seed: 1, float: Math.max(float, 0.0001), statTrak: 'stattrak' in panel.dataset }) };
}

// The picture stays until the 3D view has something to show, and comes back without it.
function show(state) {
  hero.classList.toggle('in-3d', state === 'loaded');
  button.hidden = state === 'loaded';
  button.disabled = state === 'loading';
  button.textContent = state === 'loading' ? 'Loading' : 'Show in 3D';
  note.textContent = state === 'failed' ? 'The 3D view did not load. Try again.' : about;
}

function failed() {
  figure = null;
  show('failed');
  return [];
}

async function start() {
  if (figure || starting) return;
  starting = true;
  show('loading');
  try {
    figure = viewer(await item(), { float }, failed, 'bg=transparent');
    figure.addEventListener('loaded', () => show('loaded'));
    hero.append(figure);
  } catch {
    failed();
  }
  starting = false;
}

slider.addEventListener('input', () => {
  read();
  start();
  // At most one change per drawn frame.
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => figure?.change({ float }));
});
phase?.addEventListener('change', async () => {
  if (figure) figure.show(await item(), { float });
  else start();
});
button.addEventListener('click', start);
read();
