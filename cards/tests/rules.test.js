import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, act, addPlayer, autoMove, createGame, current, deal, isOver, makeDeck, playable, points, removePlayer, viewFor } from '../js/rules.js';

function seeded(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}
let nextId = 1000;
const c = (color, kind) => ({ id: nextId++, color, kind });

// A game with known hands, player a to move on a red 5.
function table(hands, { color = 'red', topCard = c('red', 5), target = 500 } = {}) {
  const ids = 'abcdefghij'.slice(0, hands.length).split('');
  const game = createGame(ids, { target, random: seeded(1) });
  deal(game);
  Object.assign(game, { dir: 1, turn: 0, phase: 'play', color, pile: [c('blue', 1), topCard], pending: null, catchable: null });
  game.deck = Array.from({ length: 30 }, () => c('green', 3));
  game.players.forEach((p, i) => Object.assign(p, { hand: hands[i], fresh: [], called: false }));
  return game;
}
const count = (game, i) => game.players[i].hand.length;
const filler = (n = 3) => Array.from({ length: n }, () => c('green', 9));

test('the deck has the standard 108 cards', () => {
  const deck = makeDeck();
  assert.equal(deck.length, 108);
  assert.equal(new Set(deck.map((x) => x.id)).size, 108);
  assert.equal(deck.filter((x) => x.kind === 0).length, 4);
  assert.equal(deck.filter((x) => x.kind === 7).length, 8);
  assert.equal(deck.filter((x) => x.kind === 'draw2').length, 8);
  assert.equal(deck.filter((x) => x.kind === 'wild4').length, 4);
  assert.equal(deck.reduce((sum, x) => sum + points(x), 0), 1240);
});

test('cards match by color, by number or symbol, or by being wild', () => {
  const hand = [c('red', 2), c('blue', 5), c('blue', 6), c(null, 'wild'), c('green', 'skip')];
  const game = table([hand, filler()]);
  assert.deepEqual(playable(game, 'a'), [hand[0], hand[1], hand[3]]);
  assert.deepEqual(playable(game, 'b'), []);
  assert.equal(act(game, 'a', { do: 'play', card: hand[2].id }), null);
  assert.equal(act(game, 'b', { do: 'draw' }), null);
  assert.ok(act(game, 'a', { do: 'play', card: hand[1].id }));
  assert.equal(game.color, 'blue');
  assert.equal(current(game).id, 'b');
});

test('skip, reverse and draw two', () => {
  const [skip, reverse, two] = [c('red', 'skip'), c('red', 'reverse'), c('red', 'draw2')];
  let game = table([[skip, ...filler()], filler(), filler()]);
  act(game, 'a', { do: 'play', card: skip.id });
  assert.equal(current(game).id, 'c');

  game = table([[reverse, ...filler()], filler(), filler()]);
  act(game, 'a', { do: 'play', card: reverse.id });
  assert.equal(current(game).id, 'c');

  game = table([[reverse, ...filler()], filler()]);
  act(game, 'a', { do: 'play', card: reverse.id });
  assert.equal(current(game).id, 'a', 'with two players a reverse is a skip');

  game = table([[two, ...filler()], filler(), filler()]);
  act(game, 'a', { do: 'play', card: two.id });
  assert.equal(count(game, 1), 5);
  assert.equal(current(game).id, 'c');
});

test('a drawn card may be played at once, but no other card', () => {
  const red = c('red', 1);
  const game = table([[red, ...filler()], filler()]);
  const drawn = c('red', 9);
  game.deck.push(drawn);
  act(game, 'a', { do: 'draw' });
  assert.equal(game.phase, 'drawn');
  assert.equal(act(game, 'a', { do: 'play', card: red.id }), null);
  assert.equal(act(game, 'a', { do: 'draw' }), null);
  assert.ok(act(game, 'a', { do: 'play', card: drawn.id }));

  const other = table([filler(), filler()]);
  act(other, 'a', { do: 'draw' });
  assert.equal(current(other).id, 'b', 'an unplayable draw ends the turn');
});

