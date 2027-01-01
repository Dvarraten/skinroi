// The price chart on the public price pages (api/_lib/skin-pages/trend.js): asks for the
// prices when it comes into view, and draws them as a line with a day to point at.
const SVG = 'http://www.w3.org/2000/svg';
const HEIGHT = 220;
const PAD = { top: 12, right: 12, bottom: 24, left: 58 };
const DAY = 86400000;

const panel = document.querySelector('[data-trend]');
const plot = panel.querySelector('.plot');
const figures = panel.querySelector('.figures');
const note = panel.querySelector('.note');
const menu = panel.querySelector('select');
const buttons = [...panel.querySelectorAll('.ranges button')];
const answers = new Map();
let name = panel.dataset.trend;
let days = 90;
let trend = null;
let width = 0;

const money = (cents) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (ms, options) => new Date(ms).toLocaleDateString('en-GB', { timeZone: 'UTC', ...options });
const svg = (tag, attributes, parent) => {
  const element = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  parent?.append(element);
  return element;
};
const html = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
};

// Round numbers for the price lines: about four steps of 1, 2 or 5.
function steps(low, high) {
  const rough = (high - low) / 4;
  const size = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].find((n) => n * size >= rough) * size);
  const out = [];
  for (let at = Math.ceil(low / step) * step; at <= high; at += step) out.push(at);
  return out;
}

function message(text) {
  plot.replaceChildren(html('p', text, 'empty'));
  figures.replaceChildren();
  panel.removeAttribute('aria-busy');
}

