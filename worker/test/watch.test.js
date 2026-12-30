import { config } from '../src/config.js';
import { setFeeOverrides } from '../../src/utils/platformFees.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_WATCH_SETTINGS, floatRange, watchReasons } from '../../src/shared/listingWatch.js';
import { alertMessage, createDiscord } from '../src/discord.js';
import { startupScript } from '../src/autostart.js';
import { createFollowUp, nextCheckAt } from '../src/followup.js';
import { CsfloatPausedError, createGate, paceAfterRefusal, spreadGapMs } from '../src/gate.js';
import { memoryStore } from '../src/state.js';
import { createWatch, watchFeedPath } from '../src/watch.js';

const T0 = 1_800_000_000_000;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const AK = 'AK-47 | Redline (Field-Tested)';
const row = (id, usd, extra = {}) => ({
  id: String(id), type: 'buy_now', price: Math.round(usd * 100), created_at: new Date(T0 - 30_000).toISOString(),
  reference: { predicted_price: 20000 },
  item: { market_hash_name: AK, float_value: 0.2, paint_index: 282, icon_url: 'x', scm: { volume: 50 } },
  ...extra,
});

// A fake CSFloat + SkinROI. feed / orders can be changed per round.
function setup({ feed = [], orders = [], buff = null, youpin = null, settings = {}, ordersStatus = 200, states = {}, graph = [] } = {}) {
  let t = T0;
  const w = { feed, buff, youpin, orders, paths: [], sent: [], checkIns: [], ordersStatus };
  const csfetch = async (p) => {
    w.paths.push(p);
    if (p.includes('/buy-orders')) return json(w.ordersStatus === 200 ? w.orders : { message: 'Disable your VPN to view buy orders' }, w.ordersStatus);
    if (p.includes('/history/')) return json(graph);
    return json({ data: w.feed });
  };
  const checkFetch = async (p) => json(states[p.split('/').pop()] || { state: 'listed' });
  const skinroi = {
    watchCheckIn: async (b) => {
      w.checkIns.push(b);
      return {
        settings: { ...DEFAULT_WATCH_SETTINGS, ...settings },
        refs: Object.fromEntries((b.items || []).map((i) => [i.name, { buff163: w.buff && { askUsd: w.buff, priceUsd: w.buff, bidUsd: w.buff * 0.9, count: 300 }, youpin: w.youpin ? { askUsd: w.youpin, priceUsd: w.youpin } : null }])),
      };
    },
  };
  w.edits = [];
  const notify = {
    enabled: true,
    send: async (a) => { w.sent.push(a); return `m${a.id}`; },
    update: async (id, a) => { w.edits.push([id, a]); },
  };
  w.watch = createWatch({ csfetch, checkFetch, skinroi, notify, store: memoryStore(), now: () => t });
  w.advance = (ms) => { t += ms; };
  return w;
}

test('the feed call uses the filters from the CSFloat search', () => {
  const q = new URL(watchFeedPath(DEFAULT_WATCH_SETTINGS), 'https://csfloat.com').searchParams;
  assert.deepEqual(Object.fromEntries(q), {
    category: '1', sort_by: 'most_recent', max_float: '0.36', min_price: '10067', max_price: '208054', type: 'buy_now', limit: '50',
  });
});

test('the Buff163 and buy order rules, at and around their limits', () => {
  const types = (price, prices) => watchReasons(price, prices, DEFAULT_WATCH_SETTINGS).map((r) => r.type);
  assert.deepEqual(types(190, { buffUsd: 200 }), ['buff']);
  assert.deepEqual(types(190.5, { buffUsd: 200 }), []);
  assert.deepEqual(types(103, { orderUsd: 100 }), ['order']);
  assert.deepEqual(types(103.5, { orderUsd: 100 }), []);
  assert.deepEqual(types(99, { orderUsd: 100 }), ['order']);
  assert.deepEqual(types(100, {}), []);
});

