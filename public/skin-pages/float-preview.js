// The float preview on a skin's page (api/_lib/skin-pages/float-preview.js): the slider
// changes the float of the 3D view, which loads the first time it is asked for.
import { PAINT_INDEX_PHASES } from '/pattern-tools/lib/dopplerPhase.js';
import { encodeInspectItem } from '/pattern-tools/lib/inspectLink.js';
import { view3d } from '/skin-pages/view-3d.js';

const panel = document.querySelector('.preview');
const slider = panel.querySelector('input');
const menu = panel.querySelector('select');
const phase = () => panel.dataset.phase || menu?.value; // only a Doppler has one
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
  const [defIndex, paintIndex] = paints.find((row) => !phase() || PAINT_INDEX_PHASES[row[1]] === phase());
  const inspect = encodeInspectItem({ defIndex, paintIndex, seed: 1, float: Math.max(float, 0.0001), statTrak: 'stattrak' in panel.dataset });
  return { target: { inspect }, options: { float } };
}

const view = view3d(panel, item);
slider.addEventListener('input', () => {
  read();
  view.change({ float });
});
menu?.addEventListener('change', () => view.swap());
read();
