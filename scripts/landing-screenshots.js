// Takes the landing page screenshots (public/landing/*.webp) from the demo.
// The demo is all local data, so this needs no login, no Redis and no API:
// only the frontend and a network that can reach Steam's image CDN.
//
//   npm start                                   (in one terminal)
//   npm i --no-save playwright                  (once)
//   npx playwright install chromium             (once)
//   npm run landing:shots                       (in another terminal)
//
// Options (environment variables): SKINROI_URL (default http://localhost:3000),
// SHOTS_THEME=light for Light mode (files end in -light), SHOTS_SCALE (default 2: sharp on
// high-DPI screens). Writes import, snipes, portfolio, sold, trades and analytics .webp: a 1440x820 layout saved at 2880x1640,
// and the same pages as a phone shows them (-phone, 390x600 at 780x1200).
const path = require('path');
const fs = require('fs');

let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is missing. Run: npm i --no-save playwright, then: npx playwright install chromium');
  process.exit(1);
}

const BASE = process.env.SKINROI_URL || 'http://localhost:3000';
const THEME = process.env.SHOTS_THEME === 'light' ? 'light' : 'dark';
const OUT = process.env.SHOTS_OUT || path.join(__dirname, '..', 'public', 'landing');
const DEVICES = [
  { suffix: '', viewport: { width: 1440, height: 820 } },
  { suffix: '-phone', phone: true, viewport: { width: 390, height: 600 } },
];
const SCALE = Number(process.env.SHOTS_SCALE) || 2;

// [file, sidebar button to open the page, its address (the phone's tab bar lacks some)]
const SHOTS = [
  ['import', 'Import Inventory', '/import'],
  ['snipes', 'Snipes', '/snipes'],
  ['portfolio', 'Portfolio', '/'],
  ['sold', null, '/sold'], // a tab on Portfolio, so opened by its address
  // Before Trades, where a trade is added: Analytics and Portfolio then show the same value.
  ['analytics', 'Analytics', '/analytics'],
  ['trades', 'Trades', '/trades'],
];
// Light shots get their own files so the landing page can match the theme.
const SUFFIX = THEME === 'light' ? '-light' : '';

async function waitForImages(page) {
  // Every <img> on screen loaded (or failed), then a moment for fades.
  await page.waitForFunction(() => [...document.images].every((img) => img.complete), null, { timeout: 20000 })
    .catch(() => console.warn('  some images did not finish loading'));
  const broken = await page.evaluate(() => [...document.images]
    .filter((img) => img.complete && img.naturalWidth === 0 && img.getBoundingClientRect().width > 0)
    .map((img) => img.src));
  if (broken.length) console.warn(`  ${broken.length} image(s) failed, e.g. ${broken[0].slice(0, 90)}…`);
  await page.waitForTimeout(600);
}

// Playwright saves PNG or JPEG only, so the page's own canvas encodes WebP.
async function toWebp(page, png) {
  const dataUrl = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext('2d').drawImage(img, 0, 0);
    return canvas.toDataURL('image/webp', 0.86);
  }, png.toString('base64'));
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}