test('a listing under Buff163 alerts at once, and only one message is sent', async () => {
  const w = setup({ feed: [row(1, 180)], buff: 200, orders: [{ price: 17900 }, { price: 17000 }] });
  await w.watch.runRound();
  await w.watch.runRound();
  assert.equal(w.sent.length, 1);
  assert.deepEqual(w.sent[0].reasons.map((r) => r.type), ['buff']);
  assert.equal(w.sent[0].orderUsd, null, 'the message does not wait for the buy order');
  assert.doesNotMatch(JSON.stringify(alertMessage(w.sent[0])), /Top buy order/);
  assert.equal(w.edits.at(-1)[1].orderUsd, 179, 'it is edited in the same round');
  const last = w.checkIns.flatMap((c) => c.alerts || []).at(-1);
  assert.deepEqual(last.reasons.map((r) => r.type), ['buff', 'order'], 'the page gets what the lookups added');
  assert.deepEqual(w.edits.at(-1)[0], 'm1', 'and the message is edited, not sent again');
  assert.equal(w.edits.at(-1)[1].orderUsd, 179);
  assert.equal(last.orderUsd, 179);
  assert.ok(last.liquidity > 0);
});

test('float ranges: borders belong to the range above', () => {
  const label = (f) => floatRange(f)?.label;
  assert.deepEqual([0, 0.0099, 0.01, 0.0699, 0.07, 0.15, 0.1799, 0.18, 0.36, 1].map(label),
    ['0.00-0.01', '0.00-0.01', '0.01-0.02', '0.04-0.07', '0.07-0.08', '0.15-0.18', '0.15-0.18', '0.18-0.21', '0.27-0.38', '0.45-1.00']);
  assert.equal(floatRange(null), null);
});

test('a buy order is kept 48 h: shown with its age until the fresh one is read', async () => {
  const w = setup({ feed: [row(1, 150)], buff: 200, orders: [{ price: 14000 }] });
  await w.watch.runRound();
  w.advance(3 * 3600_000);
  w.orders = [{ price: 13000 }];
  w.feed = [2].map((id) => row(id, 150, { created_at: new Date(T0 + 3 * 3600_000).toISOString() }));
  await w.watch.runRound();
  assert.deepEqual(w.sent.map((a) => a.id), ['1', '2']);
  assert.equal(w.sent[1].orderUsd, 140);
  assert.match(JSON.stringify(alertMessage(w.sent[1], T0 + 3 * 3600_000)), /Top buy order, 3 h old/);
  const fresh = w.edits.at(-1)[1];
  assert.deepEqual([fresh.id, fresh.orderUsd, fresh.orderAt], ['2', 130, undefined]);
  w.advance(49 * 3600_000);
  w.feed = [row(4, 150, { created_at: new Date(T0 + 52 * 3600_000).toISOString() })];
  await w.watch.runRound();
  assert.equal(w.sent.at(-1).orderUsd, null);
});

test('a saved buy order never triggers the rule by itself', async () => {
  const w = setup({ feed: [row(1, 150)], orders: [{ price: 15000 }] });
  await w.watch.runRound();
  assert.equal(w.sent.length, 1);
  w.orders = [{ price: 10000 }];
  w.feed = [row(2, 150)];
  await w.watch.runRound();
  assert.equal(w.sent.length, 1);
});

test('a message goes out while a buy order lookup is still open', async () => {
  const sent = [];
  const open = [];
  const watch = createWatch({
    csfetch: async () => json({ data: [row(1, 150)] }),
    ordersFetch: () => new Promise((resolve) => { open.push(() => resolve(json([]))); }),
    skinroi: { watchCheckIn: async (b) => ({ settings: {}, refs: Object.fromEntries((b.items || []).map((i) => [i.name, { buff163: { askUsd: 200 } }])) }) },
    notify: { enabled: true, send: async (a) => { sent.push(a.id); return 'm'; }, update: async () => {} },
    store: memoryStore(), now: () => T0,
  });
  const done = watch.runRound();
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(open.length, 1);
  assert.deepEqual(sent, ['1']);
  open[0]();
  await done;
});

// A listing that had to wait for its price before it could be announced.
async function waited(id, state) {
  const w = setup({ feed: [row(id, 150)], buff: null, settings: { minLiquidity: 50 }, states: { [id]: state } });
  await w.watch.runRound();
  w.buff = 200;
  w.advance(130_000);
  return [w, await w.watch.runRound()];
}

test('a listing that sold while it waited is not announced', async () => {
  const [w, line] = await waited(1, { state: 'sold', price: 15000 });
  assert.match(line, /1 already sold/);
  assert.equal(w.sent.length, 0);
});

