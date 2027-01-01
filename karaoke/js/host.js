// The TV: plays the videos, keeps the line of singers, and calls each one up.
// The TV loads this, so no ?. or ??.
import qrcode from '../../vendor/qrcode.mjs';
import { hostRoom } from './net.js?v=3';
import { add, callNext, createLine, dropSinger, ended, passOver, refused, remove, start, upcoming, video } from './line.js?v=3';
import { createPlayer } from './player.js?v=3';
import { createClaps } from './claps.js?v=3';
import { colorOf, esc, tag } from './look.js?v=3';

const $ = (id) => document.getElementById(id);
const MOST = 30; // people, when it's opened on its own; a party has its own limit
const FORGET = 20 * 60000; // phones sleep between songs, so keep a place for a good while
const CLAPPING = 10000;

export function startHost() {
  const line = createLine(), claps = createClaps();
  const gone = {}; // names of people who left, in case their song is still on
  let help = '', clapTimer = null, missing = false;
  const remembered = window.party ? '' : (() => { try { return sessionStorage.karaokeCode; } catch (err) { return ''; } })();

  const room = hostRoom(MOST, /^\d{4}$/.test(remembered || '') ? remembered : '', {
    code: showCode,
    trouble(on) { $('trouble').hidden = !on; },
    join() { refresh(); },
    gone() { refresh(); },
    message: onMessage,
  });
  const list = () => Array.from(room.players.values());
  const nameOf = (id) => { const p = room.players.get(id); return p ? p.name : gone[id] || 'Someone'; };

  const player = createPlayer($('video'), {
    ready() { missing = false; refresh(); },
    missing() { missing = true; refresh(); },
    playing() { help = ''; line.paused = false; refresh(); },
    paused() { line.paused = true; refresh(); },
    ended: finish,
    stuck() { help = 'If the video hasn’t started, press OK on the remote.'; line.paused = true; refresh(); },
    refused() {
      if (line.phase !== 'play' && line.phase !== 'call') return;
      if (refused(line)) {
        if (line.phase === 'play') player.play(video(line)); else player.cue(video(line));
        refresh();
        return;
      }
      const { singer, song } = line.now;
      tell(singer, `YouTube won’t play “${song}” here. Try another version.`);
      next(passOver);
    },
  });

  // ---- What can happen ----

  function begin() {
    if (!start(line)) return;
    help = '';
    clearTimeout(clapTimer);
    refresh(); // the player has to be showing before it may play
    player.play(video(line));
  }
  function finish() {
    if (!ended(line)) return;
    player.stop();
    clapTimer = setTimeout(() => next(), CLAPPING);
    refresh();
  }
  function next(how) {
    clearTimeout(clapTimer);
    player.stop();
    help = '';
    (how || callNext)(line);
    calledUp();
    refresh();
  }
  function calledUp() {
    if (line.phase !== 'call') return;
    player.cue(video(line));
    tell(line.now.singer, '', true);
  }
  function pauseOrPlay() {
    if (line.phase !== 'play') return;
    if (line.paused || !player.began) player.resume(); else player.pause();
  }
  const actions = {
    start: begin,
    pause: pauseOrPlay,
    again() { if (line.phase === 'play') player.again(); },
    skip() { if (line.phase !== 'idle') next(); },
  };

  function onMessage(p, msg) {
    const mine = line.now && line.now.singer === p.id, inCharge = mine || p === room.leader();
    if (msg.t === 'add') {
      const was = line.phase, result = add(line, p.id, msg);
      if (result === 'many') tell(p.id, 'You have ten songs waiting. Sing one first.');
      if (result === 'added' && was !== 'idle') {
        const order = upcoming(line), at = order.findIndex((e) => e.id === line.nextId - 1) + 1;
        tell(p.id, at === 1 ? 'Added. You’re next.' : `Added. It’s number ${at} in line.`);
      } else if (result === 'added') calledUp();
    } else if (msg.t === 'remove') {
      const entry = line.waiting.find((e) => e.id === msg.id);
      if (entry && (entry.singer === p.id || p === room.leader())) remove(line, entry.id);
    } else if (msg.t === 'clap') {
      if (line.phase !== 'clap' || performance.now() - (p.clapped || 0) < 60) return;
      p.clapped = performance.now();
      line.claps++;
      claps.clap();
      drawClaps();
      return;
    } else if (msg.t === 'leave') leave(p);
    else if (['start', 'pause', 'again', 'skip'].includes(msg.t) && inCharge) {
      // A tap meant for the song before shouldn't land on this one.
      if (line.now && msg.id === line.now.id) actions[msg.t]();
    } else return;
    refresh();
  }
  function leave(p) {
    const was = line.now;
    gone[p.id] = p.name;
    room.remove(p);
    dropSinger(line, p.id);
    if (line.now === was) return;
    player.stop();
    calledUp();
  }

  // ---- Telling the phones ----

  function tell(id, text, buzz) {
    const p = room.players.get(id);
    if (p) room.send(p, { t: 'note', text, buzz: !!buzz });
  }
  function refresh() {
    draw();
    const leader = room.leader(), brief = (e) => e && { id: e.id, singer: e.singer, name: nameOf(e.singer), song: e.song, artist: e.artist };
    const waiting = upcoming(line).map(brief), now = brief(line.now);
    for (const p of list()) {
      room.send(p, { t: 's', phase: line.phase, now, waiting, paused: line.paused, you: p.id, name: p.name, leads: p === leader });
    }
  }
  setInterval(() => {
    for (const p of list()) if (performance.now() - p.seen > FORGET && !(line.now && line.now.singer === p.id)) leave(p);
    refresh();
  }, 1000);

  // ---- The screen ----

  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const setHtml = (el, html) => { if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; } };

  function draw() {
    const { phase, now } = line, name = now ? nameOf(now.singer) : '';
    const changed = $('tv').dataset.phase !== phase;
    $('tv').dataset.phase = phase;
    $('tv').style.setProperty('--who', now ? colorOf(now.singer) : '');
    if (phase === 'call') {
      setText($('call-name'), name);
      $('call-name').className = `wipe ${Array.from(name).length > 7 ? 'long' : ''}`;
      setText($('call-song'), now.song);
      setText($('call-artist'), now.artist);
    }
    if (phase === 'clap') { setText($('clap-title'), `Give it up for ${name}!`); drawClaps(); }

    let title = 'Pick a song on your phone to start', detail = 'Scan the code to join. There’s nothing to install.';
    if (phase === 'idle' && room.leader()) detail = 'Whoever picks first sings first.';
    if (phase === 'call') { title = `${name}, you’re up!`; detail = 'Tap Start on your phone when you’re ready.'; }
    if (phase === 'play') { title = now.song; detail = help || now.artist; }
    if (phase === 'clap') { title = now.song; detail = 'Tap Clap on your phone.'; }
    if (missing) detail = 'Can’t reach YouTube. Check this TV’s internet connection. Trying again.';
    setHtml($('strip-who'), phase === 'play' ? tag(now.singer, name) : '');
    setText($('strip-title'), title);
    setText($('strip-detail'), detail);

    const show = { start: phase === 'call', pause: phase === 'play', again: phase === 'play', skip: phase === 'call' || phase === 'play' };
    for (const key of Object.keys(show)) $(`do-${key}`).hidden = !show[key];
    setText($('do-pause'), line.paused ? 'Play' : 'Pause');
    if (changed) keepFocus();

    const order = upcoming(line), room4 = 7, shown = order.slice(0, order.length > room4 ? room4 - 1 : room4);
    setText($('line-title'), order.length ? 'Up next' : list().length ? 'Here tonight' : '');
    setHtml($('line'), order.length
      ? shown.map((e) => `<li>${tag(e.singer, nameOf(e.singer))}<span>${esc(e.song)}</span></li>`).join('') + (order.length > shown.length ? `<li class="more">and ${order.length - shown.length} more</li>` : '')
      : `<li class="people">${list().slice(0, 14).map((p) => tag(p.id, p.name)).join(' ')}${list().length > 14 ? ` and ${list().length - 14} more` : ''}</li>`);
  }
  function drawClaps() {
    setText($('clap-count'), `${line.claps} ${line.claps === 1 ? 'clap' : 'claps'}`);
    // Fills quickly at first, and never quite to the end.
    $('clap-fill').style.width = `${(100 * (1 - Math.exp(-line.claps / 60))).toFixed(1)}%`;
  }

  // ---- The remote ----

  const buttons = () => ['start', 'pause', 'again', 'skip'].map((k) => $(`do-${k}`)).filter((b) => !b.hidden);
  function keepFocus() { const b = buttons()[0]; if (b) b.focus(); }
  for (const key of Object.keys(actions)) $(`do-${key}`).addEventListener('click', () => { actions[key](); refresh(); });
  addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 0, ArrowDown: 0 }[e.key];
    if (step === undefined) return;
    const all = buttons(), at = all.indexOf(document.activeElement);
    e.preventDefault();
    if (all.length) all[at < 0 ? 0 : (at + step + all.length) % all.length].focus();
  });
  // YouTube's player takes the remote's keys once it has the focus. Take them back.
  setInterval(() => { if (document.activeElement && document.activeElement.tagName === 'IFRAME') { window.focus(); keepFocus(); } }, 1500);

  // ---- Joining ----

  function showCode(code) {
    try { if (!window.party) sessionStorage.karaokeCode = code; } catch (err) { /* storage blocked */ }
    // In a party, new phones join at the front page. On its own, karaoke has its own page and code.
    const here = new URL(window.party ? '../' : '.', location.href.split(/[?#]/)[0]), site = here.href.replace(/^https?:\/\//, '').replace(/\/$/, '');
    for (const el of document.querySelectorAll('.room-code')) el.textContent = code;
    for (const el of document.querySelectorAll('.room-url')) el.textContent = site;
    for (const [k, v] of new URLSearchParams(location.search)) here.searchParams.set(k, v);
    here.searchParams.set('code', code);
    const qr = qrcode(0, 'M');
    qr.addData(here.href);
    qr.make();
    for (const el of document.querySelectorAll('.qr')) el.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }

  // Everything is sized from this, so the picture is as big as the screen allows whatever its shape.
  const size = () => { document.documentElement.style.fontSize = `${Math.min(innerWidth / 160, innerHeight / 90)}px`; };
  addEventListener('resize', size);
  size();
  // Closing this page ends the night for everyone, so check first.
  addEventListener('beforeunload', (e) => { if (line.phase !== 'idle') { e.preventDefault(); e.returnValue = ''; } });
  const stayAwake = () => { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); };
  stayAwake();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) stayAwake(); });
  const page = document.documentElement, full = page.requestFullscreen && page.requestFullscreen(); // older browsers return no promise
  if (full) full.catch(() => {});
  refresh();
}
