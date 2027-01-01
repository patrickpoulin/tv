// The phone: slide a thumb anywhere on the left to steer, tap the right to charge.
// Eyes stay on the TV, so neither needs to be aimed at.
import { joinRoom } from './net.js?v=3';
import { COLORS, makeLook } from './players.js?v=3';

const $ = (id) => document.getElementById(id);
const KEYS = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, w: 0, d: 1, s: 2, a: 3 };
const SLIDE = 16; // pixels a thumb must move to pick a new way

// Which way a slide of (x, y) goes, or -1 if it's too short or too close to a diagonal to say.
export function wayOf(x, y, turn = 0) {
  if (turn === 90) [x, y] = [y, -x]; // the pad itself is on its side
  if (turn === -90) [x, y] = [-y, x];
  const across = Math.abs(x), up = Math.abs(y);
  if (Math.max(across, up) < SLIDE || Math.min(across, up) > Math.max(across, up) * 0.8) return -1;
  return across > up ? (x > 0 ? 1 : 3) : y > 0 ? 2 : 0;
}

export function startPhone(code, wanted, page) {
  const root = $('pad');
  let everJoined = false, seq = 0, swapped = '', state = { phase: 'lobby' };
  let want = -1, taps = 0, thumb = null, turned = 0;

  const room = joinRoom(code, wanted, {
    status(status) {
      if (status === 'connecting') return;
      if (status === 'joined') {
        if (!everJoined) { everJoined = true; begin(); }
        root.classList.remove('lost');
        page.joined();
      } else if (status === 'lost') {
        root.classList.add('lost');
        $('pad-status').textContent = 'Reconnecting to the TV';
      } else {
        end();
        page.failed(status);
      }
    },
    message(msg) {
      if (msg.t === 'welcome') {
        const color = COLORS[msg.color] ? msg.color : wanted.color, me = makeLook(wanted.name, color);
        swapped = color !== wanted.color ? `${COLORS[wanted.color].name} was taken, so you’re ${me.colorName.toLowerCase()}. ` : '';
        root.style.setProperty('--me', me.color);
        root.style.setProperty('--me-ink', me.ink);
        $('pad-name').textContent = me.name;
        seq = 0; // the TV starts counting afresh after a reconnect
      } else if (msg.t === 's') {
        // The settings appear under the thumb that was tapping Charge, so ignore it for a moment.
        if (msg.phase === 'results' && state.phase !== 'results') { $('setup').classList.add('settling'); setTimeout(() => $('setup').classList.remove('settling'), 1500); }
        if (msg.phase === 'countdown' && state.phase !== 'countdown') { want = -1; showWay(); }
        state = msg;
        showState();
      }
    },
  });

  let sending = null, wake = null;
  const on = [];
  const listen = (target, type, fn, options) => { target?.addEventListener?.(type, fn, options); on.push(() => target?.removeEventListener?.(type, fn, options)); };

  function begin() {
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) listen(root, type, onTouch, { passive: false });
    listen(root, 'mousedown', onMouse);
    listen(root, 'contextmenu', (event) => event.preventDefault());
    listen(window, 'keydown', onKey);
    listen(document, 'visibilitychange', () => { if (!document.hidden) keepAwake(); });
    listen(window, 'resize', layout);
    listen(screen.orientation, 'change', layout);
    listen($('start'), 'click', () => room.send({ t: 'start' }));
    listen($('bots'), 'click', () => room.send({ t: 'bots', on: !state.bots }));
    $('targets').replaceChildren(...[2, 3, 5].map((n) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = n;
      el.addEventListener('click', () => room.send({ t: 'target', target: n }));
      return el;
    }));
    layout();
    goLandscape();
    keepAwake();
    sending = setInterval(send, 50);
  }

  function end() {
    clearInterval(sending);
    for (const off of on) off();
    wake?.release?.();
  }

  // ---- Input ----

  function onTouch(event) {
    if (event.target.closest?.('#setup')) return; // leave real buttons alone
    if (event.cancelable) event.preventDefault();
    for (const t of event.changedTouches) {
      if (event.type === 'touchstart') {
        if (event.target.closest('#charge')) press();
        else thumb = { id: t.identifier, x: t.clientX, y: t.clientY };
      } else if (thumb && t.identifier === thumb.id) {
        if (event.type !== 'touchmove') { thumb = null; continue; }
        const d = wayOf(t.clientX - thumb.x, t.clientY - thumb.y, turned);
        // Start measuring again from here, so the next turn needs only another short slide.
        if (d >= 0) { thumb.x = t.clientX; thumb.y = t.clientY; steer(d); }
      }
    }
  }
  function onMouse(event) {
    if (event.target.closest('#charge')) press();
    const arrow = event.target.closest('[data-d]');
    if (arrow) steer(Number(arrow.dataset.d));
  }
  function onKey(event) {
    const button = event.target.closest?.('button');
    if (KEYS[event.key] !== undefined) { event.preventDefault(); steer(KEYS[event.key]); } else if (event.key === ' ' && !button) { event.preventDefault(); if (!event.repeat) press(); }
  }

  function steer(d) {
    if (d === want) return;
    want = d;
    if (state.phase === 'play') navigator.vibrate?.(8);
    showWay();
    send(); // straight away, not on the next tick
  }
  function press() {
    taps++;
    const el = $('charge');
    el.classList.remove('pressed');
    void el.offsetWidth; // start the animation again
    el.classList.add('pressed');
    send();
  }
  function send() { room.send({ t: 'i', n: ++seq, d: want, k: taps }); }

  // ---- Display ----

  function showWay() { for (const el of $('steer').querySelectorAll('[data-d]')) el.classList.toggle('on', Number(el.dataset.d) === want); }

  function showState() {
    const { phase, leader, leaderName, food = 0, hat, dizzy, wins = 0, won, target } = state;
    root.dataset.phase = phase;
    window.party?.playing(phase !== 'lobby' && phase !== 'results');
    let big = '', text = '';
    if (phase === 'lobby') text = `${swapped}Eat, charge, and get the hat. Last goat standing wins.`;
    if (phase === 'waiting') { big = 'Hang on'; text = 'You’re in from the next round.'; }
    if (phase === 'countdown') { big = 'Ready?'; text = 'Watch the TV'; }
    if (phase === 'play') {
      if (hat) { big = 'Big goat!'; text = 'Butt them out!'; } else if (dizzy) { big = 'Bonk!'; text = 'Dizzy'; } else { big = 'Go!'; text = state.wild ? 'The geese are angry' : 'Get the hat. Mind the geese.'; }
    }
    if (phase === 'out') { big = 'Out!'; text = 'Back next round'; }
    if (phase === 'over') { big = won ? 'You win!' : 'Round over'; }
    if (phase === 'results') { big = won ? 'Champion!' : 'Game over'; text = won ? 'Best goat in the garden' : ''; }
    $('pad-big').textContent = big;
    if (!root.classList.contains('lost')) $('pad-status').textContent = text;
    $('pad-wins').textContent = phase === 'lobby' || phase === 'waiting' ? '' : `${wins} of ${target} rounds`;
    const ready = food >= 3 && phase === 'play' && !dizzy;
    [...$('food').children].forEach((el, i) => el.classList.toggle('ate', i < food));
    $('charge').classList.toggle('ready', ready);
    $('charge-hint').textContent = ready ? 'Tap!' : 'Eat 3 cabbages';
    root.classList.toggle('leads', !!leader);
    root.classList.toggle('hatted', !!hat && phase === 'play');
    $('waiting').textContent = leader ? '' : `${leaderName || 'The first player'} starts the game.`;
    [...$('targets').children].forEach((el) => el.setAttribute('aria-pressed', String(Number(el.textContent) === target)));
    $('bots').innerHTML = `Computer goats: <b>${state.bots ? 'On' : 'Off'}</b>`;
    $('start').textContent = phase === 'results' ? 'Play again' : 'Start';
    if (state.buzz) { navigator.vibrate?.([0, 18, 70, [90, 40, 180]][state.buzz]); state.buzz = 0; }
  }

  // The pad is always laid out sideways. If the phone's rotation is locked to
  // portrait, turn the pad itself, keeping whichever way up it was last held.
  let lastTurn = 90;
  function layout() {
    const angle = screen.orientation?.angle ?? window.orientation ?? 0;
    const w = window.innerWidth, h = window.innerHeight;
    if (w >= h) {
      if (angle === 90) lastTurn = 90;
      if (angle === 270 || angle === -90) lastTurn = -90;
      turned = 0;
      Object.assign(root.style, { width: `${w}px`, height: `${h}px`, transform: 'none', left: 0, top: 0 });
    } else {
      turned = lastTurn;
      Object.assign(root.style, { width: `${h}px`, height: `${w}px`, left: `${(w - h) / 2}px`, top: `${(h - w) / 2}px`, transform: `rotate(${lastTurn}deg)` });
    }
  }
  // Works on Android only; iPhones ignore it and rely on layout() above.
  async function goLandscape() {
    if (!matchMedia('(pointer: coarse)').matches) return;
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      await screen.orientation.lock('landscape');
    } catch { /* not supported here */ }
    layout();
  }
  async function keepAwake() {
    try { wake = await navigator.wakeLock.request('screen'); } catch { /* not supported here */ }
  }
}
