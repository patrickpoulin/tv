import test from 'node:test';
import assert from 'node:assert/strict';
import { POINTS, believable, pack, turnedAspect, unpack, uprightTurns } from '../js/body.js';
import { LEVELS, SHOTS, TUNING, advance, createGame, createTiming, follow, handsUp, placeOf, planShots, retake, roomOf, toGoal, touches } from '../js/rules.js';

// Someone standing in the middle of a 4:3 picture, facing the phone, so their left is on its right.
const STAND = { nose: [0, 0.14], shoulderL: [0.07, 0.28], shoulderR: [-0.07, 0.28], elbowL: [0.09, 0.4], elbowR: [-0.09, 0.4], wristL: [0.1, 0.51], wristR: [-0.1, 0.51], hipL: [0.045, 0.53], hipR: [-0.045, 0.53], kneeL: [0.05, 0.71], kneeR: [-0.05, 0.71], ankleL: [0.055, 0.88], ankleR: [-0.055, 0.88] };
const ASPECT = 4 / 3;
function picture(points = STAND, shift = 0) {
  const marks = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
  for (const name in POINTS) marks[POINTS[name]] = { x: 0.5 + (points[name][0] + shift) / ASPECT, y: points[name][1], visibility: 0.95 };
  return marks;
}
const seen = (points, shift) => unpack(pack(picture(points, shift), ASPECT, 0));
const standing = seen(), fit = follow(null, standing, 1);
const onLine = (points, shift) => toGoal(seen(points, shift), ASPECT, fit);
const seeded = (n) => () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };

test('the TV shows the player as a mirror does', () => {
  assert.ok(standing.wristL.x < standing.wristR.x); // left hand on the left
  const moved = onLine(STAND, 0.1); // to the picture's right, which is the player's left
  assert.ok(moved.nose.x < -0.1);
});

test('a phone with its rotation locked still gives an upright body', () => {
  const upright = picture();
  // The same scene as a picture lying on its side, both ways round.
  const cw = upright.map((p) => ({ ...p, x: 1 - p.y, y: p.x })), ccw = upright.map((p) => ({ ...p, x: p.y, y: 1 - p.x })), over = upright.map((p) => ({ ...p, x: 1 - p.x, y: 1 - p.y }));
  for (const [marks, aspect] of [[cw, 1 / ASPECT], [ccw, 1 / ASPECT], [over, ASPECT]]) {
    const turns = uprightTurns(marks, aspect), body = unpack(pack(marks, aspect, turns));
    assert.ok(Math.abs(turnedAspect(aspect, turns) - ASPECT) < 1e-9);
    for (const name in body) assert.ok(Math.hypot(body[name].x - standing[name].x, body[name].y - standing[name].y) < 0.005, `${name}, ${turns} turns`);
  }
  assert.equal(uprightTurns(upright, ASPECT), 0);
});

test('only a clear body counts, and a broken message is ignored', () => {
  assert.ok(believable(picture()));
  assert.ok(!believable(picture().map((p) => ({ ...p, visibility: 0.2 }))));
  for (const bad of [null, 'x', [1, 2], Array(39).fill('a')]) assert.equal(unpack(bad), null);
});

test('the player is told where to stand', () => {
  const place = (body) => placeOf(body, ASPECT, fit);
  assert.equal(place(standing), 'ok');
  assert.equal(place(null), 'none');
  assert.equal(place(seen(STAND, 0.3)), 'right'); // too far to their left
  assert.equal(place(seen(STAND, -0.3)), 'left');
  const near = Object.fromEntries(Object.entries(STAND).map(([k, [x, y]]) => [k, [x * 1.6, 0.05 + (y - 0.14) * 1.6]]));
  assert.equal(place(seen(near)), 'back');
  assert.equal(placeOf(unpack(pack(picture(), ASPECT, 0)), 0.75, fit), 'narrow');
  assert.ok(!handsUp(standing));
  assert.ok(handsUp(seen({ ...STAND, wristL: [0.1, 0.02], wristR: [-0.1, 0.02] })));
});

