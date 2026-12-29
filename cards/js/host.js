// The TV: holds the game, shows the table, and deals each phone its own view.
import qrcode from '../../vendor/qrcode.mjs';
import { MAX_PLAYERS, MIN_PLAYERS, TARGETS, act, addPlayer, autoMove, createGame, current, deal, find, isOver, removePlayer, viewFor } from './rules.js?v=7';
import { hostRoom } from './net.js?v=7';
import { cardBack, cardFace, cardName } from './art.js?v=7';
import { createSound } from './sound.js?v=7';

const $ = (id) => document.getElementById(id);
const CATCH_GRACE = 1500; // ms to call your last card before others are offered the catch
const AWAY_WAIT = 15000, AWAY_AGAIN = 3000; // how long the table waits for an absent player
const GONE = 20000; // away this long between rounds and you're not dealt in

export function startHost() {
  let game = null, say = '', turnNo = 0, turnSince = 0, catchSince = 0;
  const absent = new Set(); // players whose turns are being taken for them
  const names = new Map(); // outlives the player, for news about someone who left
  const sound = createSound();

  const room = hostRoom(MAX_PLAYERS, {
    code: showCode,
    trouble(on) { $('trouble').hidden = !on; },
    join(player, returning) {
      names.set(player.id, player.name);
      absent.delete(player.id);
      if (!returning) sound.play('join');
      refresh();
    },
    message: onMessage,
  });
  const nameOf = (id) => names.get(id);
  const list = () => [...room.players.values()];
  const waiting = () => (game ? list().filter((p) => !find(game, p.id)) : []);

  function onMessage(player, msg) {
    absent.delete(player.id);
    if (msg.t === 'leave') {
      room.remove(player);
      if (game) {
        report(removePlayer(game, player.id));
        turnNo++;
        if (game.players.length < MIN_PLAYERS) endGame();
      }
      refresh();
      return;
    }
    if (msg.t === 'start' && player === room.leader() && (!game || isOver(game))) {
      startRound(TARGETS.includes(msg.target) ? msg.target : TARGETS[0]);
      return;
    }
    if (msg.t !== 'move' || !game || !msg.move || typeof msg.move !== 'object') return;
    // A move made for an earlier turn, such as a double tap, is ignored.
    const anytime = msg.move.do === 'call' || msg.move.do === 'catch';
    if (!anytime && msg.turnNo !== turnNo) return;
    if (msg.move.do === 'catch' && !catchOpen()) return;
    doMove(player.id, msg.move);
  }

  function doMove(id, move) {
    const events = act(game, id, move);
    if (!events) return;
    if (move.do !== 'call' && move.do !== 'catch') {
      turnNo++;
      turnSince = performance.now();
    }
    report(events);
    refresh();
  }

  function startRound(target) {
    if (list().filter((p) => !room.isAway(p)).length < MIN_PLAYERS) return;
    for (const p of list()) {
      if (performance.now() - p.seen < GONE) continue;
      room.remove(p);
      if (game) removePlayer(game, p.id);
    }
    if (!game || game.phase === 'gameOver') game = createGame(list().map((p) => p.id), { target });
    else for (const p of waiting()) addPlayer(game, p.id);
    if (game.players.length < MIN_PLAYERS) { endGame(); refresh(); return; }
    turnNo++;
    turnSince = performance.now();
    const events = deal(game);
    report(events);
    refresh();
  }

  function endGame() {
    game = null;
    say = '';
  }

  const catchOpen = () => game && game.catchable !== null && performance.now() - catchSince > CATCH_GRACE;

  // ---- News ----

  function report(events) {
    const news = [];
    for (const ev of events) {
      const name = nameOf(ev.id);
      const drawn = `${ev.n === 1 ? 'a card' : `${ev.n} cards`}`;
      if (ev.e === 'play') news.push(`${name} played ${cardName(ev.card)}${ev.card.color ? '' : ` and chose ${ev.color}`}`);
      if (ev.e === 'draw') news.push(ev.n ? `${name} draws ${drawn}` : `No cards left for ${name} to draw`);
      if (ev.e === 'skip') news.push(news.length && news[news.length - 1].startsWith(`${name} draws`) ? `${news.pop()} and misses a turn` : `${name} misses a turn`);
      if (ev.e === 'reverse') news.push(game.players.length > 2 ? 'Play goes the other way' : '');
      if (ev.e === 'keep') news.push(`${name} kept the card`);
      if (ev.e === 'color') news.push(`${name} chose ${ev.color}`);
      if (ev.e === 'call') news.push(`${name}: “Last card!”`);
      if (ev.e === 'catch') news.push(`${name} caught ${nameOf(ev.caught)} not calling their last card`);
      if (ev.e === 'challenge') news.push(ev.guilty ? `${nameOf(ev.by)} was bluffing` : `${nameOf(ev.by)} wasn’t bluffing`);
      if (ev.e === 'deal') news.push(`First card: ${cardName(ev.card)}`);
      if (ev.e === 'leave') news.push(`${name} left`);
      if (ev.e === 'play') catchSince = performance.now();
      sound.play(ev.e, ev.n);
    }
    say = `${news.filter(Boolean).join('. ')}.`.replace(/([”.])\.$/, '$1');
    animate(events);
  }

  // ---- Telling the phones ----

  function tell() {
    const leader = room.leader();
    const people = {};
    for (const p of list()) people[p.id] = p.name;
    for (const p of list()) {
      const view = game && viewFor(game, p.id);
      if (view && !catchOpen() && view.catchable !== p.id) view.catchable = null;
      room.send(p, {
        t: 's', turnNo, say, names: people, game: view,
        leader: leader && { id: leader.id, name: leader.name }, enough: list().length >= MIN_PLAYERS,
      });
    }
  }

  function refresh() {
    draw();
    tell();
  }

  setInterval(() => {
    // Forget anyone who wandered off before the game started.
    if (!game) for (const p of list()) if (performance.now() - p.seen > GONE) room.remove(p);
    if (game && !isOver(game) && room.leader()) {
      const { id } = current(game), player = room.players.get(id);
      const wait = absent.has(id) ? AWAY_AGAIN : AWAY_WAIT;
      if (room.isAway(player) && performance.now() - turnSince > wait) {
        absent.add(id);
        doMove(id, autoMove(game));
        return;
      }
    }
    refresh();
  }, 1000);

  // ---- The table ----

  const seatEls = new Map();
  let hiddenCard = null;

  function draw() {
    const mode = !game ? 'lobby' : isOver(game) ? 'over' : 'play';
    $('table').dataset.mode = mode;
    if (mode === 'lobby') { drawLobby(); return; }
    drawSeats();
    drawPile();
    $('table').dataset.color = game.color || '';
    setText($('say'), say);
    $('ring').classList.toggle('reversed', game.dir < 0);
    const late = waiting().map((p) => p.name);
    setText($('waiting'), late.length ? `. Next round: ${late.join(', ')}` : '');
    if (mode === 'over') drawScores();
  }

  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const setHtml = (el, html) => { if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; } };

  function drawLobby() {
    delete $('table').dataset.color;
    const people = list();
    $('guest-list').textContent = '';
    $('guest-list').append(...people.map((p) => {
      const li = document.createElement('li');
      li.textContent = p.name;
      li.classList.toggle('away', room.isAway(p));
      return li;
    }));
    const leader = room.leader();
    setText($('lobby-hint'), !leader ? `${MIN_PLAYERS} to ${MAX_PLAYERS} can play.`
      : people.length < MIN_PLAYERS ? `${leader.name} is here. One more to start.`
        : `${leader.name}, press Deal on your phone when everyone’s in.`);
  }

  function drawSeats() {
    const n = game.players.length;
    $('seats').classList.toggle('many', n > 6);
    for (const [id, el] of seatEls) if (!find(game, id)) { el.remove(); seatEls.delete(id); }
    game.players.forEach((p, i) => {
      let el = seatEls.get(p.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'seat';
        el.innerHTML = '<div class="fan"></div><div class="plate"><b></b><span class="count"></span></div><p class="tag"></p>';
        $('seats').append(el);
        seatEls.set(p.id, el);
      }
      // Clockwise from the bottom, so "next" is always the neighbor on the left hand.
      const angle = Math.PI / 2 + (i * 2 * Math.PI) / n;
      el.style.left = `${50 + 40 * Math.cos(angle)}%`;
      el.style.top = `${50 + 39 * Math.sin(angle)}%`;
      const player = room.players.get(p.id);
      const away = !player || room.isAway(player);
      const turn = !isOver(game) && current(game) === p;
      el.classList.toggle('turn', turn);
      el.classList.toggle('away', away);
      const [fan, plate, tag] = el.children;
      setText(plate.children[0], nameOf(p.id));
      setText(plate.children[1], String(p.hand.length));
      setHtml(fan, cardBack().repeat(Math.min(p.hand.length, 10)));
      setText(tag, away ? 'Away' : p.hand.length === 1 && p.called ? 'Last card!' : game.target && game.round > 1 ? `${p.score} points` : '');
      el.classList.toggle('last', !away && p.hand.length === 1 && p.called);
    });
  }

  function drawPile() {
    const recent = game.pile.slice(-4);
    setHtml($('pile'), recent.map((card, i) => {
      const turn = ((card.id * 47) % 25) - 12;
      const top = i === recent.length - 1;
      return `<div style="transform:rotate(${turn}deg)"${top && card.id === hiddenCard ? ' class="landing"' : ''}>${cardFace(card, top ? game.color : undefined)}</div>`;
    }).join(''));
    setHtml($('deck'), cardBack().repeat(Math.min(3, game.deck.length)));
  }

  function drawScores() {
    const over = game.phase === 'gameOver';
    const winner = nameOf(game.winner);
    setText($('over-title'), over ? `${winner} wins!` : `${winner} takes round ${game.round}`);
    setText($('over-points'), `${game.gained} points from the cards left in everyone’s hands.`);
    const ranked = [...game.players].sort((a, b) => b.score - a.score);
    setHtml($('scores'), ranked.map(() => '<li><b></b><span></span></li>').join(''));
    ranked.forEach((p, i) => {
      const [name, score] = $('scores').children[i].children;
      setText(name, nameOf(p.id));
      setText(score, String(p.score));
    });
    const leader = room.leader() && room.leader().name;
    setText($('over-hint'), !leader ? '' : over ? `${leader} can start a new game.` : `First to ${game.target} wins. ${leader}, deal the next round.`);
  }

  // ---- Cards in flight ----

  function fly(html, from, to, { delay = 0, spin = 0 } = {}, landed = () => {}) {
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = 'flying';
    el.innerHTML = html;
    $('play').append(el);
    const w = el.offsetWidth, h = el.offsetHeight;
    const at = (r, scale, turn) => `translate(${r.left + r.width / 2 - w / 2}px, ${r.top + r.height / 2 - h / 2}px) scale(${scale}) rotate(${turn}deg)`;
    const seat = (node) => (node.classList.contains('seat') ? 0.35 : 1);
    const flight = el.animate(
      [{ transform: at(a, seat(from), 0) }, { transform: at(b, seat(to), spin) }],
      { duration: 340, delay, easing: 'cubic-bezier(.3,.1,.2,1)', fill: 'both' },
    );
    flight.onfinish = flight.oncancel = () => { el.remove(); landed(); };
  }

  function animate(events) {
    if (!game || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let delay = 0;
    for (const ev of events) {
      const seat = seatEls.get(ev.id);
      if (ev.e === 'play' && seat) {
        hiddenCard = ev.card.id;
        const spin = ((ev.card.id * 47) % 25) - 12;
        fly(cardFace(ev.card), seat, $('pile'), { spin }, () => {
          if (hiddenCard === ev.card.id) hiddenCard = null;
          if (game) drawPile();
        });
        delay = 380;
      }
      if (ev.e === 'draw' && seat) {
        for (let i = 0; i < ev.n; i++) fly(cardBack(), $('deck'), seat, { delay: delay + i * 110 });
      }
    }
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

  $('ring').innerHTML = `<circle r="46"/>${[0, 90, 180, 270].map((a) => `<g transform="rotate(${a} 0 0) translate(0 -46)"><path d="M-3-4 3 0-3 4"/></g>`).join('')}`;

  const toggleSound = () => { $('sound').textContent = sound.toggle() ? 'Sound on' : 'Sound off'; };
  $('sound').addEventListener('click', toggleSound);
  addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'm') toggleSound(); });
  // Closing the table ends the game for everyone, so check first.
  addEventListener('beforeunload', (e) => { if (game && game.phase !== 'gameOver') e.preventDefault(); });

  const stayAwake = () => { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); };
  stayAwake();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) stayAwake(); });
  const page = document.documentElement;
  const full = page.requestFullscreen && page.requestFullscreen(); // older browsers return no promise
  if (full) full.catch(() => {});
  refresh();
}
