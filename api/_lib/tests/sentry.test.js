// The error report that goes to Sentry, against a stand-in Sentry server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

test('reportError sends the error, its route and a readable stack', async () => {
  const bodies = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => { bodies.push({ url: req.url, body }); res.end('{}'); });
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  process.env.SENTRY_DSN = `http://key@127.0.0.1:${server.address().port}/42`;
  try {
    const { reportError } = await import('../sentry.js');
    await reportError(new Error('boom', { cause: new Error('the reason') }), { route: '/api/items', method: 'GET' });

    assert.equal(bodies.length, 1);
    assert.match(bodies[0].url, /^\/api\/42\/envelope\//);
    const event = JSON.parse(bodies[0].body.split('\n')[2]);
    assert.deepEqual(event.exception.values.map((v) => v.value).sort(), ['boom', 'the reason']);
    assert.deepEqual(event.tags, { route: '/api/items', method: 'GET' });
    assert.equal(event.environment, 'development');
    const frames = event.exception.values.find((v) => v.value === 'boom').stacktrace.frames;
    assert.ok(frames.some((f) => f.filename.endsWith('sentry.test.js') && f.lineno > 0));
    assert.equal(event.user, undefined);
  } finally {
    delete process.env.SENTRY_DSN;
    server.close();
  }
});