test('a wild needs a color', () => {
  const wild = c(null, 'wild');
  const game = table([[wild, ...filler()], filler()]);
  assert.equal(act(game, 'a', { do: 'play', card: wild.id }), null);
  assert.equal(act(game, 'a', { do: 'play', card: wild.id, color: 'pink' }), null);
  act(game, 'a', { do: 'play', card: wild.id, color: 'green' });
  assert.equal(game.color, 'green');
});

test('wild draw four: accepted, wrongly challenged and rightly challenged', () => {
  const setup = (extra) => {
    const four = c(null, 'wild4');
    const game = table([[four, extra, ...filler()], filler(), filler()]);
    act(game, 'a', { do: 'play', card: four.id, color: 'blue' });
    assert.equal(game.phase, 'challenge');
    assert.equal(act(game, 'b', { do: 'draw' }), null);
    return game;
  };
  let game = setup(c('blue', 5)); // a matching number is no bluff
  act(game, 'b', { do: 'accept' });
  assert.deepEqual([count(game, 1), current(game).id], [7, 'c']);

  game = setup(c('blue', 5));
  act(game, 'b', { do: 'challenge' });
  assert.deepEqual([count(game, 0), count(game, 1), current(game).id], [4, 9, 'c']);

  game = setup(c('red', 5));
  act(game, 'b', { do: 'challenge' });
  assert.deepEqual([count(game, 0), count(game, 1), current(game).id, game.phase], [8, 3, 'b', 'play']);
});

test('forgetting to call the last card costs two if caught in time', () => {
  const setup = () => {
    const hand = [c('red', 1), c('red', 2)];
    return [table([hand, [c('red', 3), ...filler()], filler()]), hand];
  };
  let [game, hand] = setup();
  act(game, 'a', { do: 'play', card: hand[0].id });
  assert.equal(act(game, 'a', { do: 'catch' }), null);
  act(game, 'c', { do: 'catch' });
  assert.equal(count(game, 0), 3);
  assert.equal(act(game, 'b', { do: 'catch' }), null, 'only once');

  [game, hand] = setup();
  act(game, 'a', { do: 'call' }); // before playing
  act(game, 'a', { do: 'play', card: hand[0].id });
  assert.equal(act(game, 'c', { do: 'catch' }), null);

  [game, hand] = setup();
  act(game, 'a', { do: 'play', card: hand[0].id });
  act(game, 'a', { do: 'call' }); // just after
  assert.equal(act(game, 'c', { do: 'catch' }), null);

  [game, hand] = setup();
  act(game, 'a', { do: 'play', card: hand[0].id });
  act(game, 'b', { do: 'draw' });
  assert.equal(act(game, 'c', { do: 'catch' }), null, 'too late once the next player has gone');
  assert.equal(act(game, 'c', { do: 'call' }), null, 'nothing to call with three cards');
});

test('going out scores what everyone else holds', () => {
  const last = c('red', 'draw2');
  const game = table([[last], [c('blue', 7), c('blue', 'skip')], [c(null, 'wild')]]);
  act(game, 'a', { do: 'play', card: last.id });
  assert.equal(game.phase, 'roundOver');
  assert.equal(game.players[0].score, 7 + 20 + 3 + 3 + 50); // b drew two green 3s first

  const again = table([[c('red', 1)], [c('blue', 7)]], { target: 0 });
  act(again, 'a', { do: 'play', card: again.players[0].hand[0].id });
  assert.equal(again.phase, 'gameOver');
});

test('going out on a wild draw four waits for the challenge', () => {
  const four = c(null, 'wild4');
  const game = table([[four], filler(), filler()]);
  act(game, 'a', { do: 'play', card: four.id, color: 'red' });
  assert.equal(isOver(game), false);
  act(game, 'b', { do: 'accept' });
  assert.equal(game.winner, 'a');
  assert.equal(game.players[0].score, 3 * 9 + 4 * 3 + 3 * 9);
});