async function takeShots(browser, { suffix, viewport, phone = false }) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: SCALE, isMobile: phone, hasTouch: phone });
  await page.addInitScript((theme) => {
    sessionStorage.setItem('skinroi-demo', '1');
    sessionStorage.setItem('skinroi-demo-guide-done', '1'); // no tour box in the shots
    localStorage.setItem('cs2-theme', theme);
    localStorage.setItem('skinroi-view-mode', 'grid');
    localStorage.setItem('skinroi-handle-view', 'list');
  }, THEME);

  await page.goto(BASE, { waitUntil: 'networkidle' });
  // The landing page crops the sidebar away, so the page fills its side: no dark edge, no round corners.
  await page.addStyleTag({ content: 'main { margin: 0 !important; border-radius: 0 !important; }' });
  const nav = page.getByRole('navigation', { name: 'Main' }).first();

  const shots = [];
  for (const [file, label, address] of SHOTS) {
    if (phone || !label) {
      await page.evaluate((to) => {
        // A new `entry` is how the app tells a page change from a closed popup (overlayHistory.js).
        window.history.pushState({ entry: `shot-${to}` }, '', to);
        window.dispatchEvent(new PopStateEvent('popstate'));
        window.scrollTo(0, 0);
      }, address);
      await page.waitForTimeout(500);
    } else await nav.getByRole('button', { name: label, exact: false }).first().click();
    // Import: the demo starts with an empty portfolio and some skins already
    // picked and priced; type the price of the next three, as a new user would.
    if (label === 'Import Inventory') {
      const fields = page.locator('input[type=number]');
      const typed = ['168.25', '412.75', '4.12'];
      const values = await fields.evaluateAll((els) => els.map((el) => el.value));
      const first = values.indexOf('');
      for (let i = 0; i < typed.length; i++) await fields.nth(first + i).fill(typed[i]);
      await page.mouse.move(0, viewport.height - 1);
    }
    // Add one incoming trade so Recent activity isn't empty in the shot.
    if (label === 'Trades') {
      const add = page.getByTitle(/^Add to portfolio/).first();
      if (await add.isEnabled().catch(() => false)) {
        await add.click();
        await page.waitForTimeout(1500);
        // Close the "Added" toast (its Dismiss is the last one; cards have their own).
        await page.getByText('Added to your portfolio').locator('..')
          .getByRole('button', { name: 'Dismiss' }).click({ timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(400);
      }
    }
    // The shots should look signed in: no demo strip, no "Example deals"
    // notes, and an account row instead of the sidebar's Sign in button.
    await page.evaluate((isPhone) => {
      document.querySelector('[data-demo-banner]')?.remove();
      const byText = (sel, re) => [...document.querySelectorAll(sel)].filter((e) => re.test(e.textContent.trim()));
      byText('span', /^(Example deals|Delayed 15\+ min preview)$/).forEach((e) => e.remove());
      byText('button', /^Sign in for real time$/).forEach((e) => e.parentElement?.remove());
      // Hide React's button and put a stand-in beside it (rewriting the button
      // itself breaks React's next render of the sidebar).
      byText('nav button, aside button, button', /^Sign in with Steam$/).forEach((b) => {
        if (b.previousElementSibling?.dataset.shotAccount) return;
        const row = document.createElement('div');
        row.dataset.shotAccount = '1';
        row.className = 'flex items-center gap-2.5 p-1.5 rounded-lg w-full text-[13px] font-medium';
        row.innerHTML = '<span style="width:28px;height:28px;border-radius:9999px;background:rgba(127,127,127,.28)"></span>'
          + (isPhone ? '' : '<span>Trader</span>');
        if (isPhone) row.style.cssText = 'width:auto;margin-left:auto';
        b.style.display = 'none';
        b.before(row);
      });
    }, phone);
    await page.mouse.move(0, viewport.height - 1);
    await waitForImages(page);
    // Typing prices on a phone scrolls down: back to the top, or for Import to
    // the first row of skins (its intro fills a phone's screen).
    await page.evaluate((top) => {
      document.activeElement?.blur();
      // The page scrolls inside the app, not the window.
      document.querySelectorAll('*').forEach((el) => { if (el.scrollTop) el.scrollTo({ top, behavior: 'instant' }); });
    }, phone && label === 'Import Inventory' ? 318 : 0);
    // Sold: down to the tabs, so the cards fill the picture and not the charts above.
    if (file === 'sold') {
      await page.getByRole('button', { name: /^Sold \d+/ }).evaluate((tab, gap) => {
        const scroller = [...document.querySelectorAll('*')].find((el) => el.contains(tab)
          && el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) || document.scrollingElement;
        scroller.scrollTo({ top: scroller.scrollTop + tab.getBoundingClientRect().top - gap, behavior: 'instant' });
      }, phone ? 64 : 20);
    }
    await page.waitForTimeout(400);
    const png = await page.screenshot();
    // Written at the end: a new file in public/ makes the dev server reload
    // the page, which would reset the demo halfway through.
    shots.push([path.join(OUT, `${file}${suffix}${SUFFIX}.webp`), await toWebp(page, png)]);
    // Then add them, so the other pages show a full portfolio.
    if (label === 'Import Inventory') {
      await page.locator('button', { hasText: /Add \d+ to portfolio/ }).evaluate((b) => b.click());
      await page.waitForTimeout(1500);
      await page.getByText(/^Added \d+ items to your portfolio$/).locator('..')
        .getByRole('button', { name: 'Dismiss' }).click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(400);
    }
  }

  await page.close();
  return shots;
}

(async () => {
  const browser = await chromium.launch();
  const shots = [];
  for (const device of DEVICES) shots.push(...await takeShots(browser, device));
  await browser.close();
  for (const [out, data] of shots) {
    fs.writeFileSync(out, data);
    console.log(`saved ${path.relative(process.cwd(), out)}`);
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
