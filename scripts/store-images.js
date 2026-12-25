// Draws the Chrome Web Store pictures: five screenshots (1280x800) and the
// small promo tile (440x280).
//
//   npm i --no-save playwright; npx playwright install chromium   (once)
//   npm run extension:images    → build-extension/images/*.png
//
// The site's pages come from the landing screenshots (public/landing, taken
// from the demo by `npm run landing:shots`), and the popup is the real one
// from extension/, run with made-up data. Needs Steam's image CDN.
const path = require('path');
const fs = require('fs');

let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is missing. Run: npm i --no-save playwright, then: npx playwright install chromium');
  process.exit(1);
}

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'build-extension', 'images');
const ORIGIN = 'https://store-images.test';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const file = (rel) => fs.readFileSync(path.join(ROOT, rel));
const dataUrl = (buf, type) => `data:${type};base64,${buf.toString('base64')}`;
const landing = (name) => dataUrl(file(`public/landing/${name}.webp`), 'image/webp');
const icons = file('src/utils/demoImages.js').toString();
const icon = (name) => {
  const at = icons.indexOf(JSON.stringify(name));
  if (at < 0) throw new Error(`No picture of ${name} in demoImages.js`);
  return icons.slice(at + JSON.stringify(name).length).match(/"([^"]+)"/)[1];
};

const HOUR = 3600 * 1000;
const STEAM_ID = '76561198000000000';
const TRADES = [
  // [type, name, hours ago, float, what became of it]
  ['incoming', '★ M9 Bayonet | Lore (Field-Tested)', 0.3, 0.2214, { status: 'waiting' }],
  ['incoming', 'M4A4 | The Emperor (Field-Tested)', 0.7, 0.1873, { status: 'waiting' }],
  ['outgoing', 'AWP | Asiimov (Field-Tested)', 3, 0.2861, { status: 'sold', platform: 'csfloat', profit: 14.56, profitPercent: 13.9 }],
  ['incoming', 'AK-47 | Neon Rider (Minimal Wear)', 5, 0.0912, { status: 'added', platform: 'csfloat', cost: 62.4, value: 66.9, unrealized: 4.5 }],
  ['outgoing', 'AK-47 | Vulcan (Minimal Wear)', 26, 0.1107, { status: 'sold', platform: 'youpin', profit: 31.2, profitPercent: 7.6 }],
];

// The popup's own page with a stand-in for the chrome.* calls it makes.
async function popup(browser, isPaired) {
  const page = await browser.newPage({ viewport: { width: 360, height: 600 }, deviceScaleFactor: 2, colorScheme: 'dark' });
  await page.route(`${ORIGIN}/**`, (route) => {
    const rel = new URL(route.request().url()).pathname;
    route.fulfill({ body: file(`extension${rel}`), contentType: TYPES[path.extname(rel)] });
  });
  const now = Date.now();
  const recent = TRADES.map(([type, marketHashName, hours, floatValue], i) => ({
    type, marketHashName, floatValue, assetid: String(i), iconUrl: icon(marketHashName), at: now - hours * HOUR,
    detectedAt: new Date(now - hours * HOUR).toISOString(),
  }));
  const stored = !isPaired ? {} : {
    skinroi_secret: 'x', skinroi_steamId: STEAM_ID, skinroi_pairedAt: now - 30 * 24 * HOUR,
    skinroi_lastPoll: { at: now - 120000, ok: true, reason: null },
    skinroi_recentTrades: recent,
  };
  await page.route('https://www.skinroi.com/**', (route) => route.fulfill({
    headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
    json: {
      results: TRADES.map(([type, , , , st], i) => ({ key: `${type}:${i}`, ...st })),
      summary: { waiting: 2, profit: 45.76, sold: 2, days: 7, holding: 10 },
    },
  }));
  await page.addInitScript(({ data, manifest, steamId }) => {
    window.chrome = {
      runtime: { getManifest: () => manifest, sendMessage() {} },
      tabs: { create() {} },
      cookies: { get: (_, cb) => cb({ value: `${steamId}%7C%7Cx` }) },
      storage: { local: {
        get: (keys, cb) => cb(Object.fromEntries([].concat(keys).filter((k) => k in data).map((k) => [k, data[k]]))),
        set: (o, cb) => { Object.assign(data, o); cb?.(); },
        remove: (_, cb) => cb?.(),
      } },
    };
  }, { data: stored, manifest: JSON.parse(file('extension/manifest.json')), steamId: STEAM_ID });
  await page.goto(`${ORIGIN}/src/popup/popup.html`);
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.activeElement?.blur());
  await page.waitForTimeout(400);
  const height = await page.evaluate(() => document.body.scrollHeight);
  await page.setViewportSize({ width: await page.evaluate(() => document.body.offsetWidth), height });
  const shot = await page.screenshot();
  await page.close();
  return dataUrl(shot, 'image/png');
}

