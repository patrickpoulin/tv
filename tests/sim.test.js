import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrack, RAMP } from '../js/sim/track.js';
import { createKart, stepKart, autopilot, TUNING, NO_INPUT } from '../js/sim/kart.js';
import { createRace, advanceRace, standings, formatTime } from '../js/sim/race.js';

const track = createTrack();
const DT = 1 / 120;
const input = (o) => ({ ...NO_INPUT, ...o });
const run = (kart, inp, seconds, t = track) => { for (let i = 0; i < seconds / DT; i++) stepKart(kart, inp, t, DT); };

// A huge circle: near enough to an open field for handling tests.
const field = createTrack({
  corners: Array.from({ length: 24 }, (_, i) => [2000 * Math.cos(i * Math.PI / 12), 2000 * Math.sin(i * Math.PI / 12)]),
  roadHalf: 500,
});

test('no corner is tighter than the barrier, and no two stretches touch', () => {
  let tightest = Infinity, closest = Infinity;
  for (let i = 0; i < track.count; i++) {
    const a = track.points[i], b = track.points[track.wrap(i + 4)];
    const turn = Math.acos(Math.min(1, a.tx * b.tx + a.tz * b.tz));
    tightest = Math.min(tightest, (4 * track.step) / Math.max(turn, 1e-6));
    for (let j = i + 40; j < track.count; j++) {
      if (i + track.count - j < 40) continue;
      closest = Math.min(closest, Math.hypot(a.x - track.points[j].x, a.z - track.points[j].z));
    }
  }
  console.log({ length: track.length, tightest, closest });
  assert.ok(tightest > track.wallHalf + 2, `tightest radius ${tightest}`);
  assert.ok(closest > track.wallHalf * 2 + 2, `closest stretches ${closest}`);
});

test('gas reaches top speed, letting go coasts, brake stops then reverses', () => {
  const k = createKart(0, field.place(0));
  run(k, input({ gas: true }), 8, field);
  assert.ok(Math.abs(k.speed - TUNING.topSpeed) < 0.01);
  run(k, NO_INPUT, 1, field);
  assert.ok(k.speed < TUNING.topSpeed - 5 && k.speed > 20);
  run(k, input({ brake: true }), 0.6, field);
  assert.ok(k.speed <= 0);
  run(k, input({ brake: true }), 2, field);
  assert.equal(k.speed, -TUNING.reverseSpeed);
});

test('steering right moves the kart to its right', () => {
  const k = createKart(0, field.place(0));
  run(k, input({ gas: true }), 2, field);
  run(k, input({ gas: true, steer: 1 }), 0.6, field);
  assert.ok(field.locate(k.x, k.z, k.index).side > 1);
});

test('drift turns tighter than steering, and only pays out once charged', () => {
  const turned = (drift) => {
    const k = createKart(0, field.place(0));
    run(k, input({ gas: true }), 4, field);
    const yaw = k.yaw;
    run(k, input({ gas: true, steer: 1, drift }), 1.2, field);
    return { k, turn: yaw - k.yaw };
  };
  const plain = turned(false), slide = turned(true);
  assert.ok(slide.turn > plain.turn * 1.2);
  assert.equal(slide.k.driftLevel, 1);
  run(slide.k, input({ gas: true }), 0.3, field);
  assert.ok(slide.k.speed > TUNING.topSpeed);

  const k = createKart(0, field.place(0));
  run(k, input({ gas: true }), 4, field);
  run(k, input({ gas: true, steer: 1, drift: true }), 0.4, field);
  run(k, input({ gas: true }), DT, field);
  assert.equal(k.boost, 0);
});

test('the barrier holds and never traps a kart', () => {
  const k = createKart(0, track.place(0));
  for (let i = 0; i < 40 / DT; i++) {
    stepKart(k, input({ gas: true, steer: Math.sin(i / 200) }), track, DT);
    assert.ok(Math.abs(track.locate(k.x, k.z, k.index).side) <= track.wallHalf);
  }
  const before = k.distance;
  for (let i = 0; i < 20 / DT; i++) stepKart(k, autopilot(k, track), track, DT);
  assert.ok(k.distance > before + 200, `only moved ${k.distance - before}`);
});

