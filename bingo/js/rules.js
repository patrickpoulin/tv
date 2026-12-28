// The rules of 75-ball bingo, with no display or network code. The game is one plain object.

export const LETTERS = 'BINGO';
export const MAX_PLAYERS = 12;
export const FREE = 12; // the middle square

const range = (n) => Array.from({ length: n }, (_, i) => i);
const rows = range(5).map((r) => range(5).map((c) => r * 5 + c));
const columns = range(5).map((c) => range(5).map((r) => r * 5 + c));
const diagonals = [[0, 6, 12, 18, 24], [4, 8, 12, 16, 20]];

// Each way to win is a list of squares, numbered 0 to 24 across then down.
export const PATTERNS = {
  line: { name: 'Any line', ways: [...rows, ...columns, ...diagonals] },
  corners: { name: 'Four corners', ways: [[0, 4, 20, 24]] },
  x: { name: 'Big X', ways: [[0, 4, 6, 8, 12, 16, 18, 20, 24]] },
  full: { name: 'Full card', ways: [range(25)] },
};

// B is 1 to 15, I is 16 to 30, and so on.
export const letterOf = (n) => LETTERS[Math.floor((n - 1) / 15)];

function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// 25 numbers, across then down. Each column draws from its own fifteen, and 0 is the free square.
export function makeCard(random = Math.random) {
  const picks = range(5).map((c) => shuffle(range(15).map((i) => c * 15 + i + 1), random));
  return range(25).map((i) => (i === FREE ? 0 : picks[i % 5][Math.floor(i / 5)]));
}

export function createGame(random = Math.random) {
  return { random, phase: 'lobby', pattern: 'line', round: 0, pot: [], called: [], players: [], winners: [] };
}

export const find = (game, id) => game.players.find((p) => p.id === id);
const missing = (way, marks) => way.filter((cell) => !marks.includes(cell)).length;
export const toGo = (game, player) => Math.min(...PATTERNS[game.pattern].ways.map((way) => missing(way, player.marks)));
// Every square that's part of a finished pattern.
export const winningCells = (game, player) => {
  const done = PATTERNS[game.pattern].ways.filter((way) => !missing(way, player.marks));
  return range(25).filter((cell) => done.some((way) => way.includes(cell)));
};

// Someone who arrives mid-game gets everything called so far already marked, on a
// card that hasn't won yet if one turns up.
export function addPlayer(game, id) {
  const player = { id, wins: 0, card: [], marks: [] };
  const running = game.phase !== 'lobby' && game.phase !== 'over';
  for (let tries = 0; tries < 200; tries++) {
    player.card = makeCard(game.random);
    player.marks = running ? range(25).filter((i) => i === FREE || game.called.includes(player.card[i])) : [FREE];
    if (toGo(game, player) > 0) break;
  }
  game.players.push(player);
  return player;
}

export function removePlayer(game, id) {
  game.players = game.players.filter((p) => p.id !== id);
  game.winners = game.winners.filter((w) => w !== id);
}

export function start(game, pattern) {
  if (game.phase === 'over') for (const p of game.players) p.card = makeCard(game.random);
  for (const p of game.players) p.marks = [FREE];
  Object.assign(game, {
    phase: 'play', pattern, round: game.round + 1, called: [], winners: [],
    pot: shuffle(range(75).map((i) => i + 1), game.random),
  });
}

// Draws the next ball. Returns its number, or null once all 75 are out.
export function callNext(game) {
  if (game.phase !== 'play' || !game.pot.length) return null;
  const n = game.pot.pop();
  game.called.push(n);
  return n;
}

// Marks a square, if its number has been called. Returns whether anything changed.
export function daub(game, id, cell) {
  const player = find(game, id);
  if (!player || (game.phase !== 'play' && game.phase !== 'check')) return false;
  if (!Number.isInteger(cell) || cell < 0 || cell > 24 || player.marks.includes(cell)) return false;
  if (!game.called.includes(player.card[cell])) return false;
  player.marks.push(cell);
  return true;
}

// The first bingo stops the calling. Others can still claim until finish(), and share the win.
export function claim(game, id) {
  const player = find(game, id);
  if (!player || (game.phase !== 'play' && game.phase !== 'check')) return false;
  if (game.winners.includes(id) || toGo(game, player) > 0) return false;
  game.phase = 'check';
  game.winners.push(id);
  player.wins++;
  return true;
}

export function finish(game) { game.phase = 'over'; }