const font = (weight) => `@font-face{font-family:Inter;font-weight:${weight};src:url(${dataUrl(file(`extension/src/popup/fonts/inter-latin-${weight}-normal.woff2`), 'font/woff2')})}`;
const STYLE = `<style>${font(400)}${font(500)}${font(600)}
  *{box-sizing:border-box;margin:0}
  body{background:#1d1d21;color:#fafafa;font-family:Inter;overflow:hidden;height:100vh;text-align:center}
  h1{font-size:46px;font-weight:600;letter-spacing:-.03em;padding-top:46px;line-height:1.1}
  p{font-size:20px;color:#a1a1aa;margin-top:12px}
  .shot{position:absolute;border-radius:14px;overflow:hidden;box-shadow:0 0 0 1px #34343a,0 24px 60px rgba(0,0,0,.5)}
  .shot img{display:block;position:absolute}
  .pop{position:absolute;border-radius:12px;box-shadow:0 0 0 1px #34343a,0 24px 60px rgba(0,0,0,.6)}
</style>`;
const head = (title, text) => `${STYLE}<h1>${title}</h1><p>${text}</p>`;
// A page shown whole: 1440x820 scaled to 1120 wide, running off the bottom.
const whole = (name) => `<div class="shot" style="left:80px;top:166px;width:1120px;height:638px"><img src="${landing(name)}" style="width:1120px"></div>`;

(async () => {
  const browser = await chromium.launch();
  const [connect, status] = await Promise.all([popup(browser, false), popup(browser, true)]);
  // Close-up: the first four cards on Trades (x 256-1030, y 94-468 of 1440x820).
  const zoom = 1.45;
  const closeUp = `<div class="shot" style="left:79px;top:186px;width:${774 * zoom}px;height:${374 * zoom}px">
    <img src="${landing('trades')}" style="width:${1440 * zoom}px;left:${-256 * zoom}px;top:${-94 * zoom}px"></div>`;
  const mark = file('src/components/Logo.jsx').toString().match(/\sd="([^"]+)"/)[1];
  const pictures = {
    '1-trades': [1280, 800, head('Your trades show up by themselves', 'Accept a trade on Steam and it is waiting in SkinROI within minutes.') + whole('trades')],
    '2-profit': [1280, 800, head('Real profit, after fees', 'What your skins cost, what they are worth now, and what is left after the marketplace fee.') + whole('portfolio')],
    '3-connect': [1280, 800, `${head('Connect with one code', 'Sign in to SkinROI, copy the code, paste it here. Then see what became of every trade.')}
      <img class="pop" src="${connect}" style="left:236px;top:176px;width:380px"><img class="pop" src="${status}" style="left:664px;top:176px;width:380px">`],
    '4-details': [1280, 800, head('Float, pattern and stickers filled in', 'Doppler phases and trade hold too. You only check the price.') + closeUp],
    '5-snipes': [1280, 800, head('Find the next flip', 'SkinROI also lists skins selling for less than on other markets.') + whole('snipes')],
    'promo-440x280': [440, 280, `${STYLE}<svg viewBox="0 0 48 48" width="150" height="150" style="margin-top:65px"><rect x="3" y="3" width="42" height="42" rx="11" fill="#fafafa"/>
      <path d="${mark}" fill="none" stroke="#1d1d21" stroke-width="4.6" stroke-linecap="round"/></svg>`],
  };
  fs.mkdirSync(OUT, { recursive: true });
  const page = await browser.newPage();
  for (const [name, [width, height, html]] of Object.entries(pictures)) {
    await page.setViewportSize({ width, height });
    await page.setContent(`<!doctype html>${html}`);
    await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
    await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  }
  await browser.close();
  console.log(`Wrote ${Object.keys(pictures).length} pictures to ${path.relative(process.cwd(), OUT)}`);
})();