function draw() {
  if (!trend || !width) return;
  const last = trend.points.at(-1);
  const points = days && last ? trend.points.filter((p) => p.at > Date.now() - days * DAY) : trend.points;
  if (points.length < 2) {
    message(trend.points.length < 2 ? 'No price history for this item yet.' : 'No sales in this period.');
    return;
  }
  const change = points.at(-1).cents / points[0].cents - 1;
  const prices = points.map((p) => p.cents);
  const [min, max] = [Math.min(...prices), Math.max(...prices)];
  const room = (max - min) * 0.08 || max * 0.05;
  const [low, high] = [Math.max(0, min - room), max + room];
  const [start, end] = [points[0].at, points.at(-1).at];
  const x = (at) => PAD.left + ((at - start) / (end - start)) * (width - PAD.left - PAD.right);
  const y = (cents) => HEIGHT - PAD.bottom - ((cents - low) / (high - low)) * (HEIGHT - PAD.top - PAD.bottom);

  figures.replaceChildren(...[
    ['Change', `${change > 0 ? '+' : ''}${(change * 100).toFixed(1)}%`, change >= 0 ? 'up' : 'down'],
    ['Lowest', money(min)],
    ['Highest', money(max)],
  ].map(([label, value, tone]) => {
    const box = html('span', `${label} `);
    box.append(html('b', value, tone));
    return box;
  }));

  const chart = svg('svg', { viewBox: `0 0 ${width} ${HEIGHT}`, width, height: HEIGHT, role: 'img', class: change >= 0 ? 'up' : 'down', 'aria-label': `Price from ${money(points[0].cents)} to ${money(points.at(-1).cents)}` });
  for (const cents of steps(low, high)) {
    svg('line', { x1: PAD.left, x2: width - PAD.right, y1: y(cents), y2: y(cents), class: 'grid' }, chart);
    svg('text', { x: PAD.left - 8, y: y(cents) + 4, 'text-anchor': 'end' }, chart).textContent = money(cents).replace(cents >= 10000 ? /\.00$/ : '', '');
  }
  const marks = width < 480 ? 3 : 5;
  const long = end - start > 400 * DAY;
  for (let i = 0; i < marks; i += 1) {
    const at = start + ((end - start) * i) / (marks - 1);
    svg('text', { x: x(at), y: HEIGHT - 6, 'text-anchor': i === 0 ? 'start' : i === marks - 1 ? 'end' : 'middle' }, chart).textContent = date(at, long ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
  }
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.at).toFixed(1)} ${y(p.cents).toFixed(1)}`).join('');
  svg('path', { d: `${line}L${x(end)} ${HEIGHT - PAD.bottom}L${x(start)} ${HEIGHT - PAD.bottom}Z`, class: 'area' }, chart);
  svg('path', { d: line, class: 'line' }, chart);
  const cross = svg('line', { y1: PAD.top, y2: HEIGHT - PAD.bottom, class: 'cross', visibility: 'hidden' }, chart);
  const dot = svg('circle', { r: 4.5, class: 'dot-mark', visibility: 'hidden' }, chart);

  const tip = html('div', '', 'tip');
  tip.hidden = true;
  let open = points.length - 1;
  const point = (index) => {
    open = Math.max(0, Math.min(points.length - 1, index));
    const p = points[open];
    for (const [key, value] of [['x1', x(p.at)], ['x2', x(p.at)], ['visibility', 'visible']]) cross.setAttribute(key, value);
    for (const [key, value] of [['cx', x(p.at)], ['cy', y(p.cents)], ['visibility', 'visible']]) dot.setAttribute(key, value);
    tip.replaceChildren(html('b', money(p.cents)), html('span', date(p.at, { day: 'numeric', month: 'short', year: 'numeric' })));
    if (p.sold) tip.append(html('span', `${p.sold.toLocaleString('en-US')} sold`));
    tip.hidden = false;
    // Beside the day, so that it doesn't cover its point.
    const right = x(p.at) + 12;
    tip.style.left = `${right + tip.offsetWidth > width ? x(p.at) - 12 - tip.offsetWidth : right}px`;
  };
  const away = () => {
    tip.hidden = true;
    for (const mark of [cross, dot]) mark.setAttribute('visibility', 'hidden');
  };
  const nearest = (event) => {
    const at = start + ((event.clientX - chart.getBoundingClientRect().left - PAD.left) / (width - PAD.left - PAD.right)) * (end - start);
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(p.at - at) < Math.abs(points[best].at - at)) best = i; });
    point(best);
  };
  chart.setAttribute('tabindex', '0');
  chart.addEventListener('pointermove', nearest);
  chart.addEventListener('pointerdown', nearest);
  chart.addEventListener('pointerleave', away);
  chart.addEventListener('focus', () => { if (chart.matches(':focus-visible')) point(open); });
  chart.addEventListener('blur', away);
  chart.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    point(open + step);
  });
  plot.replaceChildren(chart, tip);
  panel.removeAttribute('aria-busy');
}

async function load() {
  const asked = name;
  note.textContent = '';
  trend = null;
  figures.replaceChildren();
  plot.replaceChildren(html('div', '', 'wait'));
  panel.setAttribute('aria-busy', 'true');
  try {
    if (!answers.has(asked)) {
      const answer = await fetch(`/api/items?priceTrend=${encodeURIComponent(asked)}`, { credentials: 'omit' });
      if (!answer.ok) throw new Error(answer.status);
      const { kind, points } = await answer.json();
      answers.set(asked, { kind, points: points.map(([day, cents, sold]) => ({ at: Date.parse(day), cents, sold })) });
    }
    // Another version has been picked meanwhile.
    if (asked !== name) return;
    trend = answers.get(asked);
    if (trend.points.length > 1) {
      note.textContent = [trend.kind === 'sales' ? 'What it was sold for, as an average of each day.' : 'The lowest listing each day.', note.dataset.note].filter(Boolean).join(' ');
    }
    draw();
  } catch {
    if (asked === name) message('The price history could not be loaded. Try again later.');
  }
}

buttons.forEach((button) => button.addEventListener('click', () => {
  days = Number(button.dataset.days);
  for (const other of buttons) other.setAttribute('aria-pressed', other === button);
  draw();
}));
menu?.addEventListener('change', () => {
  name = menu.value;
  load();
});
new ResizeObserver(([entry]) => {
  const next = Math.round(entry.contentRect.width);
  if (next === width) return;
  width = next;
  draw();
}).observe(plot);
const seen = new IntersectionObserver((entries) => {
  if (!entries.some((e) => e.isIntersecting)) return;
  seen.disconnect();
  load();
}, { rootMargin: '200px' });
seen.observe(panel);
