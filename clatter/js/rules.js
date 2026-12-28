// The rules of Clatter, with no display or network code. The game is one plain object.
// Five dice, three rolls a turn, and a scorecard of twelve boxes that each get used once.

export const MAX_PLAYERS = 8;
export const ROLLS = 3;
export const LENGTHS = { full: 12, quick: 6 }; // turns each
export const ENCORE = { need: 60, points: 30 }; // reach this in the number boxes for these extra points

const sum = (dice) => dice.reduce((a, b) => a + b, 0);
const most = (dice) => Math.max(...dice.map((d) => dice.filter((x) => x === d).length));
const longestRun = (dice) => {
  let best = 0, run = 0;
  for (let n = 1; n <= 6; n++) {
    run = dice.includes(n) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
};
const trioAndDuo = (dice) => {
  const kinds = Array.from(new Set(dice));
  return kinds.length === 1 || (kinds.length === 2 && most(dice) === 3);
};

// `par` is roughly what a box is worth, used only when the TV has to choose for someone who's away.
export const BOXES = [
  ...['Ones', 'Twos', 'Threes', 'Fours', 'Fives', 'Sixes'].map((name, i) => ({
    key: `n${i + 1}`, face: i + 1, name, hint: `Add up the ${name.toLowerCase()}`, par: (i + 1) * 2, score: (dice) => sum(dice.filter((d) => d === i + 1)),
  })),
  { key: 'duo', name: 'Trio + Duo', hint: 'Three alike and a pair: 25', worth: 25, par: 11, score: (dice) => (trioAndDuo(dice) ? 25 : 0) },
  { key: 'quartet', name: 'Quartet', hint: 'Four alike: 30', worth: 30, par: 10, score: (dice) => (most(dice) >= 4 ? 30 : 0) },
  { key: 'short', name: 'Short Riff', hint: 'Four in a row: 20', worth: 20, par: 12, score: (dice) => (longestRun(dice) >= 4 ? 20 : 0) },
  { key: 'long', name: 'Long Riff', hint: 'Five in a row: 40', worth: 40, par: 11, score: (dice) => (longestRun(dice) === 5 ? 40 : 0) },
  { key: 'clatter', name: 'Clatter', hint: 'All five alike: 60', worth: 60, par: 3, score: (dice) => (most(dice) === 5 ? 60 : 0) },
  { key: 'noise', name: 'Noise', hint: 'Add up any dice', par: 22, score: sum },
];
export const box = (key) => BOXES.find((b) => b.key === key);
export const scoreFor = (key, dice) => box(key).score(dice);

// The best thing these dice make, or null if it's nothing with a name.
export const madeOf = (dice) => ['clatter', 'long', 'quartet', 'duo', 'short'].map(box).find((b) => b.score(dice)) || null;

export const isOpen = (card, key) => !Object.prototype.hasOwnProperty.call(card, key);
export const numbersTotal = (card) => sum(BOXES.filter((b) => b.face && !isOpen(card, b.key)).map((b) => card[b.key]));
export const encore = (card) => (numbersTotal(card) >= ENCORE.need ? ENCORE.points : 0);
export const total = (card) => sum(Object.keys(card).map((key) => card[key])) + encore(card);

export function createGame(random = Math.random) {
  return { random, phase: 'lobby', games: 0, length: LENGTHS.full, round: 0, order: [], turn: 0, turns: 0, dice: [], hold: [], rolls: 0, last: null, players: [], winners: [] };
}
export const find = (game, id) => game.players.find((p) => p.id === id);
export const current = (game) => (game.phase === 'play' ? game.order[game.turn] : null);

// Anyone who arrives in the first round gets a turn at the end of it. After that they wait for the next game.
export function addPlayer(game, id) {
  game.players.push({ id, card: {}, wins: 0 });
  if (game.phase === 'play' && game.round === 1) game.order.push(id);
}

function newTurn(game) {
  Object.assign(game, { dice: [], hold: [false, false, false, false, false], rolls: 0, turns: game.turns + 1 });
}

export function start(game, length = 'full') {
  const ids = game.players.map((p) => p.id), first = game.games % Math.max(ids.length, 1);
  for (const p of game.players) p.card = {};
  Object.assign(game, {
    phase: 'play', games: game.games + 1, length: LENGTHS[length], round: 1, turn: 0, last: null, winners: [],
    order: ids.slice(first).concat(ids.slice(0, first)), // someone else goes first each game
  });
  newTurn(game);
}

// Moves to whoever is at game.turn, going into the next round if the last player has been.
function settleTurn(game) {
  if (game.turn >= game.order.length) {
    game.turn = 0;
    game.round++;
  }
  if (!game.order.length || game.round > game.length) finish(game);
  else newTurn(game);
}

export function removePlayer(game, id) {
  const at = game.order.indexOf(id);
  game.players = game.players.filter((p) => p.id !== id);
  game.winners = game.winners.filter((w) => w !== id);
  if (game.last && game.last.id === id) game.last = null;
  if (at < 0) return;
  game.order.splice(at, 1);
  if (game.phase !== 'play') return;
  if (at < game.turn) game.turn--;
  else if (at === game.turn) settleTurn(game);
}

const isHold = (hold) => Array.isArray(hold) && hold.length === 5 && hold.every((h) => typeof h === 'boolean');

export function setHold(game, id, hold) {
  if (current(game) !== id || !game.rolls || game.rolls >= ROLLS || !isHold(hold)) return false;
  game.hold = hold.slice();
  return true;
}

// Rolls every die that isn't kept. `rolls` is how many the phone thinks have been made, so a double tap counts once.
export function roll(game, id, hold, rolls = game.rolls) {
  if (current(game) !== id || rolls !== game.rolls || game.rolls >= ROLLS) return false;
  if (game.rolls) {
    if (!isHold(hold) || hold.every(Boolean)) return false;
    game.hold = hold.slice();
  }
  game.dice = [0, 1, 2, 3, 4].map((i) => (game.rolls && game.hold[i] ? game.dice[i] : 1 + Math.floor(game.random() * 6)));
  game.rolls++;
  return true;
}

export function fill(game, id, key) {
  const player = find(game, id);
  if (current(game) !== id || !game.rolls || !BOXES.some((b) => b.key === key) || !isOpen(player.card, key)) return false;
  const before = encore(player.card), points = scoreFor(key, game.dice);
  player.card[key] = points;
  game.last = { id, key, points, encore: encore(player.card) > before };
  game.turn++;
  settleTurn(game);
  return true;
}

// Finishes the turn of someone who has gone: rolls if they hadn't, then takes the most sensible box.
export function playFor(game) {
  const id = current(game);
  if (!id) return;
  if (!game.rolls) roll(game, id);
  const open = BOXES.filter((b) => isOpen(find(game, id).card, b.key));
  const gain = (b) => b.score(game.dice) - b.par;
  fill(game, id, open.reduce((best, b) => (gain(b) > gain(best) ? b : best)).key);
}

export const ranked = (game) => game.order.map((id) => find(game, id)).sort((a, b) => total(b.card) - total(a.card));

export function finish(game) {
  game.phase = 'over';
  const best = Math.max(0, ...ranked(game).map((p) => total(p.card)));
  const winners = best ? ranked(game).filter((p) => total(p.card) === best) : [];
  winners.forEach((p) => { p.wins++; });
  game.winners = winners.map((p) => p.id);
}
