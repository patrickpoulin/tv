import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addPlayer, createGame, find, finish, isPath, makeGrid, pointsFor, ranked, removePlayer, scored, spell, start, touching, tryWord } from '../js/rules.js';

const words = new Set(readFileSync(new URL('../words/words.txt', import.meta.url), 'utf8').trim().split('\n'));
//  s t o n
//  a r e s
//  l qu i t
//  d g h m
const GRID = ['s', 't', 'o', 'n', 'a', 'r', 'e', 's', 'l', 'qu', 'i', 't', 'd', 'g', 'h', 'm'];

function round(...ids) {
  const game = createGame();
  ids.forEach((id) => addPlayer(game, id));
  start(game);
  game.grid = GRID;
  return game;
}

test('squares touch along sides and corners, and never wrap round the edge', () => {
  const near = (a) => GRID.map((_, i) => i).filter((b) => touching(a, b));
  assert.deepEqual(near(0), [1, 4, 5]);
  assert.deepEqual(near(5), [0, 1, 2, 4, 6, 8, 9, 10]);
  assert.deepEqual(near(3), [2, 6, 7]);
  assert.ok(!touching(3, 4));
});

test('a path moves between touching squares and uses each once', () => {
  assert.ok(isPath([0, 1, 2, 3]));
  assert.ok(!isPath([0, 2]));
  assert.ok(!isPath([0, 1, 0]));
  for (const bad of [null, [], 'abc', [-1], [16], [0.5], ['0', 1]]) assert.ok(!isPath(bad));
});

test('longer words score more, and Qu is two letters', () => {
  assert.deepEqual(['cat', 'cart', 'crate', 'crates', 'created', 'creative', 'recreations'].map(pointsFor), [1, 1, 2, 3, 5, 11, 11]);
  assert.equal(pointsFor('at'), 0);
  assert.equal(spell(GRID, [9, 10, 11]), 'quit');
});

test('words are checked as they come in', () => {
  const game = round(1);
  const say = (path) => tryWord(game, 1, path, words);
  assert.deepEqual(say([9, 10, 11]), { word: 'quit', result: 'found' });
  assert.equal(say([9, 10, 11]).result, 'again');
  assert.equal(say([10, 11]).result, 'short');
  assert.equal(say([12, 13, 14]).result, 'unknown');
  assert.equal(say([0, 2, 3]), null);
  assert.deepEqual(find(game, 1).words, ['quit']);
  assert.equal(tryWord(game, 9, [9, 10, 11], words), null);
  finish(game);
  assert.equal(say([1, 2, 3]), null);
});

test('a word two players found counts for neither', () => {
  const game = round(1, 2, 3);
  find(game, 1).words = ['quit', 'stare', 'ton'];
  find(game, 2).words = ['quit', 'ores'];
  find(game, 3).words = ['ton'];
  finish(game);
  assert.deepEqual(scored(game, 1), [{ word: 'stare', shared: false, points: 2 }, { word: 'quit', shared: true, points: 0 }, { word: 'ton', shared: true, points: 0 }]);
  assert.deepEqual(ranked(game), [{ id: 1, total: 2 }, { id: 2, total: 1 }, { id: 3, total: 0 }]);
  assert.deepEqual(game.winners, [1]);
});

test('ties are shared, and nobody wins with nothing', () => {
  const game = round(1, 2);
  finish(game);
  assert.deepEqual(game.winners, []);
  start(game);
  find(game, 1).words = ['ton'];
  find(game, 2).words = ['eon'];
  finish(game);
  assert.deepEqual(game.winners, [1, 2]);
});

test('latecomers wait for the next round, and the round ends if everyone leaves it', () => {
  const game = round(1);
  addPlayer(game, 2);
  assert.equal(tryWord(game, 2, [9, 10, 11], words), null);
  removePlayer(game, 1);
  assert.equal(game.phase, 'over');
  start(game);
  assert.deepEqual(game.order, [2]);
});

test('the word list is clean and has what people expect', () => {
  for (const w of words) assert.match(w, /^[a-z]{3,17}$/);
  for (const w of ['colour', 'color', 'email', 'quiz', 'toque', 'zebra']) assert.ok(words.has(w), w);
  assert.ok(!words.has('qwerty'));
});

test('every board has plenty to find', () => {
  const prefixes = new Set();
  for (const w of words) for (let i = 1; i <= w.length; i++) prefixes.add(w.slice(0, i));
  const solve = (grid) => {
    const found = new Set();
    const go = (at, used, text) => {
      const now = text + grid[at];
      if (!prefixes.has(now)) return;
      if (words.has(now)) found.add(now);
      for (let b = 0; b < 16; b++) if (!used.includes(b) && touching(at, b)) go(b, [...used, b], now);
    };
    for (let i = 0; i < 16; i++) go(i, [i], '');
    return found.size;
  };
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const counts = Array.from({ length: 300 }, () => solve(makeGrid(random))).sort((a, b) => a - b);
  console.log(`words on a board: fewest ${counts[0]}, middle ${counts[150]}, most ${counts[299]}`);
  assert.ok(counts[0] >= 15 && counts[150] >= 80);
});