test('standing still stops nothing, and every shot can be reached', () => {
  const still = onLine();
  for (let seed = 1; seed < 200; seed++) for (const room of [0.84, 1, 2]) {
    const shots = planShots(room, seeded(seed));
    assert.equal(shots.length, SHOTS);
    for (const shot of shots) {
      assert.ok(!touches(still, shot), `${shot.x}, ${shot.y}`);
      assert.ok(Math.abs(shot.x) < room, 'inside what the camera sees');
      // A step of at most half a meter and a hand put there.
      const reach = JSON.parse(JSON.stringify(still)), step = Math.sign(shot.x) * Math.min(0.5, Math.abs(shot.x));
      for (const name in reach) reach[name].x += step;
      reach.wristL = { x: shot.x, y: shot.y, v: 1 };
      reach.elbowL = { x: (reach.shoulderL.x + shot.x) / 2, y: (reach.shoulderL.y + shot.y) / 2, v: 1 };
      assert.ok(Math.hypot(shot.x - reach.shoulderL.x, shot.y - reach.shoulderL.y) < 1.4);
      assert.ok(touches(reach, shot));
    }
  }
});

// Plays a game with the body `lag` ms behind. pose(game, now) says where the player really is.
function play(pose, lag = 100) {
  const game = createGame(1.2, seeded(5)), all = [], step = 1000 / 60;
  let now = 5000;
  for (; game.phase !== 'done' && now < 200000; now += step) {
    all.push({ at: now, body: pose(game, now) });
    advance(game, step / 1000, now, all.filter((p) => p.at <= now - lag && p.at > now - 1000));
  }
  return { game, seconds: (now - 5000) / 1000 };
}
const reaching = (shot) => { const b = onLine(); b.wristL = { ...shot, v: 1 }; b.elbowL = { x: shot.x * 0.8, y: shot.y, v: 1 }; return b; };

test('a whole game is four speeds of five shots, in about a minute', () => {
  const { game, seconds } = play(() => onLine());
  assert.deepEqual(game.results.map((r) => r.length), LEVELS.map(() => SHOTS));
  assert.ok(game.results.flat().every((saved) => !saved));
  assert.ok(seconds > 45 && seconds < 90, `${seconds}`);
});

test('a save goes by where the player was, however late the TV hears of it', () => {
  // There only from 60 ms before the ball arrives.
  const justInTime = (game) => (game.phase === 'judge' || (game.phase === 'flight' && LEVELS[game.level].flight - game.t < 0.06) ? reaching(game.ball) : onLine());
  for (const lag of [40, 100, 200, 280]) assert.ok(play(justInTime, lag).game.results.flat().every(Boolean), `${lag} ms`);
  // Gone well before it does.
  const tooSoon = (game) => (game.phase === 'flight' && LEVELS[game.level].flight - game.t > 0.2 ? reaching(game.ball) : onLine());
  assert.ok(play(tooSoon).game.results.flat().every((saved) => !saved));
});

test('a shot is taken again if the camera loses the player', () => {
  const game = createGame(1.2, seeded(3));
  advance(game, TUNING.countdown, 0, []);
  advance(game, TUNING.windup, 0, []);
  assert.equal(game.phase, 'flight');
  retake(game);
  assert.equal(game.phase, 'windup');
  advance(game, TUNING.windup, 0, []);
  advance(game, 5, 1000, []);
  advance(game, 0.5, 1000 + TUNING.patience + 1, []);
  assert.equal(game.phase, 'windup');
  assert.equal(game.shot, 0);
  assert.equal(game.results[0].length, 0);
});

test('lag adds the phone’s work and half the trip', () => {
  const timing = createTiming();
  // Sent at 1000 on the TV, held 5 ms on the phone, back at 1025: a 20 ms round trip, plus 40 ms of tracking.
  assert.equal(timing.arrive(1025, { e: 1000, h: 5, a: 40 }), 1025 - 10 - 40);
  timing.drawn(1035, 975);
  assert.equal(timing.lag(), 60);
  assert.equal(timing.rate(1030), 1);
  assert.equal(timing.rate(3000), 0);
});

test('room to each side comes from how far away the player is', () => {
  assert.ok(roomOf(ASPECT, fit) > 1.2);
});
