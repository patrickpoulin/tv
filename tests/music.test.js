import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNES, CHORDS, noteFrequency, readBar } from '../js/music.js';

test('note names give the right pitch', () => {
  assert.equal(noteFrequency('A4'), 440);
  assert.ok(Math.abs(noteFrequency('C4') - 261.63) < 0.01);
});

test('held notes are lengthened', () => {
  assert.deepEqual(readBar('A4 - . A4').map((n) => [n.step, n.length]), [[0, 2], [3, 1]]);
});

test('every bar has eight steps, a known chord and playable notes', () => {
  for (const [name, tune] of Object.entries(TUNES)) {
    for (const [chord, melody] of tune.bars) {
      assert.equal(melody.split(' ').length, 8, `${name}: ${melody}`);
      assert.ok(CHORDS[chord], chord);
      for (const f of [...CHORDS[chord].map(noteFrequency), ...readBar(melody).map((n) => n.freq)]) {
        assert.ok(f > 60 && f < 1300, `${name}: ${f}`);
      }
    }
  }
});
