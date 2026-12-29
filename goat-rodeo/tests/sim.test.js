import test from 'node:test';
import assert from 'node:assert/strict';
import { CENTRE, COLS, CORNERS, ROWS, canGo, clear, distances, growMaze, neighbour, opposite, random } from '../js/sim/maze.js';
import { FULL, TUNING, advance, createRound, position } from '../js/sim/round.js';

const STEP = 1 / 60;
const people = (n) => Array.from({ length: n }, (_, slot) => ({ slot }));
const stay = { want: -1, press: false };
const goat = (round, i) => round.goats[i];

// A round with nothing in it but the goats, past its countdown.
function quiet(n = 2) {
  const round = createRound(people(n), 7);
  round.phase = 'play';
  round.arrived = 9;
  round.hatDue = Infinity;
  round.regrow = Infinity;
  round.cabbages.clear();
  round.maze.open.fill(0);
  return round;
}
// One straight path along row 4.
function lane(round) { for (let c = 0; c < COLS - 1; c++) clear(round.maze, 4 * COLS + c, 1); }
function place(g, c, d) { Object.assign(g, { cell: 4 * COLS + c, d, p: 0 }); }
function run(round, inputs, seconds, seen = []) {
  for (let t = 0; t < seconds; t += STEP) { advance(round, inputs, STEP); seen.push(...round.events); }
  return seen;
}

test('every maze is connected, mirrored, and has no dead ends', () => {
  for (let seed = 0; seed < 200; seed++) {
    const maze = growMaze(random(seed));
    assert.ok(Math.max(...distances(maze, [CENTRE])) < 999);
    for (let cell = 0; cell < COLS * ROWS; cell++) {
      const ways = [0, 1, 2, 3].filter((d) => canGo(maze, cell, d));
      assert.ok(ways.length >= 2);
      for (const d of ways) assert.ok(canGo(maze, neighbour(cell, d), opposite(d)));
      assert.equal(canGo(maze, cell, 1), canGo(maze, cell - (cell % COLS) + COLS - 1 - (cell % COLS), 3));
    }
  }
});

test('a goat keeps going, turns at the next gap, and turns back at once', () => {
  const round = quiet(), g = goat(round, 0);
  lane(round);
  place(g, 2, 1);
  goat(round, 1).cell = CORNERS[1];
  clear(round.maze, 4 * COLS + 5, 0);
  run(round, { 0: { want: 1 }, 1: stay }, 0.5);
  run(round, { 0: { want: 0 }, 1: stay }, 1.5);
  assert.equal(g.cell, 3 * COLS + 5);
  assert.equal(g.moving, false);
  place(g, 2, 1);
  run(round, { 0: { want: 1 }, 1: stay }, 0.4);
  const before = position(g).x;
  run(round, { 0: { want: 3 }, 1: stay }, 0.05);
  assert.ok(position(g).x < before);
});

test('three cabbages buy one charge, which breaks one hedge', () => {
  const round = quiet(), g = goat(round, 0);
  goat(round, 1).cell = CORNERS[1];
  place(g, 2, 1);
  clear(round.maze, g.cell, 1);
  advance(round, { 0: { want: 1, press: true }, 1: stay }, STEP);
  assert.equal(g.charge, 0);
  g.food = FULL;
  const seen = run(round, { 0: { want: 1, press: true }, 1: stay }, 1);
  assert.equal(seen.filter((e) => e.type === 'smash').length, 1);
  assert.ok(canGo(round.maze, 4 * COLS + 3, 1));
  assert.ok(!canGo(round.maze, 4 * COLS + 4, 1));
  assert.equal(g.cell, 4 * COLS + 4);
  assert.equal(g.food, 0);
});

test('nobody charges out of the garden', () => {
  const round = quiet(), g = goat(round, 0);
  goat(round, 1).cell = CORNERS[1];
  place(g, 0, 3);
  g.food = FULL;
  const seen = run(round, { 0: { want: 3, press: true }, 1: stay }, 0.5);
  assert.ok(seen.some((e) => e.type === 'thud'));
  assert.equal(g.cell, 4 * COLS);
});

function faceOff(set) {
  const round = quiet(), [a, b] = round.goats;
  lane(round);
  place(a, 5, 1);
  place(b, 9, 3);
  set(a, b);
  const seen = run(round, { 0: { want: 1, press: !!a.food }, 1: { want: 3, press: !!b.food } }, 0.7);
  return { round, a, b, types: seen.map((e) => e.type) };
}
test('who wins when goats meet', () => {
  let r = faceOff(() => {});
  assert.ok(r.types.includes('bounce') && r.round.phase === 'play' && position(r.a).x < position(r.b).x);
  r = faceOff((a) => { a.food = FULL; });
  assert.ok(r.types.includes('dizzy') && r.b.dizzy > 0 && r.round.phase === 'play');
  r = faceOff((a) => { a.hat = 5; });
  assert.ok(r.b.out !== null && r.round.winner === r.a && r.a.butts === 1);
  r = faceOff((a, b) => { a.hat = 5; b.food = FULL; });
  assert.ok(r.types.includes('hatknock') && r.a.hat === 0 && r.a.out === null && r.b.out === null);
  assert.ok(r.round.hat && r.round.hat.cell >= 0);
  r = faceOff((a, b) => { a.hat = b.hat = 5; });
  assert.ok(r.types.includes('bounce') && r.round.phase === 'play');
});

test('a goose sends a goat out, unless the goat is charging or has the hat', () => {
  for (const [set, goes] of [[{}, true], [{ food: FULL }, false], [{ hat: 5 }, false]]) {
    const round = quiet(3), g = goat(round, 0);
    lane(round);
    place(g, 3, 1);
    Object.assign(g, set);
    round.geese.push({ cell: 4 * COLS + 5, d: 3, p: 0, land: 0, away: 0, nosy: 1, id: 0 });
    const seen = run(round, { 0: { want: 1, press: !!set.food }, 1: stay, 2: stay }, 1.5);
    assert.equal(g.out !== null, goes);
    assert.equal(seen.some((e) => e.type === 'shoo'), !goes);
  }
});

test('a goat whose phone has gone looks after itself', () => {
  const round = createRound(people(2), 3);
  run(round, { 0: stay }, 5);
  assert.equal(goat(round, 0).cell, CORNERS[0]);
  assert.notEqual(goat(round, 1).cell, CORNERS[1]);
});

test('computer goats finish their rounds, and no corner is favored', () => {
  const wins = [0, 0, 0, 0], times = [];
  let draws = 0;
  for (let seed = 0; seed < 240; seed++) {
    const round = createRound(people(4).map((g) => ({ slot: g.slot, bot: 0.5 })), seed);
    while (round.phase !== 'over') {
      advance(round, {}, STEP);
      for (const g of round.goats) assert.ok(g.cell >= 0 && g.cell < COLS * ROWS && g.p >= 0 && g.p < 1);
    }
    times.push(round.time);
    if (round.winner) wins[round.winner.slot]++; else draws++;
  }
  times.sort((a, b) => a - b);
  if (process.env.SHOW) console.log({ wins, draws, middle: times[120], short: times[24], long: times[216] });
  assert.ok(times[120] > 15 && times[120] < 60);
  assert.ok(draws < 24);
  assert.ok(Math.min(...wins) > 35);
  assert.ok(TUNING.endAt >= times[239]);
});
