// The TV: calls the numbers, checks the cards, and shows how everyone's doing.
import qrcode from '../../vendor/qrcode.mjs';
import { LETTERS, MAX_PLAYERS, PATTERNS, addPlayer, callNext, claim, createGame, daub, find, finish, letterOf, removePlayer, start, toGo, winningCells } from './rules.js?v=4';
import { hostRoom } from './net.js?v=4';
import { INKS, ball, cardHtml, logo, patternIcon, plainBall } from './art.js?v=4';
import { createSound } from './sound.js?v=4';

const $ = (id) => document.getElementById(id);
const GONE = 20000; // away this long between games and your place is freed
const FIRST_BALL = 6000; // ms from Start to the first call
const SHARE = 6000; // ms after a bingo for anyone else to claim one on the same ball
const SPOTLIGHT = 2800; // ms a card spends in the middle of the screen when it gets to one to go
const PACES = { slow: 10000, normal: 7000, fast: 4000 };

export function startHost() {
  const game = createGame();
  let advanced = false, pace = PACES.normal, paused = false, left = 0, lastTick = performance.now(), lastCard = 0;
  const near = new Set(); // players already announced as one square away
  let spotlit = [], spotlightTimer = null; // whose cards are waiting for the spotlight
  const sound = createSound();

  const room = hostRoom(MAX_PLAYERS, {
    code: showCode,
    trouble(on) { $('trouble').hidden = !on; },
    join(player, returning) {
      if (!find(game, player.id)) {
        addPlayer(game, player.id);
        player.newSince = game.phase === 'over' ? game.round : null;
      }
      if (player.ink === undefined) player.ink = freeInk();
      if (!returning) sound.play('join');
      refresh();
    },
    message: onMessage,
  });
  const list = () => Array.from(room.players.values());
  const nameOf = (id) => room.players.get(id).name;
  const running = () => game.phase === 'play' || game.phase === 'check';

  function freeInk() {
    const used = list().map((p) => p.ink);
    const free = INKS.findIndex((_, i) => !used.includes(i));
    return free < 0 ? list().length % INKS.length : free;
  }

  function drop(player) {
    room.remove(player);
    removePlayer(game, player.id);
    near.delete(player.id);
    if (game.players.length) return;
    game.phase = 'lobby';
    paused = false;
    sound.party(false);
  }

  function onMessage(player, msg) {
    const leads = player === room.leader();
    if (msg.t === 'leave') drop(player);
    else if (msg.t === 'ink') { if (INKS[msg.ink] && !running()) player.ink = msg.ink; }
    else if (msg.t === 'daub') {
      if (!daub(game, player.id, msg.cell)) return;
      if (toGo(game, find(game, player.id)) === 1 && !near.has(player.id)) {
        near.add(player.id);
        spotlight(player.id);
      }
    } else if (msg.t === 'bingo') {
      const first = game.phase === 'play';
      if (!claim(game, player.id)) return;
      if (first) {
        left = SHARE;
        paused = false;
        sound.party(true, sound.say('bingo', 0.3));
      }
      sound.play('bingo');
    } else if (msg.t === 'start' && leads && !running()) startGame(msg);
    else if (msg.t === 'pause' && leads && game.phase === 'play') paused = !!msg.on;
    else if (msg.t === 'end' && leads && game.phase === 'play') { paused = false; finish(game); }
    else return;
    refresh();
  }

  function startGame(msg) {
    for (const p of list()) if (performance.now() - p.seen > GONE) drop(p);
    pace = Object.prototype.hasOwnProperty.call(PACES, msg.pace) ? PACES[msg.pace] : PACES.normal;
    start(game, Object.prototype.hasOwnProperty.call(PATTERNS, msg.pattern) ? msg.pattern : 'line');
    near.clear();
    spotlit = [];
    advanced = msg.level === 'advanced';
    sound.party(false);
    paused = false;
    left = FIRST_BALL;
    sound.play('start');
    sound.say(game.pattern, 0.5);
  }

  // The clock stops while the game is paused or every phone is away.
  setInterval(() => {
    const now = performance.now(), passed = Math.min(now - lastTick, 1000);
    lastTick = now;
    if (!running() || paused || !room.leader()) return;
    left -= passed;
    if (game.phase === 'check') drawShout();
    if (left > 0) return;
    if (game.phase === 'check') {
      finish(game);
    } else {
      const n = callNext(game);
      if (n === null) return;
      left = pace;
      sound.play('ball', n);
      sound.say(n, 0.25);
    }
    refresh();
  }, 200);

  setInterval(() => {
    if (!running()) for (const p of list()) if (performance.now() - p.seen > GONE) drop(p);
    refresh();
  }, 1000);

  // ---- Telling the phones ----

  function tell() {
    const leader = room.leader();
    for (const p of list()) {
      const mine = find(game, p.id);
      room.send(p, {
        t: 's', phase: game.phase, round: game.round, pattern: game.pattern, called: game.called, paused, advanced,
        isNew: game.phase === 'over' && p.newSince === game.round,
        out: game.phase === 'play' && !game.pot.length,
        card: mine.card, marks: mine.marks, togo: toGo(game, mine), wins: mine.wins, ink: p.ink, name: p.name,
        won: game.phase === 'over' && game.winners.includes(p.id) ? winningCells(game, mine) : [],
        winners: game.winners.map(nameOf), claimed: game.winners.includes(p.id),
        count: list().length, leader: leader && leader.name, leads: p === leader,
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
  const and = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
  const inkOf = (id) => INKS[room.players.get(id).ink].color;

  // Text whose letters can hop one after another.
  function setHopping(el, text) {
    if (el.dataset.text === text) return;
    el.dataset.text = text;
    el.setAttribute('aria-label', text);
    el.textContent = '';
    let i = 0;
    text.split(' ').forEach((word, w) => {
      if (w) el.append(' ');
      const whole = document.createElement('span');
      for (const letter of Array.from(word)) {
        const one = document.createElement('i');
        one.textContent = letter;
        one.style.animationDelay = `${(i++ * 0.06).toFixed(2)}s`;
        whole.append(one);
      }
      el.append(whole);
    });
  }

  // Puts a card that just got to one to go in the middle of the screen for a moment.
  // Cards that get there together share it, up to three at a time.
  function spotlight(id) {
    spotlit.push(id);
    if (!spotlightTimer) spotlightTimer = setTimeout(nextSpotlight, 150);
  }
  function nextSpotlight() {
    const now = spotlit.splice(0, 3).filter((id) => find(game, id));
    const show = now.length > 0 && game.phase === 'play';
    $('spotlight').className = show ? `on${now.length > 1 ? ' several' : ''}` : '';
    if (!show) { spotlit = []; spotlightTimer = null; return; }
    setText($('spotlight').children[0], `${and(now.map(nameOf))} ${now.length > 1 ? 'each need' : 'needs'} one more!`);
    $('spotlight').children[1].innerHTML = now.map((p) => find(game, p)).map((p) => `<div class="card" style="--ink-color:${inkOf(p.id)}">${cardHtml(p.card, p.marks, [])}</div>`).join('');
    sound.play('close');
    const quiet = Math.max(0.3, sound.busy()); // lets the number finish, and stays clear of the next one
    if (left > (quiet + 2.8) * 1000) sound.say('near', quiet);
    spotlightTimer = setTimeout(nextSpotlight, SPOTLIGHT);
  }

  function draw() {
    $('hall').dataset.mode = running() ? 'play' : game.phase;
    $('hall').dataset.party = game.winners.length && game.phase !== 'lobby' ? 'on' : 'off';
    $('play').className = advanced ? 'advanced' : '';
    if (game.phase !== 'play') $('spotlight').className = '';
    if (game.phase === 'lobby') { drawLobby(); return; }
    if (game.phase === 'over') { drawOver(); return; }
    setHtml($('goal'), `${patternIcon(game.pattern)}<span>To win: ${PATTERNS[game.pattern].name}</span>`);
    drawBalls();
    if (advanced) drawTiles();
    else { drawBoard(); drawMinis(); }
    drawShout();
  }

  function drawLobby() {
    const people = list();
    $('guest-list').textContent = '';
    $('guest-list').append(...people.map((p) => {
      const li = document.createElement('li');
      li.textContent = p.name;
      li.style.borderColor = INKS[p.ink].color;
      li.classList.toggle('away', room.isAway(p));
      return li;
    }));
    const leader = room.leader();
    setText($('lobby-hint'), leader ? `${leader.name}, press Start on your phone when everyone’s in.` : `Up to ${MAX_PLAYERS} can play.`);
  }

  function drawBalls() {
    const { called } = game, n = called[called.length - 1];
    setHtml($('now'), n ? ball(n) : '<p>Get your thumbs ready</p>');
    setHtml($('recent'), called.slice(advanced ? -2 : -5, -1).reverse().map(ball).join(''));
  }

  $('board').innerHTML = Array.from(LETTERS).map((letter, r) => `<div class="row"><b class="letter ball-${letter}">${letter}</b>${
    Array.from({ length: 15 }, (_, i) => `<span>${r * 15 + i + 1}</span>`).join('')}</div>`).join('');
  const lights = Array.from($('board').querySelectorAll('span'));
  function drawBoard() {
    const last = game.called[game.called.length - 1];
    lights.forEach((el, i) => {
      const want = i + 1 === last ? 'lit last' : game.called.includes(i + 1) ? 'lit' : '';
      if (el.className !== want) el.className = want;
    });
  }

  const miniEls = new Map();
  function drawMinis() {
    const n = game.players.length;
    $('minis').className = n <= 4 ? 'few' : n <= 6 ? 'some six' : n <= 8 ? 'some' : 'many';
    for (const [id, el] of miniEls) if (!find(game, id)) { el.remove(); miniEls.delete(id); }
    for (const p of game.players) {
      let el = miniEls.get(p.id);
      if (!el) {
        el = document.createElement('div');
        el.innerHTML = `<div class="dots">${'<i></i>'.repeat(25)}</div><div class="who"><b></b><p></p></div>`;
        miniEls.set(p.id, el);
        $('minis').append(el);
      }
      const { words, state } = standing(p);
      el.className = `mini${state}`;
      el.style.setProperty('--ink-color', inkOf(p.id));
      Array.from(el.firstChild.children).forEach((dot, i) => { dot.className = p.marks.includes(i) ? 'on' : ''; });
      setText(el.lastChild.children[0], nameOf(p.id));
      setText(el.lastChild.children[1], words);
    }
  }

  // Advanced: with no number board, everyone's whole card fits on the screen.
  const tileEls = new Map();
  function drawTiles() {
    const box = $('tiles'), n = game.players.length;
    for (const [id, el] of tileEls) if (!find(game, id)) { el.remove(); tileEls.delete(id); }
    for (const p of game.players) {
      let el = tileEls.get(p.id);
      if (!el) {
        el = document.createElement('div');
        el.innerHTML = '<div class="who"><b></b><p></p></div><div class="card"></div>';
        tileEls.set(p.id, el);
        box.append(el);
      }
      const { words, state } = standing(p), [who, card] = Array.from(el.children);
      el.className = `tile${state}`;
      el.style.setProperty('--ink-color', inkOf(p.id));
      setText(who.children[0], nameOf(p.id));
      setText(who.children[1], words);
      setHtml(card, cardHtml(p.card, [], []));
      Array.from(card.children).slice(5).forEach((cell, i) => cell.classList.toggle('on', p.marks.includes(i)));
    }
    // As big as they'll go: a tile is about 5.8 squares wide and 7.4 tall with its name.
    let size = 0;
    for (let across = 1; across <= n; across++) {
      size = Math.max(size, Math.min(box.clientWidth / across / 5.8, box.clientHeight / Math.ceil(n / across) / 7.4));
    }
    box.style.fontSize = `${Math.floor(size)}px`;
  }

  function standing(p) {
    const away = room.isAway(room.players.get(p.id)), togo = toGo(game, p), bingo = game.winners.includes(p.id);
    return {
      // Someone with a full pattern they haven't claimed gets no help from the TV.
      words: bingo ? 'Bingo!' : away ? 'Away' : `${Math.max(togo, 1)} to go`,
      state: `${away ? ' away' : ''}${bingo ? ' bingo' : togo <= 1 ? ' near' : ''}`,
    };
  }

  function drawShout() {
    const out = game.phase === 'play' && !game.pot.length && left <= 0;
    const waiting = game.phase === 'play' && !room.leader();
    $('shout').className = game.phase === 'check' || paused || out || waiting ? 'on' : '';
    if (game.phase === 'check') {
      setHopping($('shout-title'), `${and(game.winners.map(nameOf))} ${game.winners.length > 1 ? 'have' : 'has'} bingo!`);
      setText($('shout-text'), game.players.length > game.winners.length ? `Anyone else? ${Math.max(1, Math.ceil(left / 1000))}` : '');
    } else if (paused) {
      setHopping($('shout-title'), 'Paused');
      setText($('shout-text'), room.leader() ? `${room.leader().name} can carry on from their phone.` : '');
    } else if (waiting) {
      setHopping($('shout-title'), 'Waiting for a phone');
      setText($('shout-text'), 'The calling starts again when someone’s back.');
    } else if (out) {
      setHopping($('shout-title'), 'That’s all 75');
      setText($('shout-text'), 'Every number is out, so check your cards.');
    }
  }

  function drawOver() {
    const winners = game.winners.map((id) => find(game, id));
    const shown = winners.slice(0, 4);
    $('winning-cards').className = shown.length > 1 ? 'several' : '';
    if (shown.length || lastCard !== game.round) {
      setHtml($('winning-cards'), shown.map((p) => `<div class="card" style="--ink-color:${inkOf(p.id)}">${cardHtml(p.card, p.marks, winningCells(game, p))}</div>`).join(''));
      lastCard = game.round;
    }
    $('over').classList.toggle('nobody', !winners.length);
    setHopping($('over-title'), winners.length ? `${and(winners.map((p) => nameOf(p.id)))} ${winners.length > 1 ? 'share it!' : 'wins!'}` : 'No winner this time');
    const n = game.called.length;
    setText($('over-text'), n ? `${PATTERNS[game.pattern].name}, after ${n} ${n === 1 ? 'ball' : 'balls'}.` : 'The game ended before the first ball.');
    const ranked = game.players.slice().sort((a, b) => b.wins - a.wins);
    setHtml($('scores'), ranked.map(() => '<li><b></b><span></span></li>').join(''));
    $('scores').className = ranked.length > 6 ? 'two' : '';
    ranked.forEach((p, i) => {
      const [name, wins] = Array.from($('scores').children[i].children);
      setText(name, nameOf(p.id));
      setText(wins, `${p.wins} ${p.wins === 1 ? 'win' : 'wins'}`);
    });
    const leader = room.leader();
    setText($('over-hint'), leader ? `${leader.name} can start the next game.` : '');
  }

  // ---- Joining ----

  function showCode(code) {
    // In a party, new phones join at the front page. A game on its own has its own page and code.
    const here = new URL(window.party ? '../' : '.', location.href.split(/[?#]/)[0]), site = here.href;
    $('room-code').innerHTML = Array.from(code).map((d, i) => plainBall(d, LETTERS[i])).join('');
    $('room-code').setAttribute('aria-label', code);
    $('room-code-small').textContent = code;
    $('room-code-over').textContent = code;
    for (const id of ['room-url', 'room-url-over']) $(id).textContent = site.replace(/^https?:\/\//, '').replace(/\/$/, '');
    for (const [k, v] of new URLSearchParams(location.search)) here.searchParams.set(k, v);
    here.searchParams.set('code', code);
    const qr = qrcode(0, 'M');
    qr.addData(here.href);
    qr.make();
    for (const id of ['qr', 'qr-small']) $(id).innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }

  $('hall-logo').innerHTML = logo();

  // The party: turning rays behind everything, and paper and balls falling in front.
  $('rays').innerHTML = `<svg viewBox="-50 -50 100 100">${Array.from({ length: 10 }, (_, i) => `<path d="M0 0L-8.8-54H8.8z" transform="rotate(${i * 36})"/>`).join('')}</svg>`;
  $('confetti').innerHTML = Array.from({ length: 44 }, (_, i) => {
    const at = `left:${(i * 61.8) % 100}%;animation-duration:${3.4 + ((i * 7) % 10) / 4}s;animation-delay:-${((i * 13) % 24) / 4}s`;
    return i % 11 === 0 ? `<div class="drop" style="${at}">${plainBall(LETTERS[i / 11 + 1], LETTERS[i / 11 + 1])}</div>` : `<i class="ball-${LETTERS[i % 5]}" style="${at}"></i>`;
  }).join('');
  const toggleSound = () => { $('sound').textContent = sound.toggle() ? 'Sound on' : 'Sound off'; };
  $('sound').addEventListener('click', toggleSound);
  addEventListener('keydown', (e) => { if (e.key && e.key.toLowerCase() === 'm') toggleSound(); });
  // Closing this page ends the game for everyone, so check first.
  addEventListener('beforeunload', (e) => { if (running()) e.preventDefault(); });

  const stayAwake = () => { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); };
  stayAwake();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) stayAwake(); });
  const page = document.documentElement;
  const full = page.requestFullscreen && page.requestFullscreen(); // older browsers return no promise
  if (full) full.catch(() => {});
  refresh();
}
