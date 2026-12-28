import test from 'node:test';
import assert from 'node:assert/strict';
import { BOXES, ENCORE, addPlayer, createGame, current, encore, fill, find, finish, madeOf, playFor, removePlayer, roll, scoreFor, setHold, start, total } from '../js/rules.js';

function seeded(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}
function playing(ids = [1, 2], length = 'full') {
  const game = createGame(seeded(7));
  ids.forEach((id) => addPlayer(game, id));
  start(game, length);
  return game;
}
const none = [false, false, false, false, false];
const all = [true, true, true, true, true];

test('each box scores what its hint says', () => {
  const cases = [
    ['n1', [1, 1, 3, 1, 5], 3], ['n4', [4, 4, 4, 4, 4], 20], ['n6', [1, 2, 3, 4, 5], 0],
    ['duo', [3, 5, 3, 5, 3], 25], ['duo', [2, 2, 2, 2, 5], 0], ['duo', [2, 2, 3, 3, 5], 0], ['duo', [6, 6, 6, 6, 6], 25],
    ['quartet', [2, 5, 2, 2, 2], 30], ['quartet', [2, 5, 2, 5, 2], 0], ['quartet', [1, 1, 1, 1, 1], 30],
    ['short', [4, 3, 6, 5, 3], 20], ['short', [1, 2, 3, 5, 6], 0], ['short', [2, 3, 4, 5, 6], 20],
    ['long', [5, 4, 3, 2, 1], 40], ['long', [6, 2, 4, 3, 5], 40], ['long', [1, 2, 3, 4, 6], 0],
    ['clatter', [4, 4, 4, 4, 4], 60], ['clatter', [4, 4, 4, 4, 1], 0], ['noise', [6, 6, 5, 1, 2], 20],
  ];
  for (const [key, dice, points] of cases) assert.equal(scoreFor(key, dice), points, `${key} ${dice}`);
});

test('the best name wins', () => {
  assert.equal(madeOf([5, 5, 5, 5, 5]).key, 'clatter');
  assert.equal(madeOf([1, 2, 3, 4, 5]).key, 'long');
  assert.equal(madeOf([1, 1, 2, 4, 6]), null);
});

test('kept dice stay put, and there are three rolls', () => {
  const game = playing();
  assert.ok(roll(game, 1));
  const first = game.dice.slice();
  assert.ok(first.every((d) => d >= 1 && d <= 6));
  assert.ok(roll(game, 1, [true, false, true, false, false]));
  assert.equal(game.dice[0], first[0]);
  assert.equal(game.dice[2], first[2]);
  assert.ok(!roll(game, 1, all), 'nothing to roll');
  assert.ok(roll(game, 1, none));
  assert.ok(!roll(game, 1, none), 'no fourth roll');
  assert.ok(!setHold(game, 1, all));
});

test('dice are fair enough', () => {
  const game = playing([1]), seen = [0, 0, 0, 0, 0, 0, 0];
  game.random = Math.random;
  for (let i = 0; i < 6000; i++) { game.rolls = 0; roll(game, 1); game.dice.forEach((d) => seen[d]++); }
  seen.slice(1).forEach((n) => assert.ok(n > 4600 && n < 5400, String(seen)));
});

test('a double tap rolls once, and only on your turn', () => {
  const game = playing();
  assert.ok(roll(game, 1, none, 0));
  assert.ok(!roll(game, 1, none, 0));
  assert.ok(!roll(game, 2));
  assert.ok(!roll(game, 1, 'junk', 1));
  assert.equal(game.rolls, 1);
});

test('a box is used once, and only after a roll', () => {
  const game = playing([1]);
  assert.ok(!fill(game, 1, 'noise'));
  roll(game, 1);
  assert.ok(!fill(game, 1, 'constructor'));
  assert.ok(fill(game, 1, 'noise'));
  roll(game, 1);
  assert.ok(!fill(game, 1, 'noise'));
  assert.ok(fill(game, 1, 'n1'));
});

test('the encore comes at 60 in the number boxes', () => {
  const card = { n6: 24, n5: 20, n4: 12, n1: 3, noise: 30 };
  assert.equal(encore(card), 0);
  assert.equal(total(card), 89);
  card.n1 = 4;
  assert.equal(total(card), 90 + ENCORE.points);
});

test('a full game is twelve turns each and a quick one six', () => {
  for (const [length, turns] of [['full', 12], ['quick', 6]]) {
    const game = playing([1, 2, 3], length);
    let count = 0;
    while (game.phase === 'play' && count < 100) { playFor(game); count++; }
    assert.equal(count, turns * 3);
    assert.equal(game.players.every((p) => Object.keys(p.card).length === turns), true);
    const best = Math.max(...game.players.map((p) => total(p.card)));
    assert.ok(game.winners.length && game.winners.every((id) => total(find(game, id).card) === best));
  }
});

test('ties share the win, and a different player starts next time', () => {
  const game = playing();
  find(game, 1).card = { noise: 20 };
  find(game, 2).card = { noise: 20 };
  finish(game);
  assert.deepEqual(game.winners, [1, 2]);
  start(game, 'quick');
  assert.equal(current(game), 2);
  assert.deepEqual(find(game, 1).card, {});
});

test('joining in the first round gets a turn; later waits', () => {
  const game = playing([1, 2]);
  addPlayer(game, 3);
  playFor(game); playFor(game);
  assert.equal(current(game), 3);
  playFor(game);
  assert.equal(game.round, 2);
  addPlayer(game, 4);
  assert.ok(!game.order.includes(4));
});

test('someone leaving keeps the turns in order', () => {
  let game = playing([1, 2, 3]);
  playFor(game);
  removePlayer(game, 1);
  assert.equal(current(game), 2);
  playFor(game);
  roll(game, 3);
  removePlayer(game, 3); // last in the round, mid-turn
  assert.equal(current(game), 2);
  assert.equal(game.round, 2);
  assert.equal(game.rolls, 0);
  removePlayer(game, 2);
  assert.equal(game.phase, 'over');
  game = playing([1, 2], 'quick');
  for (let i = 0; i < 11; i++) playFor(game);
  removePlayer(game, 2); // the very last turn
  assert.equal(game.phase, 'over');
  assert.deepEqual(game.winners, [1]);
});

test('every box has a name and a hint', () => {
  assert.equal(new Set(BOXES.map((b) => b.name)).size, 12);
  assert.ok(BOXES.every((b) => b.hint));
});
