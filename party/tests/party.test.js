import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { COLORS, GAMES, MAX_PARTY, chooseSeats, fit, gameOf, pickColor } from '../games.js';
import { phoneWire, tvWire } from '../wire.js';

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

test('every game exists, and is listed at the version its own page uses', () => {
  for (const g of GAMES) {
    const page = readFileSync(new URL(`../../${g.key}/index.html`, import.meta.url), 'utf8');
    assert.match(page, new RegExp(`js/main\\.js\\?v=${g.v}"`), g.name);
    assert.ok(existsSync(new URL(`../../${g.key}/poster-small.webp`, import.meta.url)));
  }
  assert.equal(MAX_PARTY, 12);
});

test('a party too big or too small for a game is told so', () => {
  assert.deepEqual(fit(gameOf('cards'), 1), { ok: false, note: 'Needs 2 players' });
  assert.deepEqual(fit(gameOf('bingo'), 0), { ok: false, note: '1 to 12 players' });
  assert.deepEqual(fit(gameOf('goat-rodeo'), 5), { ok: true, note: '4 play, 1 sits out' });
  assert.deepEqual(fit(gameOf('goat-rodeo'), 7), { ok: true, note: '4 play, 3 sit out' });
  assert.equal(fit(gameOf('road-hockey'), 1).note, '1 player');
  assert.equal(fit(gameOf('road-hockey'), 4).note, '1 plays, 3 sit out');
  assert.equal(fit(gameOf('bingo'), 12).note, '1 to 12 players');
});

test('whoever sat out goes first next time', () => {
  const party = [1, 2, 3, 4, 5, 6].map((id) => ({ id, plays: 0 }));
  const round = () => { const ids = chooseSeats(party, 4); party.forEach((p) => { if (ids.includes(p.id)) p.plays++; }); return ids; };
  assert.deepEqual(round(), [1, 2, 3, 4]);
  assert.deepEqual(round(), [5, 6, 1, 2]);
  assert.deepEqual(round(), [3, 4, 5, 6]);
});

test('colors are unique until they run out', () => {
  const taken = [];
  for (let i = 0; i < COLORS.length; i++) taken.push(pickColor(7, taken));
  assert.equal(new Set(taken).size, COLORS.length);
  assert.equal(pickColor(3, taken), 3);
});

function pair() {
  const player = { id: 1 };
  const ends = {};
  ends.phone = phoneWire((msg) => setTimeout(() => ends.tv.receive(player, msg)));
  ends.tv = tvWire((p, msg) => setTimeout(() => ends.phone.receive(msg)), () => {});
  return { player, ...ends };
}

test('a game talks through the party connection, and a dropped phone can come back', async () => {
  const { tv, phone, player } = pair(), heard = [], told = [];
  let closed = 0, host = null;
  tv.start(7); phone.start(7);
  const room = new tv.Peer('room');
  room.on('connection', (conn) => { host = conn; conn.on('data', (m) => heard.push(m)); conn.on('close', () => closed++); });
  await tick();
  const join = () => { const peer = new phone.Peer(); peer.on('open', () => { const conn = peer.connect('room', { reliable: false }); conn.on('open', () => conn.send({ t: 'hello' })); conn.on('data', (m) => told.push(m)); }); };
  join();
  await tick(); await tick();
  assert.deepEqual(heard, [{ t: 'hello' }]);
  assert.equal(host.player, player);
  host.send({ t: 'welcome' });
  await tick();
  assert.deepEqual(told, [{ t: 'welcome' }]);

  phone.link(false); tv.drop(player);
  assert.equal(closed, 1);
  join();
  await tick();
  assert.equal(heard.length, 1); // waits for the party
  phone.link(true);
  await tick(); await tick();
  assert.equal(heard.length, 2);
});

test('messages from the last game never reach the next one', async () => {
  const { tv, phone } = pair();
  let connections = 0;
  tv.start(2); phone.start(1);
  new tv.Peer('room').on('connection', () => connections++);
  let closed = false;
  const peer = new phone.Peer();
  peer.on('open', () => peer.connect('room').on('close', () => { closed = true; }));
  await tick(); await tick();
  assert.equal(connections, 0);
  assert.ok(closed);
});
