import test from 'node:test';
import assert from 'node:assert/strict';
import { leanFromAngle, phoneAngle } from '../js/tilt.js';
import { COLORS, cleanName, makeLook, pickColor } from '../js/players.js';
import { CHORDS, TUNES, readBar } from '../js/music.js';

const rad = (d) => (d * Math.PI) / 180;
// What Android reports with the phone's top edge to the left and its right end raised by `deg`.
const held = (deg, g = 9.81) => [g * Math.cos(rad(deg)), -g * Math.sin(rad(deg))];

test('raising the right end leans back, on Android and iPhone, either way round', () => {
  for (const deg of [-60, -20, 0, 20, 60]) {
    const [x, y] = held(deg);
    assert.ok(Math.abs(phoneAngle(x, y) - deg) < 1e-6);
    assert.ok(Math.abs(phoneAngle(-x, -y) - deg) < 1e-6);
  }
  assert.ok(leanFromAngle(20) > 0.2 && leanFromAngle(20) < 0.8);
  assert.ok(leanFromAngle(-20) < 0);
  assert.equal(Math.abs(leanFromAngle(2)), 0);
  assert.equal(leanFromAngle(80), 1);
});

test('a phone lying flat keeps the last angle', () => assert.equal(phoneAngle(0.3, -0.9, 12), 12));

test('names are tidied and colors never clash', () => {
  assert.equal(cleanName('  a\n b  '), 'a b');
  assert.equal(makeLook('', 4).name, 'Blue');
  assert.equal(pickColor(2, [2, 3]), 4);
  assert.equal(pickColor('x', []), 0);
  assert.equal(new Set(COLORS.map((c) => c.color)).size, 8);
});

test('every bar of music is eight steps over a known chord', () => {
  for (const tune of Object.values(TUNES)) {
    for (const [chord, melody] of tune.bars) {
      assert.ok(CHORDS[chord]);
      assert.equal(melody.split(' ').length, 8);
      for (const n of readBar(melody)) assert.ok(n.freq > 100 && n.freq < 1200);
    }
  }
});