test('a changed price is used: still cheap is announced at it, dearer is not', async () => {
  const [cheap] = await waited(1, { state: 'listed', price: 14000 });
  assert.deepEqual(cheap.sent.map((a) => a.priceUsd), [140]);
  const [dear] = await waited(2, { state: 'listed', price: 19900 });
  assert.equal(dear.sent.length, 0);
});

test('paused buy orders do not hold up an alert; they are added after the pause', async () => {
  let t = T0;
  let paused = true;
  const sent = [];
  const edits = [];
  const watch = createWatch({
    csfetch: async () => json({ data: [row(1, 150)] }),
    ordersFetch: async () => { if (paused) throw new CsfloatPausedError(t + 60_000, t); return json([{ price: 14800 }]); },
    skinroi: { watchCheckIn: async (b) => ({ settings: {}, refs: Object.fromEntries((b.items || []).map((i) => [i.name, { buff163: { askUsd: 200, priceUsd: 200 } }])) }) },
    notify: { enabled: true, send: async (a) => { sent.push(a); return 'm'; }, update: async (id, a) => { edits.push(a); } },
    store: memoryStore(), now: () => t,
  });
  await watch.runRound();
  assert.equal(sent[0].orderUsd, null);
  paused = false;
  t += 61_000;
  await watch.runRound();
  assert.equal(edits.at(-1).orderUsd, 148);
});

test('listings dearer than everything known cost no lookups', async () => {
  const w = setup({ feed: [row(1, 260)], buff: 210 });
  await w.watch.runRound();
  assert.equal(w.paths.length, 1);
});

test('old listings and ones outside the filters are ignored; a seen one is not checked again', async () => {
  const w = setup({
    feed: [row(1, 150, { created_at: new Date(T0 - 3600_000).toISOString() }), row(2, 50), row(3, 150)],
    buff: 200, orders: [],
  });
  await w.watch.runRound();
  await w.watch.runRound();
  assert.deepEqual(w.sent.map((a) => a.id), ['3']);
});

test('a listing that is gone when its buy orders are read is dropped', async () => {
  const w = setup({ feed: [row(1, 190)], buff: 190, ordersStatus: 404 });
  await w.watch.runRound();
  assert.match(await w.watch.runRound(), /0 waiting/);
  assert.equal(w.sent.length, 0);
});

test('refused buy orders turn that rule off for an hour, the others go on', async () => {
  const w = setup({ feed: [row(1, 190)], buff: 190, ordersStatus: 403 });
  await w.watch.runRound();
  w.feed = [row(5, 150)];
  await w.watch.runRound();
  assert.equal(w.paths.filter((p) => p.includes('buy-orders')).length, 1);
  assert.deepEqual(w.sent.map((a) => a.id), ['5']);
  assert.match(w.checkIns.at(-1).status.error, /VPN/, 'and the page says so');
});

test('a round takes at most 4 buy order lookups, and only the feed uses /listings', async () => {
  const w = setup({ feed: [1, 2, 3, 4, 5, 6].map((i) => row(i, 150 + i)) });
  const count = (part) => w.paths.filter((p) => p.includes(part)).length;
  await w.watch.runRound();
  assert.deepEqual([count('/buy-orders'), count('/listings?')], [4, 1]);
  w.advance(20_000);
  await w.watch.runRound();
  assert.deepEqual([count('/buy-orders'), count('/listings?')], [6, 2]);
});

test('min liquidity: items under it get no alert and no lookup, liquid ones do', async () => {
  // 300 listings (25) + 90 % gap (33) + 1500 Steam sales (20) = 78.
  const low = setup({ feed: [row(1, 150)], buff: 200, settings: { minLiquidity: 80 } });
  assert.match(await low.watch.runRound(), /0 buy orders, 0 waiting/);
  assert.equal(low.sent.length, 0);
  assert.equal(low.paths.length, 1);
  const ok = setup({ feed: [row(1, 150)], buff: 200, settings: { minLiquidity: 75 } });
  await ok.watch.runRound();
  assert.deepEqual(ok.sent.map((a) => a.liquidity), [78]);
});

