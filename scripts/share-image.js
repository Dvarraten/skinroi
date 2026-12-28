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
const SKIN = '★ Karambit | Doppler (Factory New)|Ruby';

// Steam's picture address for the skin, from the demo's list.
function skinUrl() {
  const list = fs.readFileSync(path.join(ROOT, 'src/utils/demoImages.js'), 'utf8');
  const icon = list.split(`"${SKIN}":`)[1].match(/"([^"]+)"/)[1];
  return `https://community.akamai.steamstatic.com/economy/image/${icon}/1024fx1024f`;
}

const dataUrl = (type, buffer) => `data:${type};base64,${Buffer.from(buffer).toString('base64')}`;

// The amounts are the demo portfolio's: bought for $4,280, sold for $4,695, after fees.
const html = (font, skin) => `<style>
@font-face { font-family: Hanken; src: url(${font}); font-weight: 100 900; }
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; overflow: hidden; background: #0c0c0d; color: #f7f7f8; font-family: Hanken; -webkit-font-smoothing: antialiased; }
body > * { position: absolute; }
.muted { color: #a0a0a8; }
.side { right: 0; top: 0; width: 620px; height: 630px; background: #151517; }
.skin { left: 640px; top: 50px; width: 500px; height: 350px; object-fit: contain; filter: drop-shadow(0 30px 40px #000a); }
.logo { left: 60px; top: 54px; display: flex; align-items: center; gap: 16px; font-size: 39.5px; font-weight: 600; letter-spacing: -.03em; line-height: 1; }
.logo .muted { font-weight: 500; }
h1 { left: 60px; top: 196px; font-size: 88px; font-weight: 600; letter-spacing: -.04em; line-height: 1.02; }
.sub { left: 62px; top: 404px; font-size: 34px; letter-spacing: -.015em; }
.sale { right: 54px; bottom: 50px; width: 512px; padding: 24px 30px; display: flex; justify-content: space-between; align-items: center; background: #202023; border-radius: 22px; font-size: 27px; line-height: 1.5; }
.sale b { font-weight: 600; }
.sale .profit { color: #22c55e; font-size: 62px; font-weight: 600; letter-spacing: -.04em; }
</style>
<div class="side"></div>
<img class="skin" src="${skin}">
<div class="logo">
  <svg viewBox="3 3 42 42" width="52" height="52"><rect x="3" y="3" width="42" height="42" rx="11" fill="#f7f7f8"/><path d="M32.5 15.5H21.25a5.25 5.25 0 0 0 0 10.5h5.5a5.25 5.25 0 0 1 0 10.5H15.5" fill="none" stroke="#0c0c0d" stroke-width="4.6" stroke-linecap="round"/></svg>
  <span>skin<span class="muted">roi</span></span>
</div>
<h1>Trade skins.<br>It logs itself.</h1>
<p class="sub muted">Profit tracker for CS2 traders</p>
<div class="sale"><div><b>Karambit Ruby</b><br><span class="muted">Sold, logged for you</span></div><div class="profit">+$321</div></div>`;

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
  const res = await fetch(skinUrl());
  if (!res.ok) throw new Error(`Steam's image CDN answered ${res.status}`);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const skin = await trim(page, dataUrl('image/png', await res.arrayBuffer()));
  await page.setContent(html(dataUrl('font/woff2', fs.readFileSync(FONT)), skin));
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: OUT });
  await browser.close();
  console.log(`saved ${path.relative(process.cwd(), OUT)}`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
