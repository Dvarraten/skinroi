// Makes the picture shown when a skinroi.com link is shared (public/share-1.png,
// og:image in public/index.html). Needs Playwright, as landing-screenshots.js
// does, and access to Steam's image CDN:
//
//   node scripts/share-image.js
//
// Apps cache the picture by its address: after a change, save it under a new
// name and update index.html.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'public', 'share-1.png');
const FONT = path.join(ROOT, 'node_modules/@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2');
// Deals from the demo's Snipes: [name in demoImages.js, name in the picture, buy price, profit after fees].
const DEALS = [
  ['AWP | Asiimov (Field-Tested)', 'AWP Asiimov', '$106.90', '+$12.56'],
  ['AK-47 | Asiimov (Field-Tested)', 'AK-47 Asiimov', '$41.20', '+$5.35'],
  ['AWP | Hyper Beast (Field-Tested)', 'AWP Hyper Beast', '$27.90', '+$3.26'],
];

const dataUrl = (type, buffer) => `data:${type};base64,${Buffer.from(buffer).toString('base64')}`;

// Steam's picture of a skin, at the address in the demo's list.
async function skinPicture(name) {
  const list = fs.readFileSync(path.join(ROOT, 'src/utils/demoImages.js'), 'utf8');
  const icon = list.split(`"${name}":`)[1].match(/"([^"]+)"/)[1];
  const res = await fetch(`https://community.akamai.steamstatic.com/economy/image/${icon}/1024fx1024f`);
  if (!res.ok) throw new Error(`Steam's image CDN answered ${res.status} for ${name}`);
  return dataUrl('image/png', await res.arrayBuffer());
}

const html = (font, pictures) => `<!DOCTYPE html><style>
@font-face { font-family: Hanken; src: url(${font}); font-weight: 100 900; }
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; overflow: hidden; background: #0c0c0d; color: #f7f7f8; font-family: Hanken; font-variant-numeric: tabular-nums; -webkit-font-smoothing: antialiased; }
body > * { position: absolute; }
.muted { color: #a0a0a8; }
.logo { left: 60px; top: 54px; display: flex; align-items: center; gap: 16px; font-size: 39.5px; font-weight: 600; letter-spacing: -.03em; line-height: 1; }
.logo .muted { font-weight: 500; }
h1 { left: 60px; top: 176px; font-size: 80px; font-weight: 600; letter-spacing: -.04em; line-height: 1.02; }
.sub { left: 62px; bottom: 62px; font-size: 32px; letter-spacing: -.015em; line-height: 1.3; }
.deals { right: 44px; top: 62px; width: 612px; display: grid; gap: 16px; }
.deal { display: flex; align-items: center; gap: 24px; height: 158px; padding: 14px 30px 14px 14px; background: #202023; border-radius: 22px; }
.picture { display: flex; align-items: center; justify-content: center; width: 190px; height: 130px; background: #111113; border-radius: 16px; }
.picture img { width: 172px; height: 118px; object-fit: contain; }
.text { flex: 1; font-size: 25px; }
.text b { display: block; margin-bottom: 8px; font-size: 27px; font-weight: 600; letter-spacing: -.02em; }
.profit { color: #22c55e; font-size: 40px; font-weight: 600; letter-spacing: -.03em; }
</style>
<div class="logo">
  <svg viewBox="3 3 42 42" width="52" height="52"><rect x="3" y="3" width="42" height="42" rx="11" fill="#f7f7f8"/><path d="M32.5 15.5H21.25a5.25 5.25 0 0 0 0 10.5h5.5a5.25 5.25 0 0 1 0 10.5H15.5" fill="none" stroke="#0c0c0d" stroke-width="4.6" stroke-linecap="round"/></svg>
  <span>skin<span class="muted">roi</span></span>
</div>
<h1>Find skins<br>under<br>market price</h1>
<p class="sub muted">Then track every trade<br>and your profit</p>
<div class="deals">${DEALS.map(([, name, price, profit], i) => `
  <div class="deal">
    <div class="picture"><img src="${pictures[i]}"></div>
    <div class="text"><b>${name}</b><span class="muted">Buy at</span> ${price}</div>
    <div class="profit">${profit}</div>
  </div>`).join('')}
</div>`;

// Steam's pictures have a wide empty margin: cut it off.
function trim(page, src) {
  return page.evaluate(async (url) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, img.width, img.height);
    let [left, top, right, bottom] = [img.width, img.height, 0, 0];
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        if (data[(y * img.width + x) * 4 + 3] <= 12) continue;
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
    }
    canvas.width = right - left + 1;
    canvas.height = bottom - top + 1;
    ctx.drawImage(img, -left, -top);
    return canvas.toDataURL();
  }, src);
}

(async () => {
  const originals = await Promise.all(DEALS.map(([name]) => skinPicture(name)));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const pictures = [];
  for (const original of originals) pictures.push(await trim(page, original));
  await page.setContent(html(dataUrl('font/woff2', fs.readFileSync(FONT)), pictures));
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: OUT });
  await browser.close();
  console.log(`saved ${path.relative(process.cwd(), OUT)}`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
