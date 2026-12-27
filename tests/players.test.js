import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, cleanName, pickColor, makeLook } from '../js/players.js';

test('names are tidied and cut to length without splitting emoji', () => {
  assert.equal(cleanName('  Pat \n rick\u0000  '), 'Pat rick');
  assert.equal(cleanName('🏎️'.repeat(20)).includes('\uFFFD'), false);
  assert.equal(cleanName('abcdefghijklmnop'), 'abcdefghij');
  assert.equal(cleanName(undefined), '');
});

test('a taken colour gives the next free one, and nonsense is safe', () => {
  assert.equal(pickColor(4, []), 4);
  assert.equal(pickColor(4, [4, 5]), 6);
  assert.equal(pickColor(7, [7]), 0);
  for (const bad of [undefined, -1, 99, 1.5, 'x']) assert.ok(COLORS[pickColor(bad, [])]);
});

test('a player with no name goes by their colour', () => {
  assert.equal(makeLook('', 4).name, 'Blue');
  assert.equal(makeLook('Pat', 4).name, 'Pat');
});