test('min liquidity: an item without prices waits, is asked for again, then let go', async () => {
  const w = setup({ feed: [row(1, 150)], buff: null, settings: { minLiquidity: 50 } });
  assert.match(await w.watch.runRound(), /0 buy orders, 1 waiting/);
  w.advance(130_000);
  await w.watch.runRound();
  assert.equal(w.checkIns.filter((c) => c.items.length).length, 2);
  w.advance(10 * 60_000);
  assert.match(await w.watch.runRound(), /0 waiting/);
  assert.equal(w.sent.length, 0);
});

test('SkinROI is only called when there is something to ask or tell', async () => {
  const w = setup({ feed: [], buff: 200 });
  for (let i = 0; i < 10; i += 1) { await w.watch.runRound(); w.advance(30_000); }
  assert.equal(w.checkIns.length, 1, 'one status, the next after 5 minutes');
  await w.watch.runRound();
  assert.equal(w.checkIns.length, 2);
});

test('the gate spreads the calls that are left until the reset', async () => {
  const h = new Headers({ 'x-ratelimit-remaining': '10', 'x-ratelimit-reset': String((T0 + 600_000) / 1000) });
  assert.equal(spreadGapMs(h, T0), 60_000);
  assert.equal(spreadGapMs(new Headers(), T0), 0);
  let t = T0;
  const times = [];
  const gate = createGate({
    store: memoryStore(), now: () => t, sleep: async (ms) => { t += ms; }, gapMs: 15_000, spread: true,
    doFetch: async () => { times.push(t); return new Response('[]', { headers: h }); },
  });
  await gate.fetch('a');
  await gate.fetch('b');
  assert.equal(times[1] - times[0], 60_000);
});

test('the gate tells about a 429 and about a used-up quota, with the calls before it', async () => {
  let t = T0;
  const told = [];
  const answers = [
    new Response('[]'),
    new Response('', { status: 429, headers: { 'retry-after': '600', 'x-ratelimit-limit': '200' } }),
    new Response('[]', { headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '300' } }),
  ];
  const gate = createGate({
    store: memoryStore(), now: () => t, sleep: async (ms) => { t += ms; }, gapMs: 15_000,
    doFetch: async () => answers.shift(), onLimit: (e) => told.push(e),
  });
  await gate.fetch('/a');
  await assert.rejects(gate.fetch('/b'), CsfloatPausedError);
  await assert.rejects(gate.fetch('/c'), CsfloatPausedError);
  assert.deepEqual(told, [{ at: T0 + 15_000, until: T0 + 620_000, kind: '429', path: '/b', calls10m: 2, limit: 200, left: null }]);
  t += 700_000;
  await gate.fetch('/d');
  assert.equal(told[1].kind, 'quota');
  assert.equal(told[1].calls10m, 1);
});

test('a rate limit reaches SkinROI at once, once, and is kept while SkinROI is away', async () => {
  const bodies = [];
  let up = false;
  const store = memoryStore();
  const make = () => createWatch({
    csfetch: async () => json({ data: [] }), notify: { enabled: false }, store, now: () => T0,
    skinroi: { watchCheckIn: async (b) => { if (!up) throw new Error('down'); bodies.push(b); return { settings: {} }; } },
  });
  const first = make();
  first.noteLimit({ at: 1, until: 2, kind: '429', path: '/api/v1/listings/5/buy-orders?limit=10', calls10m: 30, limit: null });
  await assert.rejects(first.report({ error: 'paused', pausedUntil: 2 }), /down/);
  up = true;
  const second = make(); // restarted
  await second.report({ error: 'paused', pausedUntil: 2 });
  await second.report({ error: 'paused', pausedUntil: 2 });
  assert.equal(bodies.length, 1);
  assert.deepEqual(bodies[0].limits, [{ at: 1, until: 2, kind: '429', calls10m: 30, limit: null, call: 'orders' }]);
});

test('the autostart file opens the loop from the worker folder', () => {
  assert.equal(startupScript('C:\\Mina projekt\\100%\\worker\\'),
    '@echo off\r\nchcp 65001 >nul\r\nstart "CSFloat watch" /min /d "C:\\Mina projekt\\100%%\\worker" cmd /c watch-loop.cmd\r\n');
});

