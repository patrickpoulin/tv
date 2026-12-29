import test from 'node:test';
import assert from 'node:assert/strict';
import { CHORDS, ORDER, PARTS, TUNE, readBar } from '../js/tune.js';
import { makeRoutine } from '../js/moves.js';

test('every bar of the tune has a chord and eight steps', () => {
  for (const [part, bars] of Object.entries(PARTS)) {
    assert.equal(bars.length, 4, part);
    for (const [chord, melody] of bars) { assert.ok(CHORDS[chord], chord); assert.equal(melody.split(' ').length, 8, melody); readBar(melody).forEach((n) => assert.ok(n.freq > 100 && n.freq < 1200)); }
  }
  for (const [part] of ORDER) assert.ok(PARTS[part]);
});
test('it makes a full routine', () => {
  const routine = makeRoutine(TUNE);
  assert.equal(routine.cards.length, ORDER.length * 2);
  assert.ok(routine.end <= TUNE.length);
});
