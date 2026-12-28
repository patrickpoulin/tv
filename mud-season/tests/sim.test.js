import test from 'node:test';
import assert from 'node:assert/strict';
import { LANES, TRACKS, createTrack } from '../js/sim/track.js';
import { TUNING, createBike, slopeAt, stepBike } from '../js/sim/bike.js';
import { STEP, advanceRace, createRace, formatTime, standings } from '../js/sim/race.js';
import { landing } from '../js/sim/bot.js';

const tracks = TRACKS.map((_, i) => createTrack(i));
const flat = { height: () => 0, hazards: [], length: 1e6, end: 1e6 };
function ridden(track, input, until, set = {}) {
  const b = Object.assign(createBike(0, 1, track), { x: 1 }, set), events = [];
  for (let t = 0; t < 60 && !until(b); t += STEP) {
    b.events = [];
    stepBike(b, track, typeof input === 'function' ? input(b) : input, STEP);
    events.push(...b.events);
  }
  return Object.assign(b, { all: events });
}

test('every track is unbroken, and its hazards lie on level ground in a real lane', () => {
  for (const t of tracks) {
    t.points.forEach((p, i) => i && assert.ok(p.x > t.points[i - 1].x));
    for (const h of t.hazards) {
      assert.ok(['mud', 'melt', 'log'].includes(h.kind) && h.lane >= 0 && h.lane < LANES);
      for (let x = h.x; x <= h.x + h.length; x += 0.5) assert.ok(Math.abs(t.height(x) - t.height(h.x)) < 1e-9, `${t.name} ${h.kind} at ${h.x}`);
    }
    for (const x of t.laps.concat(t.length)) assert.ok(Math.abs(t.height(x)) < 1e-9);
  }
});

test('turbo is faster than gas but overheats, and coasting cools', () => {
  const at = (x) => (b) => b.x > x;
  assert.ok(ridden(flat, { gas: true }, at(80)).v < TUNING.gasSpeed);
  assert.ok(ridden(flat, { turbo: true }, at(80)).v > TUNING.gasSpeed);
  assert.ok(ridden(flat, { turbo: true }, (b) => b.stalled > 0).all.some((e) => e.type === 'hot'));
  assert.ok(ridden(flat, {}, (b) => b.heat < 0.1, { v: 20, heat: 0.8 }).heat < 0.1);
});

test('meltwater cools the engine and mud slows the bike', () => {
  const lane = (kind) => ({ ...flat, hazards: [{ kind, x: 5, length: 30, lane: 1 }] });
  assert.equal(ridden(lane('melt'), { gas: true }, (b) => b.x > 34, { v: 20, heat: 0.9 }).heat, 0);
  assert.ok(ridden(lane('mud'), { gas: true }, (b) => b.x > 34, { v: 20 }).v < TUNING.mudSpeed + 2);
});

test('a log needs the front wheel up', () => {
  const log = { ...flat, hazards: [{ kind: 'log', x: 20, length: 1, lane: 1 }] };
  const past = (b) => b.x > 22;
  assert.ok(ridden(log, { gas: true }, past, { v: 20 }).all.some((e) => e.type === 'log'));
  assert.ok(ridden(log, { gas: true, lean: 0.8 }, past, { v: 20 }).all.some((e) => e.type === 'over'));
});

test('leaning back too long goes over backwards', () => {
  assert.equal(ridden(flat, { gas: true, lean: 1 }, (b) => b.down > 0).why, 'loop');
  assert.equal(ridden(flat, { gas: true, lean: 0.3 }, (b) => b.x > 200).down, 0);
});

test('landing: matched to the slope is clean, nose first is a crash, right round is a flip', () => {
  const fall = (angle, turned = 0) => ridden(flat, { gas: true }, (b) => !b.air, { air: true, airTime: 0.5, y: 1.5, v: 20, angle, turned });
  assert.ok(fall(0.2).all.find((e) => e.type === 'land').clean);
  assert.ok(!fall(0.75).all.find((e) => e.type === 'land').clean);
  assert.equal(fall(-0.9).why, 'low');
  assert.equal(fall(1.6).why, 'high');
  assert.equal(fall(0.3 + Math.PI * 2, Math.PI * 2).all.find((e) => e.type === 'land').flips, 1);
});

test('a flip fits into the biggest jumps', () => {
  const t = tracks[2], lip = t.ramps[7];
  const b = ridden(t, (k) => (!k.air ? { turbo: true } : { lean: k.turned < 5 ? 1 : Math.max(-1, Math.min(1, (landing(k, t) + Math.PI * 2 - k.angle) * 2)) }), (k) => k.x > lip + 55 || k.down > 0, { x: lip - 6, v: 28 });
  assert.ok(b.flips >= 1, `turned ${b.turned}, crashed ${b.why}`);
});

test('tapping gas gets you up sooner', () => {
  const time = (taps) => {
    const race = createRace(tracks[0], [{ slot: 0 }]);
    race.phase = 'racing';
    Object.assign(race.bikes[0], { down: TUNING.crash, x: 5, v: 5 });
    let t = 0;
    for (; race.bikes[0].down > 0; t += 1 / 30) advanceRace(race, { 0: { taps } }, 1 / 30);
    return t;
  };
  assert.ok(time(1) < time(0) - 1);
});

test('nobody moves before the start, and computer riders finish every track in a sensible time', () => {
  for (const t of tracks) {
    const race = createRace(t, [{ slot: 0 }, { slot: 1, bot: 0.8 }, { slot: 2, bot: 0.45 }, { slot: 3, bot: 0.1 }]);
    advanceRace(race, { 0: { gas: true, move: 1 } }, 0.2);
    assert.equal(race.bikes[0].x, -3);
    for (let i = 0; i < 60 * 130 && !race.bikes.slice(1).every((b) => b.finishTime !== null); i++) advanceRace(race, {}, 1 / 60);
    const times = race.bikes.slice(1).map((b) => b.finishTime);
    for (const s of times) assert.ok(s > 65 && s < 115, `${t.name}: ${times}`);
    assert.equal(standings(race)[3].slot, 0);
  }
});

test('the race is called a while after the first person finishes', () => {
  const race = createRace(tracks[0], [{ slot: 0 }, { slot: 1 }]);
  race.phase = 'racing';
  Object.assign(race.bikes[0], { x: tracks[0].length - 1, v: 20 });
  for (let i = 0; i < 60 * 44; i++) advanceRace(race, {}, 1 / 60);
  assert.equal(race.phase, 'racing');
  for (let i = 0; i < 60 * 2; i++) advanceRace(race, {}, 1 / 60);
  assert.equal(race.phase, 'finished');
});

test('times', () => {
  assert.equal(formatTime(83.456), '1:23.45');
  assert.equal(formatTime(59.999), '0:59.99');
});