test('Discord DM: opens the channel once, waits when told to, then edits the same message', async () => {
  const calls = [];
  const waits = [];
  const answers = [json({ id: 'c1' }), json({ retry_after: 2 }, 429), json({ id: 'm1' }), json({ id: 'm1' })];
  const d = createDiscord({
    token: 't', userId: '42',
    fetchImpl: async (url, o) => { calls.push([o.method, url.replace('https://discord.com/api/v10', ''), JSON.parse(o.body)]); return answers.shift(); },
    sleep: async (ms) => { waits.push(ms); },
  });
  const alert = { id: '7', name: AK, priceUsd: 100, float: 0.2, liquidity: 80, buffUsd: 110, youpinUsd: null, orderUsd: null, reasons: [{ type: 'buff', pct: 9.1 }] };
  const id = await d.send(alert);
  await d.update(id, { ...alert, youpinUsd: 120 });
  assert.deepEqual(calls.map((c) => `${c[0]} ${c[1]}`), [
    'POST /users/@me/channels', 'POST /channels/c1/messages', 'POST /channels/c1/messages', 'PATCH /channels/c1/messages/m1',
  ]);
  assert.equal(calls[0][2].recipient_id, '42');
  assert.deepEqual(waits, [2000]);
  assert.match(calls[3][2].content, /\+\$18\.80 on YouPin/);
});

test('the message has the buy link, liquidity and profit after fees', () => {
  const m = alertMessage({ id: '7', name: AK, priceUsd: 100, float: 0.2, liquidity: 80, buffUsd: 110, youpinUsd: 90, orderUsd: 98, reasons: [{ type: 'buff', pct: 9.1 }] });
  assert.equal(m.components[0].components[0].url, 'https://csfloat.com/item/7');
  const text = JSON.stringify(m);
  assert.match(text, /80\/100/);
  // Buff163 takes 1.5 %, YouPin 1 %.
  assert.match(text, /Buff163: \*\*\+\$8\.35\*\* \(8\.3% ROI\)/);
  assert.match(text, /YouPin: \*\*-\$10\.90\*\*/);
});

test('the messages use the owner\'s own YouPin fee', () => {
  setFeeOverrides({ youpin: config.youpinFee });
  const text = JSON.stringify(alertMessage({ id: '7', name: AK, priceUsd: 100, float: 0.2, youpinUsd: 200, reasons: [] }));
  setFeeOverrides({});
  assert.match(text, /YouPin: \*\*\+\$99\.00\*\*/);
});

test('a wrong token says so', async () => {
  const d = createDiscord({ token: 't', userId: '42', fetchImpl: async () => json({}, 401) });
  await assert.rejects(d.send({ id: '1', name: AK, priceUsd: 1, reasons: [] }), /DISCORD_BOT_TOKEN/);
  assert.equal(createDiscord({ token: '', userId: '' }).enabled, false);
});

const graphUp = (pct) => [...Array(28)].map((_, i) => (
  { day: new Date(T0 - i * 86400000).toISOString(), count: 5, avg_price: i < 8 ? 10000 + pct * 100 : 10000 }));

test('YouPin rule, alone and together with Buff163', () => {
  const types = (price, prices, s) => watchReasons(price, prices, { ...DEFAULT_WATCH_SETTINGS, orderOn: false, buffPct: 7, youpinOn: true, ...s }).map((r) => r.type);
  assert.deepEqual(types(93, { youpinUsd: 100 }, { buffOn: false }), ['youpin']);
  assert.deepEqual(types(93.5, { youpinUsd: 100 }, { buffOn: false }), []);
  assert.deepEqual(types(93, { youpinUsd: 100, buffUsd: 95 }), ['youpin']);
  assert.deepEqual(types(93, { youpinUsd: 100, buffUsd: 95 }, { bothOn: true }), []);
  assert.deepEqual(types(93, { youpinUsd: 100 }, { bothOn: true }), []);
  assert.deepEqual(types(93, { youpinUsd: 100, buffUsd: 100 }, { bothOn: true }), ['buff', 'youpin']);
  assert.deepEqual(types(93, { youpinUsd: 100 }, { bothOn: true, buffOn: false }), ['youpin'], 'both needs both rules on');
});

test('only the YouPin rule on: prices are fetched and it alerts', async () => {
  const w = setup({ feed: [row(1, 180)], youpin: 200, settings: { buffOn: false, orderOn: false, youpinOn: true } });
  await w.watch.runRound();
  assert.deepEqual(w.sent[0].reasons.map((r) => r.type), ['youpin']);
});

