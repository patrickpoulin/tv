import test from 'node:test';
import assert from 'node:assert/strict';
import { findBeat } from '../js/beat.js';

// A drum machine: a kick on the beat, a tick in between, and a different note each phrase.
function drums(tempo, seconds, offset = 0.3) {
  const rate = 22050, out = new Float32Array(rate * seconds), beat = 60 / tempo;
  let seed = 3;
  const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  for (let n = 0; offset + (n + 1) * beat < seconds; n++) {
    const at = Math.round((offset + n * beat) * rate), half = at + Math.round((beat / 2) * rate), note = [220, 330, 262][Math.floor(n / 16) % 3];
    for (let i = 0; i < 3000 && at + i < out.length; i++) out[at + i] += (Math.sin((2 * Math.PI * (n % 4 ? 90 : 55) * i) / rate) + noise() * 0.3 * Math.exp(-i / 150)) * Math.exp(-i / 700) * (n % 4 ? 0.5 : 1);
    for (let i = 0; i < 400 && half + i < out.length; i++) out[half + i] += noise() * 0.15 * Math.exp(-i / 100);
    for (let i = 0; i < beat * rate && at + i < out.length; i++) out[at + i] += 0.1 * Math.sin((2 * Math.PI * note * i) / rate);
  }
  return { rate, out };
}

test('finds the beat to within a fiftieth of a second, and where phrases start', async () => {
  for (const tempo of [92, 110, 128, 135]) {
    const { rate, out } = drums(tempo, 60), found = await findBeat([out], rate), beat = 60 / tempo;
    assert.ok(Math.abs(found.tempo - tempo) <= 1, `${tempo}: ${found.tempo}`);
    for (const t of found.beats) { const off = (t - 0.3) / beat; assert.ok(Math.abs(off - Math.round(off)) * beat < 0.02, `${tempo} at ${t}`); }
    assert.ok(Math.round((found.beats[found.first] - 0.3) / beat) % 16 === 0, `${tempo} phrase`);
  }
});

test('refuses something too short or silent', async () => {
  await assert.rejects(findBeat([new Float32Array(44100 * 5)], 44100), { name: 'TooShort' });
  await assert.rejects(findBeat([new Float32Array(44100 * 40)], 44100), { name: 'NoBeat' });
});
