import test from 'node:test';
import assert from 'node:assert/strict';
import { FREE, PATTERNS, addPlayer, callNext, claim, createGame, daub, find, finish, letterOf, makeCard, removePlayer, start, toGo, winningCells } from '../js/rules.js';

function seeded(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}
function playing(pattern = 'line', ids = [1, 2]) {
  const game = createGame(seeded(7));
  ids.forEach((id) => addPlayer(game, id));
  start(game, pattern);
  return game;
}
// Calls the numbers under these squares of a player's card, and marks them.
function fill(game, id, cells) {
  const player = find(game, id);
  for (const cell of cells) {
    if (cell !== FREE) game.called.push(player.card[cell]);
    daub(game, id, cell);
  }
}

test('cards have 24 different numbers, each in its own column, and a free middle', () => {
  const random = seeded(3);
  for (let i = 0; i < 200; i++) {
    const card = makeCard(random);
    assert.equal(new Set(card).size, 25);
    card.forEach((n, cell) => {
      if (cell === FREE) assert.equal(n, 0);
      else assert.equal(letterOf(n), 'BINGO'[cell % 5]);
    });
  }
});

test('letters change every fifteen numbers', () => {
  assert.deepEqual([1, 15, 16, 30, 31, 45, 46, 60, 61, 75].map(letterOf).join(''), 'BBIINNGGOO');
});

test('all 75 balls come out once, then none', () => {
  const game = playing();
  const out = Array.from({ length: 75 }, () => callNext(game));
  assert.equal(new Set(out).size, 75);
  assert.equal(Math.min(...out), 1);
  assert.equal(Math.max(...out), 75);
  assert.equal(callNext(game), null);
});

test('only called numbers can be marked, once each', () => {
  const game = playing();
  const { card } = find(game, 1);
  assert.equal(daub(game, 1, 0), false);
  game.called.push(card[0]);
  assert.equal(daub(game, 1, 0), true);
  assert.equal(daub(game, 1, 0), false);
  for (const bad of [-1, 25, 1.5, '1', null, undefined]) assert.equal(daub(game, 1, bad), false);
});

test('every pattern wins exactly when it is complete', () => {
  for (const [key, { ways }] of Object.entries(PATTERNS)) {
    for (const way of ways) {
      const game = playing(key);
      const needed = way.filter((cell) => cell !== FREE);
      fill(game, 1, needed.slice(0, -1));
      assert.equal(toGo(game, find(game, 1)), 1);
      assert.equal(claim(game, 1), false);
      fill(game, 1, needed.slice(-1));
      assert.deepEqual(winningCells(game, find(game, 1)), [...way].sort((a, b) => a - b));
      assert.equal(claim(game, 1), true);
    }
  }
  assert.equal(PATTERNS.line.ways.length, 12);
});

test('a called number that was never marked does not count', () => {
  const game = playing();
  const { card } = find(game, 1);
  game.called.push(...card.slice(0, 5));
  assert.equal(claim(game, 1), false);
});

test('the first bingo stops the balls, and others can share the win until it closes', () => {
  const game = playing('line', [1, 2, 3]);
  for (const id of [1, 2, 3]) fill(game, id, [0, 1, 2, 3, 4]);
  assert.equal(claim(game, 1), true);
  assert.equal(claim(game, 1), false);
  assert.equal(callNext(game), null);
  assert.equal(claim(game, 2), true);
  finish(game);
  assert.equal(claim(game, 3), false);
  assert.deepEqual(game.winners, [1, 2]);
  assert.deepEqual(game.players.map((p) => p.wins), [1, 1, 0]);
});

test('the next game deals new cards and keeps the wins', () => {
  const game = playing();
  const before = find(game, 1).card;
  fill(game, 1, [0, 1, 2, 3, 4]);
  claim(game, 1);
  finish(game);
  start(game, 'x');
  assert.notDeepEqual(find(game, 1).card, before);
  assert.deepEqual(find(game, 1).marks, [FREE]);
  assert.equal(find(game, 1).wins, 1);
  assert.deepEqual([game.called, game.winners, game.phase], [[], [], 'play']);
});

test('a latecomer is caught up, without an instant win', () => {
  const game = playing();
  for (let i = 0; i < 25; i++) callNext(game);
  const late = addPlayer(game, 9);
  assert.ok(toGo(game, late) > 0);
  late.card.forEach((n, cell) => assert.equal(late.marks.includes(cell), n === 0 || game.called.includes(n)));
});

test('someone who leaves is gone from the winners too', () => {
  const game = playing();
  fill(game, 1, [0, 1, 2, 3, 4]);
  claim(game, 1);
  removePlayer(game, 1);
  assert.deepEqual(game.winners, []);
  assert.equal(game.players.length, 1);
});
