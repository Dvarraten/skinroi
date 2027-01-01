import { test } from 'node:test';
import assert from 'node:assert/strict';
import { undercutMessage } from '../src/discord.js';
import { memoryStore } from '../src/state.js';
import { createUndercut } from '../src/undercut.js';

const ME = '76561198000000001';
const AK = 'AK-47 | Slate (Minimal Wear)';
const KNIFE = '★ Karambit | Doppler (Factory New)';
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const row = (id, name, usd, { seller = '1', phase, ...extra } = {}) => ({
  id: String(id), type: 'buy_now', state: 'listed', price: Math.round(usd * 100), seller: { steam_id: seller },
  item: { market_hash_name: name, float_value: 0.1, phase }, ...extra,
});

function setup({ stall = [row(1, AK, 11, { seller: ME })], similar = {}, picks = [AK], store = memoryStore() } = {}) {
  let t = 1_800_000_000_000;
  const w = { stall, similar, paths: [], sent: [], reports: [], failSend: false, stallStatus: 200 };
  w.undercut = createUndercut({
    stallFetch: async (p) => { w.paths.push(p); return json({ data: w.stall, total_count: w.stall.length }, w.stallStatus); },
    similarFetch: async (p) => { w.paths.push(p); return json(w.similar[p.split('/')[4]] || []); },
    skinroi: { watchCheckIn: async (b) => { w.reports.push(b.stall); return {}; } },
    notify: { enabled: true, undercut: async (u) => { if (w.failSend) throw new Error('down'); w.sent.push(u); } },
    store,
    now: () => t,
  });
  w.undercut.use({ steamId: ME, undercut: picks });
  w.next = async (ms = 121_000) => { t += ms; await w.undercut.run(); };
  return w;
}

test('a cheaper listing gives one message, a still lower one waits an hour', async () => {
  const w = setup({ similar: { 1: [row(5, AK, 12)] } });
  await w.next();
  assert.equal(w.sent.length, 0);
  w.similar[1] = [row(6, AK, 10.5), row(5, AK, 12)];
  await w.next();
  await w.next();
  assert.deepEqual(w.sent.map((u) => [u.lowUsd, u.priceUsd, u.cheaper, u.lowId]), [[10.5, 11, 1, '6']]);
  w.similar[1].unshift(row(7, AK, 10));
  await w.next();
  assert.equal(w.sent.length, 1);
  await w.next(3600_000);
  assert.deepEqual(w.sent.map((u) => u.lowUsd), [10.5, 10]);
  // Cheapest again, then undercut again: news at once.
  w.similar[1] = [row(5, AK, 12)];
  await w.next();
  w.similar[1] = [row(8, AK, 10.9)];
  await w.next();
  assert.equal(w.sent.length, 3);
  assert.match(undercutMessage(w.sent[0]).content, /Undercut.*\$10\.50.*\$11\.00/);
});

test('no message when already undercut when picked, or after changing the own price', async () => {
  const w = setup({ similar: { 1: [row(5, AK, 9)] } });
  await w.next();
  await w.next();
  w.stall = [row(1, AK, 10, { seller: ME })];
  await w.next();
  assert.equal(w.sent.length, 0);
  assert.equal(w.reports.at(-1).items[0].lowUsd, 9, 'the page shows it');
  w.similar[1].unshift(row(6, AK, 8.5));
  await w.next();
  assert.equal(w.sent.length, 1);
});

test('own copies, other phases and auctions do not count', async () => {
  const w = setup({ stall: [row(1, KNIFE, 1000, { seller: ME, phase: 'Phase 2' })], picks: [`${KNIFE}|Phase 2`] });
  await w.next();
  w.similar[1] = [row(2, KNIFE, 900, { seller: ME, phase: 'Phase 2' }), row(3, KNIFE, 800, { phase: 'Phase 3' }), row(4, KNIFE, 1, { phase: 'Phase 2', type: 'auction' })];
  await w.next();
  assert.equal(w.sent.length, 0);
  w.similar[1].push(row(9, KNIFE, 950, { phase: 'Phase 2' }));
  await w.next();
  assert.equal(w.sent.length, 1);
});

test('only picked skins are looked up, from the cheapest own copy', async () => {
  const w = setup({ stall: [row(1, AK, 11, { seller: ME }), row(2, AK, 10, { seller: ME }), row(3, KNIFE, 900, { seller: ME, phase: 'Ruby' })] });
  await w.next();
  assert.deepEqual(w.paths.filter((p) => p.endsWith('/similar')), ['/api/v1/listings/2/similar']);
  assert.deepEqual(w.reports[0].items.map((i) => [i.name, i.count, i.priceUsd]), [[KNIFE, 1, 900], [AK, 2, 10]]);
  await w.next();
  assert.equal(w.reports.length, 1, 'nothing changed: nothing is sent to SkinROI');
});

test('a message that failed is sent later, and a restart remembers what was told', async () => {
  const store = memoryStore();
  const w = setup({ store });
  await w.next();
  w.similar[1] = [row(6, AK, 10)];
  w.failSend = true;
  await w.next();
  w.failSend = false;
  await w.next();
  assert.equal(w.sent.length, 1);
  const again = setup({ store, similar: w.similar });
  await again.next();
  assert.equal(again.sent.length, 0);
});

test('a stall that cannot be read is told on the page and keeps what was known', async () => {
  const w = setup();
  await w.next();
  w.stallStatus = 403;
  await w.next();
  assert.match(w.reports.at(-1).error, /stall public/);
  assert.equal(w.reports.at(-1).items.length, 1);
});