test('an item that shot up gets no alert, and its next copy costs no calls', async () => {
  const w = setup({ feed: [row(1, 180)], buff: 200, graph: graphUp(134) });
  assert.match(await w.watch.runRound(), /1 risen too much/);
  w.feed = [row(2, 178)];
  const calls = w.paths.length;
  await w.watch.runRound();
  assert.equal(w.sent.length, 0);
  assert.deepEqual(w.paths.slice(calls).filter((p) => !p.includes('/listings?')), []);
});

test('a rise within the limit, too few sales, or the filter off: alerted', async () => {
  for (const o of [{ graph: graphUp(30) }, { graph: [] }, { graph: graphUp(134), settings: { trendOn: false } }]) {
    const w = setup({ feed: [row(1, 180)], buff: 200, ...o });
    await w.watch.runRound();
    assert.equal(w.sent.length, 1);
  }
});

test('with the rise filter off, the score and the price trend are edited in after the message went out', async () => {
  const day = (n, avg) => ({ day: new Date(T0 - n * 86400000).toISOString(), count: 5, avg_price: avg });
  const graph = [...Array(28)].map((_, i) => day(i, i < 8 ? 10500 : 10000));
  const w = setup({ feed: [row(1, 180)], buff: 200, graph, settings: { trendOn: false } });
  await w.watch.runRound();
  assert.equal(w.sent[0].trendPct, null);
  assert.ok(w.sent[0].score > 0);
  const last = w.edits.at(-1)[1];
  assert.equal(last.trendPct, 5);
  assert.ok(last.score > w.sent[0].score);
  // The next copy has it at once, without another call.
  const calls = () => w.paths.filter((p) => p.includes('/history/')).length;
  assert.equal(calls(), 1);
  w.advance(30_000);
  w.feed = [row(2, 178)];
  await w.watch.runRound();
  assert.equal(w.sent[1].trendPct, 5);
  assert.equal(calls(), 1);
});

test('results reach SkinROI, with the alerts it already had', async () => {
  const w = setup({ feed: [row(1, 180)], buff: 200 });
  await w.watch.runRound();
  assert.equal(w.checkIns[0].history, true);
  w.advance(6 * 60_000);
  await w.watch.runRound();
  const sent = w.checkIns.flatMap((b) => b.results || []);
  assert.equal(sent.at(-1).id, '1');
  assert.equal(sent.at(-1).state, 'listed');
  assert.ok(w.checkIns.slice(1).every((b) => !b.history));
});

test('follow-up: a sold alert gets its time and price, and is found among the purchases', async () => {
  let t = T0;
  const store = memoryStore();
  const calls = [];
  const states = { 1: { state: 'listed', price: 9000 }, 2: { state: 'listed', price: 9000 } };
  const make = () => createFollowUp({
    checkFetch: async (p) => { calls.push(p); return json(states[p.split('/').pop()]); },
    tradesFetch: async (p) => { calls.push(p); return json({ trades: p.includes('state=queued') ? [{ contract_id: '2', created_at: new Date(T0 + 60_000).toISOString(), contract: { price: 8800 } }] : [] }); },
    store, now: () => t,
  });
  let f = make();
  f.add({ id: '1', name: AK, priceUsd: 90, foundAt: T0, image: 'x' });
  f.add({ id: '2', name: AK, priceUsd: 90, foundAt: T0 });
  await f.run();
  assert.equal(calls.length, 0, 'not before a minute has passed');
  f.sent(f.pending());
  t += 61_000;
  await f.run();
  assert.equal(calls.length, 2);
  assert.equal(f.pending().length, 0, 'nothing new to tell');
  f.save();

  // The computer was off when it sold.
  states[2] = { state: 'sold', sold_at: new Date(T0 + 90_000).toISOString(), price: 8800 };
  t += 5 * 3600_000;
  f = make();
  await f.run();
  const [r] = f.pending();
  assert.equal(r.id, '2');
  assert.equal(r.soldAt, T0 + 90_000);
  assert.equal(r.soldUsd, 88);
  assert.equal(r.boughtUsd, 88);
  // An edit of the alert keeps the outcome.
  f.add({ id: '2', name: AK, priceUsd: 90, foundAt: T0, trendPct: 3 });
  assert.equal(f.pending()[0].state, 'sold');
  assert.equal(calls.filter((p) => p.includes('/me/trades')).length, 3);
});

