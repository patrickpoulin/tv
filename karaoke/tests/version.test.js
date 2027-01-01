import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// TVs hold on to old files, so every link and import has to carry the same version.
test('every file is asked for at the same version', () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const files = ['index.html', 'privacy.html', ...readdirSync(new URL('../js', import.meta.url)).map((f) => `js/${f}`)];
  const found = new Set();
  for (const f of files) {
    const text = read(f).replace(/^.*(vendor|party)\/.*$/gm, '');
    for (const [, v] of text.matchAll(/\?v=(\d+)/g)) found.add(v);
    assert.doesNotMatch(text, /(from|import\() ?'\.\/[\w.]+'/, f);
  }
  assert.equal(found.size, 1);
});
