// Starts the CSFloat listing watch with its own browser profile.
//
//   npm run watch:login   sign in with the account to use (once)
//   npm run watch         run until Ctrl+C
//   npm run watch:once    one round, then exit
//   npm run watch:test    send yourself a test DM on Discord, then exit

import { execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { config, WATCH_CHECK_GAP_MS, WATCH_LOCK_PORT, WATCH_MIN_GAP_MS, WATCH_ITEM_GAP_MS, WATCH_PROFILE_DIR } from './config.js';
import { createCsfloatPage } from './browser.js';
import { createCardRenderer } from './card.js';
import { createDiscord } from './discord.js';
import { CsfloatPausedError, createGate } from './gate.js';
import { NotPairedError, createSkinroiClient } from './skinroi.js';
import { fileStore } from './state.js';
import { createWatch } from './watch.js';
import { setFeeOverrides } from '../../src/utils/platformFees.js';

const has = (flag) => process.argv.includes(flag);
const log = (...a) => console.log(new Date().toLocaleTimeString('sv-SE'), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (msg) => { console.error(msg); process.exit(1); };

// Settings on the site are saved in the browser, so the messages can't see them.
setFeeOverrides({ youpin: config.youpinFee });

let csf = null;
const testing = has('--test-alert');
const cards = createCardRenderer({ sparePage: testing ? null : () => csf.newPage() });
const discord = createDiscord({ token: config.discordBotToken, userId: config.discordUserId, renderCard: cards.render, cardWaitMs: testing ? 30_000 : undefined, log });

const TEST_IMAGE = 'https://community.akamai.steamstatic.com/economy/image/i0CoZ81Ui0m-9KwlBY1L_18myuGuq1wfhWSaZgMttyVfPaERSR0Wqmu7LAocGIGz3UqlXOLrxM-vMGmW8VNxu5Dx60noTyLwlcK3wiFO0POlPPNSI_-RHGavzOtyufRkASq2lkxx4W-HnNyqJC3FZwYoC5p0Q7FfthW6wdWxPu-371Pdit5HnyXgznQeHYY5wyA';
if (testing) {
  if (!discord.enabled) fail('Put DISCORD_BOT_TOKEN and DISCORD_USER_ID in worker/.env first (see README).');
  await discord.send({
    id: '1', name: 'AK-47 | Redline (Field-Tested)', phase: null, priceUsd: 100, float: 0.1534, paintSeed: 412, image: TEST_IMAGE, stickers: 0,
    buffUsd: 110, youpinUsd: 108, orderUsd: 98, liquidity: 90, trendPct: 2.4, score: 66,
    reasons: [{ type: 'buff', pct: 9.1 }, { type: 'order', pct: 2 }],
  }).catch((err) => fail(`Could not send: ${err.message}`));
  await cards.close();
  console.log(discord.cardError()
    ? 'Sent, but only as text: the card could not be drawn. Try: npx playwright install chromium'
    : 'Sent with a card. Check your Discord messages.');
  process.exit(0);
}

const secret = config.secret || fileStore('pairing').read().secret || '';
if (!secret) fail('Not paired. Put SKINROI_SECRET in worker/.env, or run: npm run pair -- ABCD-EFGH');

// Only one watch at a time: two would share the browser profile and double the
// calls. A port instead of a pid file, since Windows frees it after a crash.
const lock = createServer();
await new Promise((resolve) => {
  lock.once('error', () => fail('The listing watch is already running on this computer.'));
  lock.listen(WATCH_LOCK_PORT, '127.0.0.1', resolve);
});

let watch = null;
const makeGate = (name, gapMs, { spread = true, pace = false } = {}) => createGate({
  store: fileStore(name),
  doFetch: (path) => csf.pageFetch(path),
  gapMs,
  spread,
  pace,
  onLimit: (event) => watch.noteLimit(event),
});
const gate = makeGate('csfloat-gate-watch', WATCH_MIN_GAP_MS, { pace: true });
const ordersGate = makeGate('csfloat-gate-watch-orders', WATCH_ITEM_GAP_MS);
// Not spread out over the day: an alert waits for this one. With the day's calls
// used up, alerts go out without a trend.
const trendGate = makeGate('csfloat-gate-watch-trend', WATCH_ITEM_GAP_MS, { spread: false });
const tradesGate = makeGate('csfloat-gate-watch-trades', WATCH_ITEM_GAP_MS);
const similarGate = makeGate('csfloat-gate-watch-similar', WATCH_ITEM_GAP_MS);
const checkGate = makeGate('csfloat-gate-watch-check', WATCH_CHECK_GAP_MS);
csf = createCsfloatPage({ gate, log, profileDir: WATCH_PROFILE_DIR, loginCommand: 'npm run watch:login' });

const feedMs = config.watchSeconds * 1000;
watch = createWatch({
  csfetch: (path) => gate.fetch(path),
  ordersFetch: (path) => ordersGate.fetch(path),
  checkFetch: (path) => checkGate.fetch(path),
  trendFetch: (path) => trendGate.fetch(path),
  tradesFetch: (path) => tradesGate.fetch(path),
  similarFetch: (path) => similarGate.fetch(path),
  skinroi: createSkinroiClient({ baseUrl: config.skinroiUrl, secret }),
  notify: discord,
  store: fileStore('watch'),
  resultsStore: fileStore('watch-results'),
  undercutStore: fileStore('watch-undercut'),
  log,
});

async function shutdown(code = 0) {
  await Promise.all([csf.close(), cards.close()]);
  process.exit(code);
}
process.on('SIGINT', () => { log('Stopping…'); shutdown(0); });

// Which code this is: after a merge the program needs git pull and a restart.
function version() {
  try {
    return execFileSync('git', ['log', '-1', '--format=%h, %cd', '--date=short'], { cwd: import.meta.dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }).trim();
  } catch {
    return 'unknown';
  }
}
log(`version ${version()}`);
log(`Listing watch → ${config.skinroiUrl}, about every ${config.watchSeconds} s, ${discord.enabled ? 'alerts as Discord DMs' : 'Discord is not set up: alerts only on the page'}`);

// Ready before the first alert. If it can't open, alerts go out as text.
if (discord.enabled) {
  cards.start().then(
    () => log('cards for the messages are ready'),
    (err) => log(`cards are drawn in the CSFloat browser instead: ${err.message.split('\n')[0]}`),
  );
}

// Sleeps, but not past the moment the watch is turned on or off on the page.
// Undercuts are still looked for while CSFloat has paused the feed.
async function sleepWhile(on, ms) {
  const until = Date.now() + ms;
  while (Date.now() < until && await watch.isOn() === on) {
    if (on) await csf.prepare().then(() => watch.undercuts());
    await sleep(Math.max(0, Math.min(until - Date.now(), on ? 20_000 : 60_000)));
  }
}

let checkedAccount = false;
let resting = false;
for (;;) {
  const started = Date.now();
  try {
    if (!await watch.isOn()) {
      if (!resting) log('turned off on the CSFloat Watch page: no CSFloat calls, no messages');
      resting = true;
      await csf.close();
      await watch.rest();
      if (has('--once')) await shutdown(0);
      await sleepWhile(false, 5 * 60_000);
      continue;
    }
    if (resting) log('turned on again');
    resting = false;
    const paused = gate.pausedUntil();
    if (paused) throw new CsfloatPausedError(paused);
    await csf.prepare();
    if (!checkedAccount) {
      const account = await watch.readAccount();
      checkedAccount = true;
      log(account ? `signed in to CSFloat as ${account}` : 'not signed in to CSFloat, run: npm run watch:login');
    }
    log(await watch.runRound());
  } catch (err) {
    if (err instanceof NotPairedError) {
      console.error(`SkinROI refused the secret: ${err.message}. Pair again (see README).`);
      await shutdown(1);
    }
    log(err.message || String(err));
    const pausedUntil = err instanceof CsfloatPausedError ? err.until : null;
    await watch.report({ error: err.message || String(err), pausedUntil }).catch(() => {});
    if (pausedUntil && gate.perHour()) log(`new listings are read every ${Math.round(gate.gapMs() / 1000)} s from now on, to stay under CSFloat's limit`);
    if (pausedUntil && !has('--once')) await sleepWhile(true, Math.min(pausedUntil - Date.now(), 5 * 60_000)).catch(() => {});
    // A crashed browser is reopened next round.
    else if (!pausedUntil) await csf.close();
  }
  if (has('--once')) await shutdown(0);
  await sleep(Math.max(1000, feedMs - (Date.now() - started)));
}
