// The TV: shows the letters and the clock, checks everyone's words, and adds up the scores.
import qrcode from '../../vendor/qrcode.mjs';
import { MAX_PLAYERS, SECONDS, addPlayer, createGame, find, finish, isIn, ranked, removePlayer, scored, start, total, tryWord } from './rules.js?v=2';
import { hostRoom } from './net.js?v=2';
import { COLORS, logo, square } from './art.js?v=2';
import { createSound } from './sound.js?v=2';

const $ = (id) => document.getElementById(id);
const GONE = 20000; // away this long between rounds and your place is freed

export function startHost() {
  const game = createGame();
  let words = null, left = 0, lastTick = performance.now(), lastSecond = 0;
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
  const colorOf = (id) => COLORS[room.players.get(id).color];
  const playing = () => game.phase === 'play';

  // The word list is a big file, so nobody can start until it's here.
  function loadWords() {
    fetch('words/words.txt?v=2')
      .then((r) => { if (!r.ok) throw new Error(`Word list: ${r.status}`); return r.text(); })
      .then((text) => { words = new Set(text.trim().split('\n')); refresh(); })
      .catch((err) => { console.warn(err); setTimeout(loadWords, 3000); });
  }
  loadWords();

  function drop(player) {
    room.remove(player);
    removePlayer(game, player.id);
    if (!game.players.length) game.phase = 'lobby';
  }

  function onMessage(player, msg) {
    const leads = player === room.leader(), was = game.phase;
    if (msg.t === 'word') {
      if (msg.round !== game.round) return;
      const heard = tryWord(game, player.id, msg.path, words);
      if (!heard) return;
      if (heard.result === 'found') sound.play('found');
      room.send(player, { t: 'heard', word: heard.word, result: heard.result });
      if (heard.result !== 'found') return;
    } else if (msg.t === 'leave') drop(player);
    else if (msg.t === 'color') { if (COLORS[msg.color] && !list().some((p) => p.color === msg.color)) player.color = msg.color; }
    else if (msg.t === 'start' && leads && !playing() && words) {
      for (const p of list()) if (performance.now() - p.seen > GONE) drop(p);
      start(game);
      left = SECONDS * 1000;
      lastSecond = SECONDS;
      sound.play('start');
    } else if (msg.t === 'end' && leads && playing()) finish(game);
    else return;
    if (was === 'play' && game.phase === 'over') ended();
    refresh();
  }

  function ended() {
    sound.play('end');
    if (game.winners.length) sound.play('win');
  }

  // The clock stops if every phone is away.
  setInterval(() => {
    const now = performance.now(), passed = Math.min(now - lastTick, 1000);
    lastTick = now;
    if (!playing() || !room.leader()) return;
    left = Math.max(0, left - passed);
    const second = Math.ceil(left / 1000);
    if (second === lastSecond) return;
    lastSecond = second;
    if (second > 0 && second <= 10) sound.play('tick');
    if (!second) { finish(game); ended(); refresh(); } else drawClock();
  }, 100);

  setInterval(() => {
    if (!playing()) for (const p of list()) if (performance.now() - p.seen > GONE) drop(p);
    refresh();
  }, 1000);

  // ---- Telling the phones ----

  function tell() {
    const leader = room.leader();
    for (const p of list()) {
      const seated = isIn(game, p.id);
      room.send(p, {
        t: 's', phase: game.phase, round: game.round, ready: !!words, name: p.name, color: p.color, seated,
        left: playing() ? left : 0, grid: seated ? game.grid : [],
        words: playing() ? find(game, p.id).words : [],
        tally: game.phase === 'over' && seated ? scored(game, p.id) : [],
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
  const setHtml = (el, html) => { if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; return true; } return false; };
  const esc = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const and = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
  const gridHtml = () => game.grid.map((tile, i) => `<div style="animation-delay:${(i * 0.05).toFixed(2)}s">${square(tile, i)}</div>`).join('');

  function draw() {
    $('hall').dataset.mode = game.phase;
    if (game.phase === 'lobby') drawLobby();
    else if (game.phase === 'play') drawPlay();
    else drawOver();
  }

  function drawLobby() {
    setHtml($('guest-list'), list().map((p) => `<li class="${room.isAway(p) ? 'away' : ''}" style="background:${COLORS[p.color]}">${esc(p.name)}</li>`).join(''));
    const leader = room.leader();
    setText($('lobby-hint'), leader ? `${leader.name}, press Start on your phone when everyone’s in.` : `Up to ${MAX_PLAYERS} can play.`);
  }

  function drawClock() {
    const second = Math.ceil(left / 1000);
    setText($('clock'), `${Math.floor(second / 60)}:${String(second % 60).padStart(2, '0')}`);
    $('clock').className = second <= 10 ? 'last-ten' : '';
  }

  function drawPlay() {
    if ($('grid').dataset.round !== String(game.round)) {
      $('grid').dataset.round = game.round;
      $('grid').innerHTML = gridHtml();
    }
    drawClock();
    setHtml($('players'), list().map((p) => {
      const n = find(game, p.id).words.length, note = room.isAway(p) ? 'away' : isIn(game, p.id) ? `${n} ${n === 1 ? 'word' : 'words'}` : 'next round';
      return `<li><b style="background:${COLORS[p.color]}">${esc(p.name)}</b><span>${note}</span></li>`;
    }).join(''));
  }

  function drawOver() {
    const names = game.winners.map(nameOf), best = game.winners.length ? total(game, game.winners[0]) : 0, leader = room.leader();
    setText($('over-title'), names.length ? `${and(names)} ${names.length > 1 ? 'share it' : 'wins'} with ${best}!` : 'Nobody scored');
    setText($('over-hint'), leader ? `${leader.name} can start the next round.` : '');
    setHtml($('grid-small'), gridHtml());
    const table = ranked(game), n = table.length;
    const changed = setHtml($('results'), table.map((p) => `<div class="column"><h3><b style="background:${colorOf(p.id)}">${esc(nameOf(p.id))}</b><span>${p.total}</span></h3><ul>${
      scored(game, p.id).map((w) => `<li class="${w.shared ? 'shared' : ''}">${w.word}${w.shared ? '' : `<i>${w.points}</i>`}</li>`).join('') || '<li class="none">No words</li>'}</ul></div>`).join(''));
    const across = n <= 4 ? n : Math.ceil(n / 2);
    $('results').style.gridTemplateColumns = `repeat(${across || 1}, 1fr)`;
    $('results').style.gridTemplateRows = n > 4 ? '1fr 1fr' : '1fr';
    if (changed) fitWords();
  }

  // Shrinks the words until everyone's fit, and if they still don't, counts the ones left over.
  function fitWords() {
    const lists = Array.from($('results').querySelectorAll('ul')), over = (ul) => ul.scrollHeight > ul.clientHeight + 1;
    let size = 4.4;
    do $('results').style.fontSize = `${size.toFixed(1)}vh`; while (lists.some(over) && (size -= 0.2) > 2.3);
    for (const ul of lists) {
      if (!over(ul)) continue;
      const more = document.createElement('li');
      more.className = 'none';
      ul.append(more);
      for (let hidden = 1; ul.children.length > 1; hidden++) {
        ul.removeChild(more.previousSibling);
        more.textContent = `and ${hidden} more`;
        if (!over(ul)) break;
      }
    }
  }
  addEventListener('resize', () => { $('results').dataset.html = ''; if (game.phase === 'over') drawOver(); });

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
