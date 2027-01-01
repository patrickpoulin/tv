// The TV: puts the player in the net, takes the shots, and measures how far behind them it is.
import qrcode from '../../vendor/qrcode.mjs';
import { hostRoom } from './net.js?v=2';
import { unpack } from './body.js?v=2';
import { LEVELS, SHOTS, TUNING, advance, createGame, createTiming, follow, handsUp, placeOf, retake, roomOf, savesIn, toGoal } from './rules.js?v=2';
import { createRenderer } from './render.js?v=2';
import { createSound } from './sound.js?v=2';

const $ = (id) => document.getElementById(id);
const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const setClass = (el, name) => { if (el.className !== name) el.className = name; };
const make = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text) el.textContent = text; return el; };
const LOST = 900; // ms without seeing the player before the game waits for them
const HINTS = {
  none: 'Step into view. The camera can’t see you yet.', back: 'Step back so it can see your knees and head.', closer: 'Come a bit closer.',
  narrow: 'Turn the phone on its side, so there’s room to move.',
  left: 'Step to your left.', right: 'Step to your right.', ok: 'Raise both hands to start',
};

export function startHost() {
  const renderer = createRenderer($('view')), audio = createAudio();
  let mode = 'lobby'; // lobby -> match -> results -> match ...
  let game = null, last = performance.now(), sinceTell = 0, sinceTidy = 0, since = 0;
  // What the phone last said: where the body is in its picture, and the bodies of the last second on the goal line.
  let seen = null, past = [], fit = null, aspect = 1, up = 0, sightAt = 0, timing = createTiming(), camera = null;
  let lags = [], hint = '';

  const room = hostRoom({
    code: showCode,
    trouble(on) { $('trouble').hidden = !on; },
    join(player, returning) {
      timing = createTiming();
      past = [];
      if (!returning) { forget(); if (audio) audio.sound.joined(); }
      showLobby();
    },
    leave() { forget(); if (mode !== 'lobby') setMode('lobby'); game = null; showLobby(); },
    pose: onPose,
    command() {},
  });
  const player = () => room.players.get(0) || null;
  function forget() { seen = fit = camera = null; past = []; up = 0; }
  function setMode(next) { mode = next; since = 0; up = 0; $('screen').dataset.mode = mode; }

  function onPose(p, msg) {
    const now = performance.now(), at = timing.arrive(now, msg), body = unpack(msg.b);
    camera = { at: now, gpu: !!msg.g };
    if (Number.isFinite(msg.w) && msg.w > 0.2 && msg.w < 5) {
      if (msg.w !== aspect) { aspect = msg.w; fit = null; past = []; } // the phone was turned
    }
    seen = body;
    if (!body) return;
    sightAt = now;
    // Get their size and the floor while they stand about, but not from raised arms or mid-game.
    if (!fit || (mode !== 'match' && !handsUp(body))) fit = follow(fit, body, 0.12);
    past.push({ at, body: toGoal(body, aspect, fit) });
    past = past.filter((e) => now - e.at < 1000);
  }

  // ---- Lobby and results ----

  function showCode(code) {
    // In a party, new phones join at the front page. A game on its own has its own page and code.
    const here = new URL(window.party ? '../' : '.', location.href.split(/[?#]/)[0]);
    $('room-code').textContent = code;
    $('room-url').textContent = here.href.replace(/^https?:\/\//, '').replace(/\/$/, '');
    for (const [k, v] of new URLSearchParams(location.search)) here.searchParams.set(k, v);
    here.searchParams.set('code', code);
    const qr = qrcode(0, 'M');
    qr.addData(here.href);
    qr.make();
    $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }

  function showLobby() {
    const p = player();
    $('how-to-join').hidden = !!p;
    $('how-to-stand').hidden = !p;
    if (p) setText($('goalie'), `${p.look.name} is in goal`);
  }

  // Raise both hands to start, so nobody has to walk back to the phone.
  function waitForHands(dt) {
    const now = performance.now(), p = player(), visible = seen && now - sightAt < LOST;
    const place = !camera ? '' : placeOf(visible ? seen : null, aspect, fit || { torso: 1, floor: 1 });
    up = place === 'ok' && since > 1.5 && handsUp(seen) ? up + dt : 0;
    hint = p && camera ? HINTS[place] : '';
    setText($('hint'), !p ? 'One plays at a time.' : !camera ? 'Waiting for the camera.' : mode === 'lobby' ? hint : '');
    setClass($('hint'), camera && p ? 'loud' : '');
    setText($('again'), !camera ? '' : place === 'ok' ? 'Raise both hands to play again.' : hint);
    if (up > TUNING.handsUp) startMatch();
  }

  function startMatch() {
    game = createGame(roomOf(aspect, fit), Math.random);
    lags = LEVELS.map(() => ({ sum: 0, n: 0 }));
    setMode('match');
    if (audio) audio.sound.ready();
  }

  function showResults() {
    setMode('results');
    const saves = game.results.reduce((sum, r) => sum + savesIn(r), 0), all = LEVELS.length * SHOTS;
    setText($('total'), `${saves} of ${all} saved`);
    $('by-level').textContent = '';
    LEVELS.forEach((level, i) => {
      const tr = make('tr'), saved = make('td');
      saved.append(make('b', '', `${savesIn(game.results[i])} of ${SHOTS}`));
      tr.append(make('td', '', level.name), saved, make('td', '', lags[i].n ? `${Math.round(lags[i].sum / lags[i].n)} ms` : ''));
      $('by-level').append(tr);
    });
    setText($('rate'), `The phone tracked you ${timing.rate(performance.now())} times a second. The TV’s own delay comes on top of the lag shown here.`);
    if (audio) audio.sound.done();
  }

  // ---- During a match ----

  function showMatch(paused) {
    const list = game.results[game.level], level = LEVELS[game.level];
    setText($('score'), `Saves ${game.results.reduce((sum, r) => sum + savesIn(r), 0)}`);
    setText($('level'), level.name);
    if ($('shots').children.length !== SHOTS) for (let i = 0; i < SHOTS; i++) $('shots').append(make('i'));
    Array.from($('shots').children).forEach((el, i) => setClass(el, list[i] === undefined ? '' : list[i] ? 'save' : 'goal'));
    let big = '', small = '', kind = '';
    if (paused) { big = 'Where’d you go?'; small = 'Step back into view.'; }
    else if (game.phase === 'countdown') { big = String(Math.max(1, Math.ceil(TUNING.countdown - game.t))); small = 'Block the ring before the ball gets there.'; }
    else if (game.phase === 'car') { big = 'Car!'; small = `${level.name} next`; }
    else if (game.phase === 'after') { kind = game.last.saved ? 'save' : 'goal'; big = game.last.saved ? 'Save!' : 'Goal'; }
    const [b, s] = $('banner').children;
    setText(b, big);
    setText(s, small);
    setClass($('banner'), big ? `on ${kind}` : '');
  }

  // ---- Loop ----

  function tellPhone() {
    const p = player();
    if (p) room.send(p.slot, { t: 's', phase: mode, hint, now: Math.round(performance.now()) });
  }

  function frame() {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    since += dt;
    const newest = past[past.length - 1], visible = newest && now - sightAt < LOST;
    if (camera && now - camera.at > 3000) camera = null; // it was turned off
    if (visible) timing.drawn(now, newest.at);

    if (mode === 'match') {
      if (visible) {
        advance(game, dt, now, past);
        const lag = timing.lag();
        if (game.phase === 'flight' && lag !== null) { lags[game.level].sum += lag; lags[game.level].n++; }
        if (audio) for (const e of game.events) audio.sound.play(e);
      } else retake(game);
      if (game.phase === 'done') showResults(); else showMatch(!visible);
      // Nobody came back: let the next person in.
      if (mode === 'match' && now - sightAt > 45000) { setMode('lobby'); game = null; }
    }
    if (mode !== 'match') waitForHands(dt);

    const p = player();
    renderer.draw({ body: visible ? newest.body : null, look: p && p.look, game: mode === 'match' ? game : null, beside: mode !== 'match', up: up / TUNING.handsUp }, dt);

    sinceTell += dt;
    if (sinceTell > 0.09) { sinceTell = 0; tellPhone(); }
    sinceTidy += dt;
    if (sinceTidy > 0.5) {
      sinceTidy = 0;
      if (mode !== 'match') { room.dropAbsent(); showLobby(); }
      showMeter(now);
    }
    requestAnimationFrame(frame);
  }

  function showMeter(now) {
    const lag = timing.lag(), rate = timing.rate(now), on = !!camera && rate > 0;
    $('meter').hidden = !on;
    if (on) $('meter').innerHTML = `Tracking <b>${rate} a second</b>${lag === null ? '' : ` &nbsp; Lag <b>${Math.round(lag)} ms</b>`} &nbsp; ${camera.gpu ? 'Graphics chip' : 'Processor'}`;
  }

  setMode(mode);
  document.title = 'Road Hockey';
  showLobby();
  requestAnimationFrame(frame);

  // Closing this page ends the game, so check first.
  addEventListener('beforeunload', (e) => { if (mode === 'match') e.preventDefault(); });
  const stayAwake = () => { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); };
  stayAwake();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) stayAwake(); });
  const page = document.documentElement;
  const full = page.requestFullscreen && page.requestFullscreen(); // older browsers return no promise
  if (full) full.catch(() => {});
}

// Sound, its on/off button, and the browser's rules about when it may play.
function createAudio() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) { $('sound').hidden = true; return null; }
  const ctx = new Context(), sound = createSound(ctx);
  const wake = () => { if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {}); };
  wake();
  // If the browser held sound back, the next click or key press lets it through.
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, wake);
  document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else wake(); });
  let muted = false;
  const toggle = () => { muted = !muted; sound.mute(muted); $('sound').textContent = muted ? 'Sound off' : 'Sound on'; };
  $('sound').addEventListener('click', toggle);
  addEventListener('keydown', (e) => { if (e.key && e.key.toLowerCase() === 'm' && !e.repeat) toggle(); });
  return { sound };
}
