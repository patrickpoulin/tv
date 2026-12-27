// The rules of the game, with no display or network code. The whole game is one
// plain object; act() changes it and returns a list of what happened, so the
// screens can describe and animate it.

export const COLORS = ['red', 'yellow', 'green', 'blue'];
export const MIN_PLAYERS = 2, MAX_PLAYERS = 10, HAND = 7;
export const TARGETS = [500, 200, 0]; // points to win; 0 means a single round

const last = (list) => list[list.length - 1];
const isWild = (card) => card.kind === 'wild' || card.kind === 'wild4';
export const points = (card) => (isWild(card) ? 50 : typeof card.kind === 'number' ? card.kind : 20);

// 108 cards. Per color: one 0, two each of 1-9, skip, reverse and draw two. Then four of each wild.
export function makeDeck() {
  const cards = [];
  const add = (color, kind) => cards.push({ id: cards.length, color, kind });
  for (const color of COLORS) {
    add(color, 0);
    for (const kind of [1, 2, 3, 4, 5, 6, 7, 8, 9, 'skip', 'reverse', 'draw2']) { add(color, kind); add(color, kind); }
  }
  for (let i = 0; i < 4; i++) { add(null, 'wild'); add(null, 'wild4'); }
  return cards;
}

function shuffle(cards, random) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function createGame(ids, { target = 500, random = Math.random } = {}) {
  return {
    players: ids.map((id) => ({ id, score: 0, hand: [], fresh: [], called: false })),
    target, random, round: 0, dealer: Math.floor(random() * ids.length), phase: 'roundOver',
  };
}

export const addPlayer = (game, id) => game.players.push({ id, score: 0, hand: [], fresh: [], called: false });

export function deal(game) {
  const events = [];
  const n = game.players.length;
  Object.assign(game, {
    deck: shuffle(makeDeck(), game.random), pile: [], dir: 1, phase: 'play', drawn: null,
    pending: null, catchable: null, winner: null, gained: 0,
    round: game.round + 1, dealer: (game.dealer + 1) % n,
  });
  for (const p of game.players) Object.assign(p, { hand: game.deck.splice(-HAND), fresh: [], called: false });

  // A wild draw four can't start a round: put it back and turn over another.
  while (last(game.deck).kind === 'wild4') shuffle(game.deck, game.random);
  const first = game.deck.pop();
  game.pile.push(first);
  game.color = first.color;
  game.turn = (game.dealer + 1) % n;
  events.push({ e: 'deal', card: first });

  // Otherwise the first card acts on the first player, as if the dealer had played it.
  if (first.kind === 'wild') game.phase = 'color';
  if (first.kind === 'skip') skip(game, events);
  if (first.kind === 'draw2') { draw(game, current(game), 2, events); skip(game, events); }
  if (first.kind === 'reverse') { game.dir = -1; game.turn = game.dealer; events.push({ e: 'reverse' }); }
  return events;
}

export const current = (game) => game.players[game.turn];
export const find = (game, id) => game.players.find((p) => p.id === id);
const top = (game) => last(game.pile);

export function matches(game, card) {
  return isWild(card) || card.color === game.color || card.kind === top(game).kind;
}

export function playable(game, id) {
  if (!current(game) || current(game).id !== id) return [];
  const { hand } = current(game);
  if (game.phase === 'play') return hand.filter((c) => matches(game, c));
  if (game.phase === 'drawn') return hand.filter((c) => c.id === game.drawn);
  return [];
}

// A wild draw four may only be played honestly without a card of the color in play.
export const isBluff = (game, hand) => hand.some((c) => c.color === game.color);

const canCall = (game, p) => !p.called && (p.hand.length === 1
  || (p.hand.length === 2 && playable(game, p.id).length > 0));

function step(game) {
  const n = game.players.length;
  game.turn = (game.turn + game.dir + n) % n;
  game.phase = 'play';
  game.drawn = null;
}

function skip(game, events) {
  events.push({ e: 'skip', id: current(game).id });
  step(game);
}

function draw(game, player, count, events) {
  const got = [];
  while (got.length < count) {
    if (!game.deck.length) {
      if (game.pile.length < 2) break; // every other card is in somebody's hand
      game.deck = shuffle(game.pile.splice(0, game.pile.length - 1), game.random);
      events.push({ e: 'shuffle' });
    }
    got.push(game.deck.pop());
  }
  player.hand.push(...got);
  player.fresh = got.map((c) => c.id);
  player.called = false;
  events.push({ e: 'draw', id: player.id, n: got.length });
  return got;
}

function finish(game, player, events) {
  game.gained = game.players.flatMap((p) => p.hand).reduce((sum, c) => sum + points(c), 0);
  player.score += game.gained;
  game.winner = player.id;
  game.catchable = null;
  game.phase = player.score >= game.target ? 'gameOver' : 'roundOver';
  events.push({ e: 'win', id: player.id, points: game.gained, game: game.phase === 'gameOver' });
}

export const isOver = (game) => game.phase === 'roundOver' || game.phase === 'gameOver';

