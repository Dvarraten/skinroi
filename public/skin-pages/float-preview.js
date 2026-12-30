// The float preview on a skin's page (api/_lib/skin-pages/float-preview.js): the slider
// changes the float of the 3D view, which loads the first time it is asked for.
import { viewer } from '/pattern-tools/viewer.js';

const panel = document.querySelector('.preview');
const slider = panel.querySelector('input');
const view = panel.querySelector('.view');
const before = [...view.childNodes];
const wears = JSON.parse(panel.querySelector('script').textContent);
let figure = null;
let frame = 0;

function describe() {
  const float = Number(slider.value);
  const [, wear] = wears.findLast(([from]) => float >= from) || wears[0];
  panel.querySelector('output b').textContent = float.toFixed(3);
  panel.querySelector('output span').textContent = wear;
  slider.setAttribute('aria-valuetext', `${float.toFixed(3)}, ${wear}`);
}

function start() {
  if (figure) return;
  figure = viewer({ inspect: panel.dataset.item }, { float: Number(slider.value) }, () => {
    figure = null;
    const text = document.createElement('p');
    text.setAttribute('role', 'status');
    text.textContent = 'The 3D view did not load. Try again.';
    return [text, ...before];
  });
  view.replaceChildren(figure);
}

slider.addEventListener('input', () => {
  describe();
  start();
  // At most one change per drawn frame.
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => figure?.change({ float: Number(slider.value) }));
});
panel.querySelector('button').addEventListener('click', start);
describe();
