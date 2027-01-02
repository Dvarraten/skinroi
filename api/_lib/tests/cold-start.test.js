// What a function reads before it can answer. The lists behind the public pages are 3 MB,
// so they may only be loaded by the requests that need them (import() in items/index.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

function reachable(start) {
  const seen = new Set();
  const visit = (url) => {
    if (seen.has(url.href)) return;
    seen.add(url.href);
    const code = fs.readFileSync(url, 'utf8');
    for (const [, path] of code.matchAll(/^(?:import|export)\b[^;]*?from '(\.[^']+)'/gm)) visit(new URL(path, url));
  };
  visit(new URL(start, import.meta.url));
  return [...seen];
}

for (const file of ['items', 'snipes']) {
  test(`/api/${file} starts without the public pages' lists`, () => {
    const files = reachable(`../../${file}/index.js`);
    assert.ok(files.some((f) => f.endsWith('/csm/store.js')), 'the imports are followed');
    assert.deepEqual(files.filter((f) => /\/(items-data|catalog|armory-data)\.js$/.test(f)), []);
  });
}