test('a race runs from the lights to the flag in the right order', () => {
  const race = createRace(track, [0, 1, 2]);
  const paces = { 0: 0.7, 1: 1, 2: 0.85 };
  const inputs = {};
  advanceRace(race, { 0: input({ gas: true }) }, 0.1);
  assert.equal(race.karts[0].speed, 0, 'nobody moves during the countdown');
  for (let t = 0; t < 300 && race.phase !== 'finished'; t += 1 / 60) {
    for (const k of race.karts) inputs[k.slot] = autopilot(k, track, { pace: paces[k.slot], lane: k.slot * 4 - 4 });
    advanceRace(race, inputs, 1 / 60);
  }
  assert.equal(race.phase, 'finished');
  assert.deepEqual(standings(race).map((k) => k.slot), [1, 2, 0]);
  const best = race.karts[1].finishTime;
  console.log('winner', formatTime(best));
  assert.ok(best > 60 && best < 180);
});

test('reversing over the line does not add a lap', () => {
  const race = createRace(track, [0], { laps: 3 });
  race.phase = 'racing';
  for (let i = 0; i < 6; i++) {
    advanceRaceFor(race, { 0: input({ gas: true }) }, 1.6);
    advanceRaceFor(race, { 0: input({ brake: true }) }, 4.5);
  }
  assert.equal(race.karts[0].lap, 1);
});

function advanceRaceFor(race, inputs, seconds) {
  for (let t = 0; t < seconds; t += 1 / 60) advanceRace(race, inputs, 1 / 60);
}

const { gap, length: rampLength } = RAMP;

function approach(jump, { side, speed }) {
  const spot = track.place(jump.at - 20, side);
  const k = createKart(0, spot);
  Object.assign(k, { speed, distance: jump.at - 20 });
  return k;
}

test('there are a couple of jumps, on the straights, clear of the start', () => {
  assert.equal(track.jumps.length, 2);
  for (const j of track.jumps) assert.ok(j.at > 50 && j.at + rampLength + gap + 30 < track.length);
});

test('taking the ramp at racing speed clears the water, at any normal pace', () => {
  for (const jump of track.jumps) {
    for (const speed of [20, 26, 32, 41]) {
      const k = approach(jump, { side: jump.side * 4, speed });
      let flew = false;
      for (let i = 0; i < 2.5 / DT; i++) {
        stepKart(k, { ...autopilot(k, track), brake: false, gas: true }, track, DT);
        flew ||= k.y > 1.5;
        assert.equal(k.sunk, 0, `sank at speed ${speed}`);
      }
      assert.ok(flew && !k.airborne && k.y === 0);
      assert.ok(k.distance > jump.at + rampLength + gap);
    }
  }
});

test('missing the ramp means a dunking, then a restart lined up with the ramp', () => {
  for (const jump of track.jumps) {
    for (const speed of [8, 20, 32, 41]) {
      const k = approach(jump, { side: -jump.side * 4, speed });
      for (let i = 0; i < 10 / DT && !k.sunk; i++) stepKart(k, input({ gas: true }), track, DT);
      assert.ok(k.sunk > 2, `stayed dry at speed ${speed}`);
      run(k, input({ gas: true, steer: 1 }), TUNING.splashTime - 0.1);
      assert.ok(k.sunk > 0 && k.speed === 0, 'no driving in the water');
      run(k, NO_INPUT, 0.2);
      assert.equal(k.sunk, 0);
      assert.equal(k.restarts, 1);
      const here = track.locate(k.x, k.z, k.index);
      assert.ok(here.side * jump.side > 2);
      assert.ok(Math.abs(k.distance - (jump.at - TUNING.runUp)) < 2, `distance ${k.distance}`);
      // From a standing start, the run-up is long enough to make it.
      for (let i = 0; i < 6 / DT; i++) {
        const a = autopilot(k, track);
        stepKart(k, a, track, DT);
      }
      assert.equal(k.restarts, 1);
      assert.equal(k.sunk, 0);
      assert.ok(k.distance > jump.at + rampLength + gap);
    }
  }
});

test('the side of a ramp cannot be driven up', () => {
  const jump = track.jumps[0];
  const spot = track.place(jump.at + 6, -jump.side * 2);
  const k = createKart(0, spot);
  k.yaw = spot.yaw - (jump.side * Math.PI) / 2;
  k.speed = 12;
  for (let i = 0; i < 0.4 / DT; i++) {
    stepKart(k, NO_INPUT, track, DT);
    assert.equal(k.y, 0);
  }
});
