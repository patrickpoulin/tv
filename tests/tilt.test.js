import test from 'node:test';
import assert from 'node:assert/strict';
import { wheelAngle, steerFromAngle } from '../js/tilt.js';

const rad = (d) => (d * Math.PI) / 180;
// What Android reports with the phone's top edge to the left, wheel turned right by `deg`.
const held = (deg, g = 9.81) => [g * Math.cos(rad(deg)), g * Math.sin(rad(deg))];

test('the wheel reads the same on Android and iPhone, either way round', () => {
  for (const deg of [-60, -20, 0, 20, 60]) {
    const [x, y] = held(deg);
    assert.ok(Math.abs(wheelAngle(x, y) - deg) < 1e-6);
    assert.ok(Math.abs(wheelAngle(-x, -y) - deg) < 1e-6);
  }
});

test('leaning the phone back does not change the steering', () => {
  const [x, y] = held(25, 9.81 * Math.cos(rad(60)));
  assert.ok(Math.abs(wheelAngle(x, y) - 25) < 1e-6);
});

test('a phone lying flat keeps the last angle', () => {
  assert.equal(wheelAngle(0.3, -0.9, 12), 12);
});

test('turning past a quarter turn stays hard over', () => {
  let a = 0;
  for (let d = 0; d <= 115; d += 5) a = wheelAngle(...held(d), a);
  assert.ok(a > 110);
  for (let d = 115; d >= 0; d -= 5) a = wheelAngle(...held(d), a);
  assert.ok(Math.abs(a) < 1e-6);
});

test('steering has a dead zone, a side and a limit', () => {
  assert.equal(Math.abs(steerFromAngle(1.5)), 0);
  assert.ok(steerFromAngle(15) > 0.2 && steerFromAngle(15) < 0.6);
  assert.ok(steerFromAngle(-15) < 0);
  assert.equal(steerFromAngle(80), 1);
});