test('the pile is reshuffled when the deck runs out, and nobody can draw from nothing', () => {
  const game = table([filler(), filler()]);
  game.deck = [];
  act(game, 'a', { do: 'draw' });
  assert.equal(count(game, 0), 4);
  assert.equal(game.pile.length, 1);
  assert.equal(act(game, 'b', { do: 'draw' })?.at(-1).n, 0);
  assert.equal(current(game).id, 'a');
});

test('the first card can act on the first player', () => {
  const seen = new Set();
  for (let seed = 1; seed < 400; seed++) {
    const game = createGame(['a', 'b', 'c', 'd'], { random: seeded(seed) });
    deal(game);
    const kind = game.pile[0].kind, first = (game.dealer + 1) % 4;
    seen.add(kind);
    assert.notEqual(kind, 'wild4');
    assert.equal(game.phase, kind === 'wild' ? 'color' : 'play');
    const starts = kind === 'reverse' ? game.dealer : kind === 'skip' || kind === 'draw2' ? (first + 1) % 4 : first;
    assert.equal(game.turn, starts);
    assert.equal(count(game, first), kind === 'draw2' ? 9 : 7);
  }
  for (const kind of ['wild', 'skip', 'reverse', 'draw2']) assert.ok(seen.has(kind));
});

test('a player only ever sees their own cards', () => {
  const game = createGame(['a', 'b', 'c'], { random: seeded(5) });
  deal(game);
  const sent = JSON.stringify(viewFor(game, 'a'));
  const visible = [...sent.matchAll(/"id":(\d+)/g)].map((m) => Number(m[1]));
  const allowed = [...game.players[0].hand, game.pile.at(-1)].map((x) => x.id);
  assert.deepEqual(visible.sort(), allowed.sort());
  assert.ok(!sent.includes('guilty'));
});

test('hundreds of random games keep all 108 cards and always finish', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const random = seeded(seed);
    const pick = (list) => list[Math.floor(random() * list.length)];
    const n = 2 + (seed % 9);
    const game = createGame('abcdefghij'.slice(0, n).split(''), { target: 200, random });
    let moves = 0, joined = false;
    while (game.phase !== 'gameOver') {
      if (isOver(game)) {
        if (game.round === 1 && n < 10 && !joined) { addPlayer(game, 'late'); joined = true; }
        deal(game);
      }
      const { id } = current(game);
      const options = playable(game, id).map((x) => ({ do: 'play', card: x.id, color: pick(COLORS) }));
      const move = game.phase === 'challenge' && random() < 0.5 ? { do: 'challenge' } : options.length ? pick(options) : autoMove(game);
      assert.ok(act(game, id, move), `${game.phase} ${JSON.stringify(move)}`);
      if (random() < 0.5) act(game, pick(game.players).id, { do: pick(['call', 'catch']) });
      if (game.players.length > 2 && random() < 0.002) removePlayer(game, pick(game.players).id);
      const cards = [...game.deck, ...game.pile, ...game.players.flatMap((p) => p.hand)];
      // Anyone who leaves after the last card is played takes their cards with them until the next deal.
      if (!isOver(game)) assert.equal(new Set(cards.map((x) => x.id)).size, 108);
      assert.ok(game.players[game.turn] && game.players[game.dealer]);
      assert.ok(++moves < 20000, 'game never ends');
    }
  }
});

test('someone leaving on their turn passes it on', () => {
  for (const dir of [1, -1]) {
    const game = table([filler(), filler(), filler(), filler()]);
    Object.assign(game, { dir, turn: 1 });
    removePlayer(game, 'b');
    assert.equal(current(game).id, dir === 1 ? 'c' : 'a');
  }
  const four = c(null, 'wild4');
  const game = table([[four, ...filler()], filler(), filler()]);
  act(game, 'a', { do: 'play', card: four.id, color: 'red' });
  removePlayer(game, 'a');
  assert.deepEqual([game.phase, current(game).id, count(game, 0)], ['play', 'c', 7]);
});
