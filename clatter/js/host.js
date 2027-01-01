// The TV: rolls the dice, keeps everyone's score, and shows it all.
import qrcode from '../../vendor/qrcode.mjs';
import { BOXES, ENCORE, LENGTHS, MAX_PLAYERS, ROLLS, addPlayer, box, createGame, current, encore, fill, find, finish, isOpen, madeOf, playFor, ranked, removePlayer, roll, setHold, start, total } from './rules.js?v=3';
import { hostRoom } from './net.js?v=3';
import { COLORS, die, logo } from './art.js?v=3';
import { createSound } from './sound.js?v=3';

const $ = (id) => document.getElementById(id);
const GONE = 20000; // away this long between games and your place is freed
const PATIENCE = 15; // seconds the table waits for someone whose phone has gone
const SLOW = 45; // seconds into a turn before the first player may move things along
const TUMBLE = 900; // ms for the dice to land; the phones take the same

export function startHost() {
  const game = createGame();
  let landsAt = 0, turnSeconds = 0, awaySeconds = 0, seenTurn = 0;
  const skipped = new Set(); // players the TV has already had to play for, so it waits less next time
  const sound = createSound();

  const room = hostRoom(MAX_PLAYERS, {
    code: showCode,
    trouble(on) { $('trouble').hidden = !on; },
    join(player, returning) {
      if (!find(game, player.id)) addPlayer(game, player.id);
      if (player.color === undefined) player.color = COLORS.findIndex((_, i) => !list().some((p) => p.color === i));
      if (!returning) sound.play('join');
      refresh();
    },
    message: onMessage,
  });
  const list = () => Array.from(room.players.values());
  const nameOf = (id) => room.players.get(id).name;
  const colorOf = (id) => COLORS[room.players.get(id).color].color;
  const playing = () => game.phase === 'play';

  function drop(player) {
    room.remove(player);
    removePlayer(game, player.id);
    skipped.delete(player.id);
    if (!game.players.length) game.phase = 'lobby';
  }

  function onMessage(player, msg) {
    const leads = player === room.leader(), was = game.phase;
    if (msg.t === 'leave') drop(player);
    else if (msg.t === 'color') { if (COLORS[msg.color] && !playing() && !list().some((p) => p.color === msg.color)) player.color = msg.color; }
    else if (msg.t === 'hold') { if (setHold(game, player.id, msg.hold)) sound.play('keep'); }
    else if (msg.t === 'roll') { if (roll(game, player.id, msg.hold, msg.rolls)) throwDice(); }
    else if (msg.t === 'score') { if (msg.turn === game.turns && fill(game, player.id, msg.box)) scored(); }
    else if (msg.t === 'start' && leads && !playing()) {
      for (const p of list()) if (performance.now() - p.seen > GONE) drop(p);
      start(game, Object.prototype.hasOwnProperty.call(LENGTHS, msg.length) ? msg.length : 'full');
      sound.play('start');
    } else if (msg.t === 'skip' && leads && msg.turn === game.turns && turnSeconds >= SLOW) moveAlong();
    else if (msg.t === 'end' && leads && playing()) finish(game);
    else return;
    if (was === 'play' && game.phase === 'over') sound.play('win');
    refresh();
  }

  function scored() {
    const { points, encore: extra } = game.last;
    if (playing()) sound.play(extra ? 'encore' : points ? 'score' : 'zero');
  }

  function moveAlong() {
    playFor(game);
    scored();
  }

  // Runs once a second. The table waits if every phone is away.
  setInterval(() => {
    const id = current(game);
    if (id && room.leader()) {
      if (game.turns !== seenTurn) { seenTurn = game.turns; turnSeconds = awaySeconds = 0; }
      const away = room.isAway(room.players.get(id));
      turnSeconds++;
      awaySeconds = away ? awaySeconds + 1 : 0;
      if (!away) skipped.delete(id);
      if (awaySeconds >= (skipped.has(id) ? 4 : PATIENCE)) {
        skipped.add(id);
        moveAlong();
        if (!playing()) sound.play('win');
      }
    } else if (!playing()) {
      for (const p of list()) if (performance.now() - p.seen > GONE) drop(p);
    }
    refresh();
  }, 1000);

  // ---- Telling the phones ----

  function tell() {
    const leader = room.leader(), id = current(game);
    const table = game.order.filter((o) => room.players.has(o)).map((o) => ({ name: nameOf(o), color: room.players.get(o).color, total: total(find(game, o).card) }));
    for (const p of list()) {
      const mine = find(game, p.id);
      room.send(p, {
        t: 's', phase: game.phase, round: game.round, length: game.length, turn: game.turns,
        dice: game.dice, hold: game.hold, rolls: game.rolls,
        card: mine.card, wins: mine.wins, color: p.color, name: p.name, table,
        taken: list().filter((o) => o !== p).map((o) => o.color),
        mine: id === p.id, seated: game.order.includes(p.id), who: id && nameOf(id), whoColor: id && room.players.get(id).color,
        slow: !!id && id !== p.id && p === leader && turnSeconds >= SLOW && game.turns === seenTurn,
        winners: game.winners.map(nameOf), won: game.winners.includes(p.id),
        leader: leader && leader.name, leads: p === leader,
      });
    }
  }

  function refresh() {
    draw();
    tell();
  }

  // ---- The screen ----

  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const setHtml = (el, html) => { if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; } };
  const esc = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const and = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

  function draw() {
    $('hall').dataset.mode = game.phase;
    if (game.phase === 'lobby') { drawLobby(); return; }
    drawStage();
    drawDice();
    drawBoard();
  }

  function drawLobby() {
    $('guest-list').textContent = '';
    $('guest-list').append(...list().map((p) => {
      const li = document.createElement('li');
      li.textContent = p.name;
      li.style.background = COLORS[p.color].color;
      li.classList.toggle('away', room.isAway(p));
      return li;
    }));
    const leader = room.leader();
    setText($('lobby-hint'), leader ? `${leader.name}, press Start on your phone when everyone’s in.` : `Up to ${MAX_PLAYERS} can play.`);
  }

  const landed = () => performance.now() >= landsAt;
  function lastTurn() {
    const { last } = game;
    if (!last) return '';
    const what = last.points ? `${nameOf(last.id)} scored ${last.points} in ${box(last.key).name}` : `${nameOf(last.id)} put a zero in ${box(last.key).name}`;
    return `${what}${last.encore ? `, plus ${ENCORE.points} for an encore!` : '.'}`;
  }

  function drawStage() {
    const id = current(game), leader = room.leader();
    if (game.phase === 'over') {
      const names = game.winners.map(nameOf);
      const best = game.winners.length ? total(find(game, game.winners[0]).card) : 0;
      setText($('round'), 'Final scores');
      setText($('over-title'), names.length ? `${and(names)} ${names.length > 1 ? 'share it' : 'wins'} with ${best}!` : 'Nobody scored');
      setText($('over-hint'), leader ? `${leader.name} can start the next game.` : '');
      return;
    }
    setText($('round'), `Round ${game.round} of ${game.length}`);
    setText($('who'), nameOf(id));
    $('who').style.background = colorOf(id);
    const away = room.isAway(room.players.get(id));
    const made = landed() && game.rolls ? madeOf(game.dice) : null;
    const left = ROLLS - game.rolls;
    setText($('say'), !leader ? 'Waiting for a phone to come back.' : away ? 'Waiting for their phone to come back.' : !game.rolls ? 'Your roll!' : !landed() ? '' : made ? `${made.name}!` : left ? 'Keep some, roll the rest.' : 'Pick a box.');
    setText($('left'), !game.rolls ? lastTurn() : `${left} ${left === 1 ? 'roll' : 'rolls'} left`);
    $('dice').className = made && made.key === 'clatter' ? 'clatter' : '';
  }

  // ---- Dice ----

  const slots = Array.from({ length: 5 }, () => {
    const el = document.createElement('div');
    $('dice').append(el);
    return { el, tilt: 0 };
  });

  function drawDice() {
    if (!landed()) return; // the throw is drawing them
    slots.forEach(({ el, tilt }, i) => {
      const kept = game.rolls > 0 && game.hold[i];
      setHtml(el, die(game.dice[i] || 0, kept ? 'kept' : game.rolls ? '' : 'blank'));
      el.style.transform = kept || !game.rolls ? 'none' : `rotate(${tilt}deg)`;
      el.style.color = playing() ? colorOf(current(game)) : '';
    });
  }

  function throwDice() {
    const moving = slots.filter((_, i) => game.rolls === 1 || !game.hold[i]);
    drawDice(); // settles which are kept before the rest move
    landsAt = performance.now() + TUMBLE;
    const turn = game.turns;
    sound.play('roll', moving.length);
    moving.forEach((slot, i) => {
      slot.tilt = Math.random() * 24 - 12;
      const spin = (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 240), side = Math.random() * 30 - 15;
      slot.el.animate([
        { transform: `translate(${side}vh, 60vh) rotate(${slot.tilt - spin}deg)`, easing: 'cubic-bezier(.2,.7,.4,1)' },
        { transform: `translate(${side / 3}vh, -9vh) rotate(${slot.tilt - spin / 3}deg)`, offset: 0.5, easing: 'cubic-bezier(.6,0,.8,.5)' },
        { transform: `translate(0, 1vh) rotate(${slot.tilt - spin / 12}deg)`, offset: 0.78 },
        { transform: `translate(0, -2vh) rotate(${slot.tilt}deg)`, offset: 0.89 },
        { transform: `rotate(${slot.tilt}deg)` },
      ], { duration: TUMBLE - 200 + i * 45, fill: 'backwards' });
    });
    const flicker = setInterval(() => {
      if (landed()) return;
      moving.forEach(({ el }) => setHtml(el, die(1 + Math.floor(Math.random() * 6))));
    }, 80);
    // The faces settle a moment before the dice stop.
    setTimeout(() => { clearInterval(flicker); slots.forEach(({ el }, i) => { if (game.dice[i] && moving.some((m) => m.el === el)) setHtml(el, die(game.dice[i])); }); }, TUMBLE * 0.65);
    setTimeout(() => {
      if (playing() && game.turns === turn && landed()) {
        const made = madeOf(game.dice);
        if (made) sound.play(made.key === 'clatter' ? 'clatter' : 'made');
      }
      if (game.phase !== 'lobby') draw();
    }, TUMBLE + 10);
  }

  // ---- Scores ----

  $('board-head').innerHTML = `<th class="name"></th>${BOXES.map((b) => `<th>${b.face ? die(b.face) : `<span>${b.name}</span>${b.worth ? `<i>${b.worth}</i>` : '<i>any</i>'}`}</th>`).join('')}<th><span>Encore</span><i>${ENCORE.points}</i></th><th><span>Total</span></th>`;

  function drawBoard() {
    const id = current(game), { last } = game;
    const rows = game.phase === 'over' ? ranked(game) : game.order.map((o) => find(game, o));
    $('board').className = rows.length <= 4 ? 'few' : rows.length <= 6 ? 'some' : 'many';
    // The dice get whatever height the scores leave.
    const height = `${78 - rows.length * (rows.length <= 4 ? 9 : rows.length <= 6 ? 5.8 : 4.6)}vh`;
    $('stage').style.height = $('over').style.height = height;
    setHtml($('board-rows'), rows.map((p) => {
      const fresh = (key) => last && last.id === p.id && last.key === key;
      const cells = BOXES.map((b) => (isOpen(p.card, b.key) ? '<td></td>' : `<td class="${fresh(b.key) ? 'fresh' : p.card[b.key] ? '' : 'zero'}">${p.card[b.key]}</td>`)).join('');
      const extra = encore(p.card), away = room.isAway(room.players.get(p.id));
      const lit = p.id === id || game.winners.includes(p.id);
      return `<tr class="${lit ? 'now' : ''}${away ? ' away' : ''}"><th class="name" style="background:${colorOf(p.id)}">${esc(nameOf(p.id))}</th>${cells}<td>${extra || ''}</td><td class="total">${total(p.card)}</td></tr>`;
    }).join(''));
  }

  // ---- Joining ----

  function showCode(code) {
    // In a party, new phones join at the front page. A game on its own has its own page and code.
    const here = new URL(window.party ? '../' : '.', location.href.split(/[?#]/)[0]), site = here.href;
    $('room-code').textContent = code;
    $('room-code-small').textContent = code;
    $('room-url').textContent = site.replace(/^https?:\/\//, '').replace(/\/$/, '');
    for (const [k, v] of new URLSearchParams(location.search)) here.searchParams.set(k, v);
    here.searchParams.set('code', code);
    const qr = qrcode(0, 'M');
    qr.addData(here.href);
    qr.make();
    $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }

  $('hall-logo').innerHTML = logo();
  const toggleSound = () => { $('sound').textContent = sound.toggle() ? 'Sound on' : 'Sound off'; };
  $('sound').addEventListener('click', toggleSound);
  addEventListener('keydown', (e) => { if (e.key && e.key.toLowerCase() === 'm') toggleSound(); });
  // Closing this page ends the game for everyone, so check first.
  addEventListener('beforeunload', (e) => { if (playing()) e.preventDefault(); });

  const stayAwake = () => { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); };
  stayAwake();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) stayAwake(); });
  const page = document.documentElement;
  const full = page.requestFullscreen && page.requestFullscreen(); // older browsers return no promise
  if (full) full.catch(() => {});
  refresh();
}
