import test from 'node:test';
import assert from 'node:assert/strict';
import { cardHtml, createCardRenderer } from '../src/card.js';
import { createDiscord } from '../src/discord.js';

const alert = {
  id: '7', name: 'AK-47 | Redline (Field-Tested)', priceUsd: 100, float: 0.1534, paintSeed: 661, liquidity: 80,
  buffUsd: 110, youpinUsd: 90, orderUsd: 98, reasons: [{ type: 'buff', pct: 9.1 }],
};
const PNG = Buffer.from('png');
const tick = (ms = 0) => new Promise((r) => { setTimeout(r, ms); });

function fakeDiscord(options) {
  const calls = [];
  const lines = [];
  const discord = createDiscord({
    token: 't', userId: '42', log: (l) => lines.push(l),
    fetchImpl: async (url, o) => {
      const form = o.body instanceof FormData;
      calls.push({
        method: o.method,
        body: JSON.parse(form ? o.body.get('payload_json') : o.body),
        file: form ? await o.body.get('files[0]').text() : null,
        type: o.headers['Content-Type'],
      });
      return new Response(JSON.stringify({ id: 'x1' }));
    },
    ...options,
  });
  return { discord, calls, lines };
}

test('the card shows the item like the site does', () => {
  const html = cardHtml(alert);
  assert.match(html, /<h1>AK-47 \| Redline<\/h1>/);
  assert.match(html, /wear">FT</);
  assert.match(html, /Float 0\.1534/);
  assert.match(html, />#661</);
  assert.match(html, /\+\$8\.35/);
  assert.match(cardHtml({ ...alert, name: '★ Karambit | Doppler (Factory New)', phase: 'Phase 2' }), /Phase 2<\/span>/);
  assert.match(cardHtml({ ...alert, name: '★ Karambit | Fade (Factory New)', paintSeed: 412 }), /Fade 100%/);
});

test('names are escaped and only Steam pictures are loaded', () => {
  const html = cardHtml({ ...alert, name: '<script>x</script>', image: 'https://evil.example/a.png', applied: [{ image: 'file:///etc/passwd', wear: 0 }] });
  assert.doesNotMatch(html, /<script|evil\.example|passwd/);
});

test('the message carries the card, and an edit replaces it', async () => {
  const { discord, calls } = fakeDiscord({ renderCard: async () => PNG });
  const id = await discord.send(alert);
  await discord.update(id, { ...alert, orderUsd: 99 });
  const [, sent, edited] = calls;
  assert.equal(sent.file, 'png');
  assert.equal(sent.type, undefined); // fetch sets the multipart boundary itself
  assert.equal(sent.body.embeds[0].image.url, 'attachment://card.png');
  assert.equal(sent.body.embeds[0].fields, undefined);
  assert.equal(sent.body.components[0].components[0].url, 'https://csfloat.com/item/7');
  assert.equal(edited.method, 'PATCH');
  assert.equal(edited.file, 'png');
  assert.equal(edited.body.attachments.length, 1);
});

test('a slow card never holds the message up: it is edited in', async () => {
  const { discord, calls } = fakeDiscord({ cardWaitMs: 5, renderCard: () => tick(30).then(() => PNG) });
  await discord.send(alert);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].file, null);
  assert.ok(calls[1].body.embeds[0].fields.length);
  await tick(60);
  assert.equal(calls[2].method, 'PATCH');
  assert.equal(calls[2].file, 'png');
});

test('a late card is dropped when newer facts are already on their way', async () => {
  let n = 0;
  const { discord, calls } = fakeDiscord({
    cardWaitMs: 5,
    renderCard: () => { n += 1; return n === 1 ? tick(40).then(() => Buffer.from('old')) : tick(60).then(() => Buffer.from('new')); },
  });
  const id = await discord.send(alert);
  await discord.update(id, { ...alert, orderUsd: 99 });
  assert.deepEqual(calls.slice(2).map((c) => c.file), ['new']);
});

test('without a card the alert goes out as text, and the log says so once', async () => {
  const { discord, calls, lines } = fakeDiscord({ renderCard: async () => { throw new Error('no browser'); } });
  const id = await discord.send(alert);
  await discord.update(id, alert);
  assert.equal(calls[1].file, null);
  assert.deepEqual(calls[2].body.attachments, []);
  assert.equal(lines.length, 1);
});

const fakePage = (shot) => ({
  isClosed: () => false, context: () => ({ browser: () => ({ close: async () => {} }) }), close: async () => {},
  setViewportSize: async () => {}, setContent: async () => {}, evaluate: async () => {},
  screenshot: async () => { if (!shot) throw new Error('crashed'); return shot; },
});

test('a card browser that cannot open or crashes is replaced by the watch\'s own', async () => {
  const sparePage = async () => fakePage('spare');
  const { start, render } = createCardRenderer({ launch: async () => { throw new Error('no such file'); }, sparePage });
  await assert.rejects(start(), /no such file/);
  assert.equal(await render(alert), 'spare');
  let launches = 0;
  const { render: renderFlaky } = createCardRenderer({
    launch: async () => { launches += 1; return { newPage: async () => fakePage(launches === 1 ? null : 'own') }; }, sparePage,
  });
  assert.equal(await renderFlaky(alert), 'spare');
  assert.equal(await renderFlaky(alert), 'own');
  const { render: renderAlone } = createCardRenderer({ launch: async () => { throw new Error('no such file'); } });
  await assert.rejects(renderAlone(alert), /no such file/);
});
