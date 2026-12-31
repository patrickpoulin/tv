// The TV: gathers the party, offers the games, and runs the one that's picked in a frame.
// Must run in the old Chrome built into Samsung TVs, back to version 69:
// no ?. or ??, .at(), replaceChildren() or Object.fromEntries().
import qrcode from '../vendor/qrcode.mjs';
import { GAMES, MAX_PARTY, chooseSeats, colorOf, fit, gameOf, pickColor } from './games.js?v=5';
import { hostParty } from './net.js?v=5';
import { tvWire } from './wire.js?v=5';

const $ = (id) => document.getElementById(id);
const FORGET = 300000; // away this long and your place in the party goes

export function startTv(show) {
  let stage = 'gather', code = '', game = null; // game: { key, n, ready, frame }
  const remembered = (() => { try { return sessionStorage.partyCode; } catch (err) { return ''; } })();

  const room = hostParty(MAX_PARTY, /^\d{4}$/.test(remembered || '') ? remembered : '', {
    code: showCode,
    trouble(on) { $('trouble').hidden = !on; },
    join(player, returning) {
      const others = list().filter((p) => p !== player);
      if (!returning) player.plays = 0;
      player.color = pickColor(player.wanted, others.map((p) => p.color));
      // Someone who chose to leave the game stays out of it until they ask to go back.
      if (game && !player.seated && !player.left && seatsFree()) seat(player);
      refresh();
    },
    gone(player) { wire.drop(player); refresh(); },
    message: onMessage,
  });
  const wire = tvWire(room.send, () => { if (game) { game.ready = true; refresh(); } });
  const list = () => Array.from(room.players.values());
  const present = () => list().filter((p) => !room.isAway(p));

  // ---- Seats ----

  const seatsFree = () => list().filter((p) => p.seated).length < gameOf(game.key).max;
  function seat(player) {
    player.seated = true;
    player.left = false;
    if (player.lastGame !== game.n) player.plays++;
    player.lastGame = game.n;
  }

  // ---- Stages ----

  function onMessage(player, msg) {
    if (msg.p) { if (player.seated) wire.receive(player, msg); return; }
    if (msg.t === 'pick-stage' && stage === 'gather' && player === room.leader()) goTo('pick');
    else if (msg.t === 'play' && stage === 'pick') launch(msg.game);
    else if (msg.t === 'change' && game && msg.n === game.n) endGame();
    else if (msg.t === 'out' && game) { player.seated = false; player.left = true; }
    else if (msg.t === 'in' && game && seatsFree()) seat(player);
    else if (msg.t === 'leave') { wire.drop(player); room.remove(player); }
    else return;
    refresh();
  }

  function goTo(next) {
    stage = next;
    show(next);
    refresh();
    if (next === 'pick') { lineUp(); focusGame(); }
    if (next === 'gather') $('to-pick').focus();
  }

  function launch(key) {
    const picked = gameOf(key), here = present();
    if (!picked || !fit(picked, here.length).ok) return;
    $('notice').textContent = '';
    const n = Date.now(), frame = document.createElement('iframe'), seats = chooseSeats(here, picked.max);
    game = { key, n, ready: false, frame };
    wire.start(n);
    for (const p of list()) { p.seated = p.left = false; if (seats.includes(p.id)) seat(p); }
    window.partyShell = () => ({
      tv: true, code, Peer: wire.Peer,
      leads: (conn) => !!conn && conn.player === room.leader(),
      exit() { endGame(); $('notice').textContent = `This TV’s browser can’t run ${picked.name}. Try a computer connected to the TV.`; },
    });
    frame.title = picked.name;
    frame.allow = 'autoplay; fullscreen; screen-wake-lock';
    frame.src = `${key}/?v=${picked.v}`;
    frame.onload = () => frame.contentWindow.focus(); // so the remote's keys reach the game
    $('stage').textContent = '';
    $('stage').append(frame);
    stage = 'game';
    show('stage');
    // So Back on the remote returns to the games instead of leaving the party.
    history.pushState({ game: n }, '');
    refresh();
  }

  function endGame(alreadyBack) {
    if (!game) return;
    const { key, frame } = game;
    game = null;
    wire.stop();
    frame.remove();
    for (const p of list()) p.seated = p.left = false;
    if (!alreadyBack) history.back();
    goTo('pick');
    const card = document.querySelector(`[data-game="${key}"]`);
    if (card) card.focus({ preventScroll: true });
  }
  addEventListener('popstate', () => endGame(true));

  setInterval(() => {
    for (const p of list()) if (performance.now() - p.seen > FORGET) room.remove(p);
    refresh();
  }, 1000);

  // ---- Telling the phones ----

  function refresh() {
    draw();
    const leader = room.leader(), size = present().length;
    const people = list().map((p) => ({ id: p.id, name: p.name, color: p.color, away: room.isAway(p) }));
    for (const p of list()) {
      room.send(p, {
        t: 's', stage, people, size, code, you: p.id, leads: p === leader, leader: leader && leader.name,
        game: game && { key: game.key, n: game.n, ready: game.ready, seated: !!p.seated, left: !!p.left, free: seatsFree() },
      });
    }
  }

  // ---- The screen ----

  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  function drawPeople(el) {
    const key = JSON.stringify(list().map((p) => [p.name, p.color, room.isAway(p)]));
    if (el.dataset.key === key) return;
    const known = el.children.length;
    el.dataset.key = key;
    el.textContent = '';
    el.append(...list().map((p, i) => {
      const li = document.createElement('li'), look = colorOf(p.color);
      li.textContent = p.name;
      li.style.background = look.color;
      li.style.color = look.ink;
      li.className = `${room.isAway(p) ? 'away' : ''}${i >= known ? ' new' : ''}`;
      return li;
    }));
  }

  function draw() {
    if (stage === 'game') return;
    const leader = room.leader(), size = present().length;
    drawPeople($('people'));
    drawPeople($('people-small'));
    $('people').dataset.many = String(list().length > 6);
    setText($('gather-title'), size ? `${size} ${size === 1 ? 'player' : 'players'} in` : 'Who’s playing?');
    setText($('gather-hint'), leader ? `${leader.name}, tap Pick a game on your phone when everyone’s in.` : `Up to ${MAX_PARTY} can join. Everyone joins once, then you pick what to play.`);
    $('to-pick').disabled = !size;
    for (const g of GAMES) {
      const card = document.querySelector(`[data-game="${g.key}"]`), { ok, note } = fit(g, size);
      setText(card.querySelector('.fit'), note);
      card.classList.toggle('no', !ok);
      card.setAttribute('aria-disabled', String(!ok));
    }
  }

  function showCode(now) {
    code = now;
    try { sessionStorage.partyCode = code; } catch (err) { /* storage blocked */ }
    const here = new URL('.', location.href.split(/[?#]/)[0]), link = new URL(here);
    $('party-code').textContent = $('party-code-small').textContent = code;
    $('party-url').textContent = $('party-url-small').textContent = here.href.replace(/^https?:\/\//, '').replace(/\/$/, '');
    for (const [k, v] of new URLSearchParams(location.search)) if (k !== 'tv') link.searchParams.set(k, v);
    link.searchParams.set('code', code);
    const qr = qrcode(0, 'M');
    qr.addData(link.href);
    qr.make();
    $('party-qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    refresh();
  }

  // Two full rows whatever the number of games: with an odd one, the bottom row's are wider.
  const top = Math.ceil(GAMES.length / 2), bottom = GAMES.length - top;
  $('games').style.gridTemplateColumns = `repeat(${top * bottom}, 1fr)`;
  $('games').append(...GAMES.map((g, i) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'game';
    card.dataset.game = g.key;
    card.style.gridColumn = `span ${i < top ? bottom : top}`;
    card.innerHTML = `<span class="poster"><img src="${g.key}/poster.webp" srcset="${g.key}/poster-small.webp 1200w, ${g.key}/poster.webp 2000w" sizes="100vw" alt="${g.alt}"><b>${g.name}</b></span>
      <span class="about"><span><span class="fit"></span><span class="words">${g.about}</span></span></span>`;
    card.addEventListener('click', () => { bigAndLoud(); launch(g.key); });
    return card;
  }));

  // Keep the words under every poster the same height, however they wrap, so the
  // posters and their borders line up. In script because older TVs have no subgrid.
  const about = Array.from(document.querySelectorAll('.about'));
  function lineUp() {
    about.forEach((el) => { el.style.minHeight = ''; });
    const tallest = Math.max(...about.map((el) => el.getBoundingClientRect().height));
    about.forEach((el) => { el.style.minHeight = `${tallest}px`; });
  }
  addEventListener('resize', lineUp);
  if (document.fonts) document.fonts.ready.then(lineUp);

  // ---- Remote and keyboard ----

  const cards = Array.from(document.querySelectorAll('.game'));
  const focusGame = () => (cards.find((c) => !c.classList.contains('no')) || cards[0]).focus({ preventScroll: true });
  // The card in the other row that's most nearly above or below this one.
  const middle = (el) => { const box = el.getBoundingClientRect(); return box.left + box.width / 2; };
  const across = (from, row) => row.reduce((best, c) => (Math.abs(middle(c) - middle(from)) < Math.abs(middle(best) - middle(from)) ? c : best));
  addEventListener('keydown', (event) => {
    const at = cards.indexOf(document.activeElement);
    if (stage !== 'pick' || at < 0 || !/^Arrow/.test(event.key)) return;
    event.preventDefault();
    let to = null;
    if (event.key === 'ArrowRight') to = cards[at + 1];
    else if (event.key === 'ArrowLeft') to = cards[at - 1];
    else if (event.key === 'ArrowUp' && at < top) to = $('to-gather');
    else if ((event.key === 'ArrowUp') === (at >= top)) to = across(cards[at], at < top ? cards.slice(top) : cards.slice(0, top));
    if (to) to.focus();
  });

  // Browsers allow full screen and sound only after a press on this screen itself.
  function bigAndLoud() {
    $('big').hidden = true;
    const page = document.documentElement;
    if (document.fullscreenElement || !page.requestFullscreen) return;
    const full = page.requestFullscreen(); // older browsers return no promise
    if (full) full.catch(() => {});
  }
  $('big').addEventListener('click', () => { bigAndLoud(); $('to-pick').focus(); });
  $('to-pick').addEventListener('click', () => { bigAndLoud(); goTo('pick'); });
  $('to-gather').addEventListener('click', () => goTo('gather'));

  const stayAwake = () => { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); };
  stayAwake();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) stayAwake(); });

  show('gather');
  refresh();
  $('big').focus();
}
