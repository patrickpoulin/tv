import test from 'node:test';
import assert from 'node:assert/strict';
import { wayOf } from '../js/phone.js';
import { COLORS, cleanName, makeLook, pickColor } from '../js/players.js';
import { CHORDS, TUNES, noteFrequency, readBar } from '../js/music.js';

test('a slide picks the way it mostly goes', () => {
  assert.deepEqual([wayOf(0, -30), wayOf(30, 5), wayOf(-4, 30), wayOf(-30, 0)], [0, 1, 2, 3]);
  assert.equal(wayOf(6, 4), -1);
  assert.equal(wayOf(30, 29), -1);
});

test('slides still point the right way when the pad is turned on its side', () => {
  // Turned a quarter clockwise, the pad's up points to the right of the glass.
  assert.equal(wayOf(30, 0, 90), 0);
  assert.equal(wayOf(0, 30, 90), 1);
  assert.equal(wayOf(-30, 0, -90), 0);
  assert.equal(wayOf(0, -30, -90), 1);
});

test('names are tidied and colors never clash', () => {
  assert.equal(cleanName('  a\n b  '), 'a b');
  assert.equal(makeLook('', 4).name, 'Blue');
  assert.equal(pickColor(2, [2, 3]), 4);
});

test('every bar of music is eight steps over a known chord', () => {
  for (const tune of Object.values(TUNES)) {
    for (const [chord, melody] of tune.bars) {
      for (const note of CHORDS[chord]) assert.ok(noteFrequency(note) > 60);
      assert.equal(melody.split(' ').length, 8);
      for (const n of readBar(melody)) assert.ok(n.freq > 100 && n.freq < 1200);
    }
  }
  assert.equal(COLORS.length, 8);
});
