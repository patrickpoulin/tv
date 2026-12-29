// The rules of Hopscotch, with no display or network code. The game is one plain object.
// Sixteen letters in a 4 by 4 grid and three minutes to spell words by moving between touching squares.
// A word that two players find counts for neither.

export const MAX_PLAYERS = 8;
export const SIDE = 4;
export const SECONDS = 180;
export const SHORTEST = 3;

// Points by number of letters. Qu is one square but two letters.
export const POINTS = [[3, 1], [4, 1], [5, 2], [6, 3], [7, 5], [8, 11]];
export const pointsFor = (word) => POINTS.reduce((points, [letters, worth]) => (word.length >= letters ? worth : points), 0);

// How many of each letter are in the bag, following how often each turns up in written English.
// A board is sixteen drawn from it, so no letter can swamp one.
export const BAG = {
  e: 12, t: 9, a: 8, o: 8, i: 7, n: 7, s: 6, r: 6, h: 5, d: 4, l: 4, c: 3, u: 3, m: 2, w: 2, f: 2, g: 2, y: 2, p: 2, b: 2, v: 1, k: 1, j: 1, x: 1, z: 1, qu: 1,
};
const isVowel = (tile) => 'aeiou'.includes(tile);

export function makeGrid(random = Math.random) {
  for (;;) {
    const bag = [], grid = [];
    for (const tile of Object.keys(BAG)) for (let i = 0; i < BAG[tile]; i++) bag.push(tile);
    while (grid.length < SIDE * SIDE) grid.push(bag.splice(Math.floor(random() * bag.length), 1)[0]);
    const vowels = grid.filter(isVowel).length;
    if (vowels >= 5 && vowels <= 8) return grid; // otherwise there's next to nothing to spell
  }
}

// Whether two squares touch, corners included.
export const touching = (a, b) => a !== b && Math.abs((a % SIDE) - (b % SIDE)) <= 1 && Math.abs(Math.floor(a / SIDE) - Math.floor(b / SIDE)) <= 1;

export const isPath = (path) => Array.isArray(path) && path.length > 0 && path.length <= SIDE * SIDE
  && path.every((at, i) => Number.isInteger(at) && at >= 0 && at < SIDE * SIDE && path.indexOf(at) === i && (!i || touching(path[i - 1], at)));
export const spell = (grid, path) => path.map((at) => grid[at]).join('');

export function createGame(random = Math.random) {
  return { random, phase: 'lobby', round: 0, grid: [], order: [], players: [], winners: [] };
}
export const find = (game, id) => game.players.find((p) => p.id === id);
export const isIn = (game, id) => game.order.includes(id);

// Anyone who arrives during a round waits for the next one.
export function addPlayer(game, id) {
  game.players.push({ id, words: [] });
}

export function start(game) {
  for (const p of game.players) p.words = [];
  Object.assign(game, { phase: 'play', round: game.round + 1, grid: makeGrid(game.random), order: game.players.map((p) => p.id), winners: [] });
}

export function removePlayer(game, id) {
  game.players = game.players.filter((p) => p.id !== id);
  game.order = game.order.filter((o) => o !== id);
  game.winners = game.winners.filter((w) => w !== id);
  if (game.phase === 'play' && !game.order.length) finish(game);
}

// `words` is a Set of every real word. Says what became of the try, or null if it wasn't a fair one.
export function tryWord(game, id, path, words) {
  if (game.phase !== 'play' || !isIn(game, id) || !isPath(path)) return null;
  const word = spell(game.grid, path), mine = find(game, id).words;
  if (word.length < SHORTEST) return { word, result: 'short' };
  if (mine.includes(word)) return { word, result: 'again' };
  if (!words.has(word)) return { word, result: 'unknown' };
  mine.push(word);
  return { word, result: 'found' };
}

// A player's words, best first, with the shared ones that count for nothing at the end.
export function scored(game, id) {
  const others = game.order.filter((o) => o !== id).map((o) => find(game, o).words);
  return find(game, id).words.map((word) => {
    const shared = others.some((words) => words.includes(word));
    return { word, shared, points: shared ? 0 : pointsFor(word) };
  }).sort((a, b) => a.shared - b.shared || b.points - a.points || b.word.length - a.word.length || (a.word < b.word ? -1 : 1));
}
export const total = (game, id) => scored(game, id).reduce((sum, w) => sum + w.points, 0);
export const ranked = (game) => game.order.map((id) => ({ id, total: total(game, id) })).sort((a, b) => b.total - a.total);

export function finish(game) {
  game.phase = 'over';
  const table = ranked(game), best = table.length ? table[0].total : 0;
  game.winners = best ? table.filter((p) => p.total === best).map((p) => p.id) : [];
}