// Returns the events, or null if the move isn't allowed (nothing changes then).
export function act(game, id, move) {
  const player = find(game, id);
  if (!player || isOver(game)) return null;
  const events = [];

  // These two can happen out of turn.
  if (move.do === 'call') {
    if (!canCall(game, player)) return null;
    player.called = true;
    if (game.catchable === id) game.catchable = null;
    return [{ e: 'call', id }];
  }
  if (move.do === 'catch') {
    const caught = game.catchable;
    if (caught === null || caught === id) return null;
    game.catchable = null;
    events.push({ e: 'catch', id, caught });
    draw(game, find(game, caught), 2, events);
    return events;
  }

  if (player !== current(game)) return null;

  if (move.do === 'color' && game.phase === 'color') {
    if (!COLORS.includes(move.color)) return null;
    game.color = move.color;
    game.phase = 'play';
    return [{ e: 'color', id, color: move.color }];
  }

  if (move.do === 'play') {
    const card = playable(game, id).find((c) => c.id === move.card);
    if (!card || (isWild(card) && !COLORS.includes(move.color))) return null;
    play(game, player, card, move.color, events);
    return events;
  }

  if (move.do === 'draw' && game.phase === 'play') {
    game.catchable = null;
    const [card] = draw(game, player, 1, events);
    if (card && matches(game, card)) {
      game.phase = 'drawn';
      game.drawn = card.id;
    } else {
      step(game);
    }
    return events;
  }

  if (move.do === 'keep' && game.phase === 'drawn') {
    step(game);
    return [{ e: 'keep', id }];
  }

  if ((move.do === 'accept' || move.do === 'challenge') && game.phase === 'challenge') {
    game.catchable = null;
    const { by, guilty } = game.pending;
    const accused = find(game, by);
    game.pending = null;
    if (move.do === 'challenge') events.push({ e: 'challenge', id, by, guilty });
    if (move.do === 'challenge' && guilty) {
      draw(game, accused, 4, events);
      game.phase = 'play'; // the challenger takes a normal turn
    } else {
      draw(game, player, move.do === 'challenge' ? 6 : 4, events);
      skip(game, events);
      if (!accused.hand.length) finish(game, accused, events);
    }
    return events;
  }
  return null;
}

function play(game, player, card, color, events) {
  const guilty = isBluff(game, player.hand), was = game.color;
  player.hand = player.hand.filter((c) => c !== card);
  player.fresh = [];
  game.pile.push(card);
  game.color = card.color || color;
  game.catchable = player.hand.length === 1 && !player.called ? player.id : null;
  if (player.hand.length > 1) player.called = false;
  events.push({ e: 'play', id: player.id, card, color: game.color });

  if (card.kind === 'reverse') {
    game.dir *= -1;
    events.push({ e: 'reverse' });
  }
  step(game);
  if (card.kind === 'draw2') draw(game, current(game), 2, events);
  // With two players a reverse works as a skip.
  if (card.kind === 'draw2' || card.kind === 'skip' || (card.kind === 'reverse' && game.players.length === 2)) skip(game, events);
  if (card.kind === 'wild4') {
    game.phase = 'challenge';
    game.pending = { by: player.id, guilty, was };
    return; // even a last card can be challenged, so the round isn't over yet
  }
  if (!player.hand.length) finish(game, player, events);
}

// Someone left for good. Their cards go to the bottom of the deck.
export function removePlayer(game, id) {
  const index = game.players.findIndex((p) => p.id === id);
  if (index < 0) return [];
  const events = [];
  const playing = !isOver(game);
  if (playing && game.phase === 'challenge' && game.pending.by === id) {
    events.push(...act(game, current(game).id, { do: 'accept' }));
  }
  const wasTurn = playing && game.turn === index;
  const pending = game.pending;
  if (wasTurn) step(game);
  const [gone] = game.players.splice(index, 1);
  if (game.turn > index) game.turn--;
  if (game.dealer >= index) game.dealer--;
  if (game.dealer < 0) game.dealer = game.players.length - 1;
  events.push({ e: 'leave', id });
  if (!playing || isOver(game)) return events;

  game.deck.unshift(...gone.hand);
  if (game.catchable === id) game.catchable = null;
  if (wasTurn && pending) {
    game.pending = null;
    const by = find(game, pending.by);
    if (!by.hand.length) finish(game, by, events);
  }
  if (game.color === null) game.color = COLORS[0]; // left before choosing the first color
  return events;
}

// What an absent player does, so the table never gets stuck.
export function autoMove(game) {
  return { color: { do: 'color', color: COLORS[0] }, challenge: { do: 'accept' }, drawn: { do: 'keep' } }[game.phase] || { do: 'draw' };
}

// Everything one player may know: their own cards, and only the count of everyone else's.
export function viewFor(game, id) {
  const me = find(game, id);
  const over = isOver(game);
  return {
    phase: game.phase, color: game.color, top: top(game), dir: game.dir, round: game.round, target: game.target,
    turn: over ? null : current(game).id,
    winner: game.winner, gained: game.gained, catchable: game.catchable,
    pending: game.pending && { by: game.pending.by, was: game.pending.was },
    players: game.players.map((p) => ({ id: p.id, count: p.hand.length, score: p.score, called: p.called })),
    me: me && {
      hand: me.hand, fresh: me.fresh, playable: playable(game, id).map((c) => c.id),
      canCall: !over && canCall(game, me), bluff: !over && isBluff(game, me.hand),
    },
  };
}
