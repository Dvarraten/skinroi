// The 3D view in the place of an item's picture, for the sliders under it
// (float-preview.js, item-preview.js). It loads the first time it is asked for, and the
// picture stays, dimmed under a sign that says so, until there is something to show.
import { viewer } from '/pattern-tools/viewer.js';

const SLOW_MS = 6000;

// panel: the .preview element. item() gives { target, options } to load; it may be a promise.
export function view3d(panel, item) {
  const button = panel.querySelector('button');
  const note = panel.querySelector('.note');
  const about = note.textContent;
  const hero = panel.closest('.panel').querySelector('.hero');
  const sign = document.createElement('div');
  sign.className = 'loading-sign';
  sign.setAttribute('role', 'status');
  let figure = null;
  let slow = 0;

  function show(state) {
    const loading = state === 'loading';
    hero.classList.toggle('in-3d', state === 'loaded');
    hero.classList.toggle('loading-3d', loading);
    panel.classList.toggle('loading', loading);
    button.hidden = state === 'loaded';
    button.disabled = loading;
    button.textContent = loading ? 'Loading' : 'Show in 3D';
    note.textContent = state === 'failed' ? 'The 3D view did not load. Try again.' : about;
    clearTimeout(slow);
    sign.innerHTML = loading ? '<i></i><b>Loading 3D view</b>' : '';
    if (loading) {
      slow = setTimeout(() => sign.insertAdjacentHTML('beforeend', '<small>The first time can take a while</small>'), SLOW_MS);
    }
  }

  function failed() {
    figure = null;
    show('failed');
    return [];
  }

  async function start() {
    if (figure || panel.classList.contains('loading')) return;
    hero.append(sign);
    show('loading');
    try {
      const { target, options } = await item();
      figure = viewer(target, options, failed, 'bg=transparent');
      figure.addEventListener('loaded', () => show('loaded'));
      hero.append(figure);
    } catch {
      failed();
    }
  }
  button.addEventListener('click', start);

  let frame = 0;
  return {
    start,
    // Starts the view if need be. At most one change per drawn frame.
    change(options) {
      start();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => figure?.change(options));
    },
    // Another item in the same view.
    async swap() {
      if (!figure) return start();
      show('loading');
      const { target, options } = await item();
      return figure?.show(target, options);
    },
  };
}