test('follow-up: later checks are further apart and stop after a week', () => {
  const at = (h) => nextCheckAt({ foundAt: 0, checkedAt: h * 3600_000 }) / 3600_000;
  assert.equal(at(0), 1 / 60);
  assert.equal(at(4), 6);
  assert.equal(at(30), 48);
  assert.equal(at(24 * 7), Infinity);
});

// CSFloat with a count shared by everything on the connection. The headers only
// tell what this account has left.
test('the feed finds a pace that fits beside the others, and is hardly refused', async () => {
  const HOUR = 3600_000;
  let t = T0;
  let start = T0;
  let shared = 0;
  let own = 0;
  let othersAt = T0;
  const refusals = [];
  const doFetch = async () => {
    while (t >= start + HOUR) { start += HOUR; shared = 0; own = 0; othersAt = Math.max(othersAt, start); }
    for (; othersAt < t; othersAt += HOUR / 45) shared += 1; // the extension
    const headers = { 'x-ratelimit-limit': '200', 'x-ratelimit-reset': String((start + HOUR) / 1000) };
    if (shared >= 200) { refusals.push((t - T0) / HOUR); return new Response('', { status: 429, headers: { ...headers, 'x-ratelimit-remaining': '0' } }); }
    shared += 1;
    own += 1;
    return new Response('[]', { headers: { ...headers, 'x-ratelimit-remaining': String(200 - own) } });
  };
  const told = [];
  const gate = createGate({
    store: memoryStore(), doFetch, now: () => t, sleep: async (ms) => { t += ms; }, gapMs: 15_000, spread: true, pace: true,
    onLimit: (e) => told.push(e),
  });
  let calls = 0;
  while (t < T0 + 12 * HOUR) {
    const began = t;
    try { await gate.fetch('/api/v1/listings?x'); calls += 1; } catch (err) { t = err.until; }
    t = Math.max(t, began + 20_000);
  }
  assert.ok(refusals[0] < 1, 'refused in the first hour, before it knows');
  assert.ok(refusals.length <= 6, `refused ${refusals.length} times in 12 h`);
  assert.ok(calls / 12 > 140 && calls / 12 < 158, `${calls / 12} an hour`);
  assert.ok(told[0].left > 0, 'the account had calls left');
});

test('the pace after a refusal', () => {
  // 160 of ours in 54 min left 40 for others: they need 44 an hour.
  assert.equal(paceAfterRefusal({ calls: 160, elapsedMs: 54 * 60_000, limit: 200 }), 150);
  assert.equal(paceAfterRefusal({ calls: 10, elapsedMs: 30 * 60_000, limit: 200 }), 60);
});

test('turned off on the page: no CSFloat calls and no messages until it is on again', async () => {
  const settings = {};
  const w = setup({ feed: [row(1, 150)], buff: 200, settings });
  assert.equal(await w.watch.isOn(), true);
  assert.deepEqual(w.checkIns, [{}], 'asking is a check-in without news');
  settings.on = false;
  assert.equal(await w.watch.isOn(), true, 'asked at most once a minute');
  assert.equal(await w.watch.runRound(), 'turned off', 'a round under way stops when it hears of it');
  assert.equal(w.sent.length, 0);
  const calls = w.paths.length;
  await w.watch.rest();
  assert.equal(w.checkIns.at(-1).status.off, true);
  const told = w.checkIns.length;
  await w.watch.rest();
  assert.equal(w.checkIns.length, told, 'the page is told once, then every 5 minutes');
  w.advance(61_000);
  assert.equal(await w.watch.isOn(), false);
  assert.equal(w.paths.length, calls);
  settings.on = true;
  w.advance(61_000);
  assert.equal(await w.watch.isOn(), true);
  w.feed = [row(2, 150, { created_at: new Date(T0 + 120_000).toISOString() })];
  await w.watch.runRound();
  assert.deepEqual(w.sent.map((a) => a.id), ['2']);
  assert.equal(w.checkIns.filter((c) => c.status).at(-1).status.off, undefined, 'the page hears that it runs again');
});
