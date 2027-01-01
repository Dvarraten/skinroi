// The preview on a charm's, sticker's or agent's page (api/_lib/skin-pages/item-preview.js):
// the 3D view, and for a charm a slider for its pattern, for a sticker one for how scraped it is.
import { view3d } from '/skin-pages/view-3d.js';

const panel = document.querySelector('.preview');
const slider = panel.querySelector('input[type=range]');
const number = panel.querySelector('input[type=number]');
const scraped = panel.querySelector('output b');

const options = () => {
  if (number) return { charm_pattern: Number(slider.value) };
  return slider ? { sticker_wear: Number(slider.value) / 100 } : {};
};
const view = view3d(panel, () => ({ target: { inspect: panel.dataset.item }, options: options() }));

function read() {
  if (number && document.activeElement !== number) number.value = slider.value;
  if (scraped) scraped.textContent = `${slider.value}%`;
}
slider?.addEventListener('input', () => {
  // A dragged slider has the say again, also when the number was typed last.
  if (number) number.value = slider.value;
  read();
  view.change(options());
});
number?.addEventListener('input', () => {
  const pattern = Math.round(Number(number.value));
  if (number.value === '' || !(pattern >= 0 && pattern <= Number(slider.max))) return;
  slider.value = pattern;
  view.change(options());
});
number?.addEventListener('blur', () => { number.value = slider.value; });
if (slider) read();
