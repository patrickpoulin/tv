// The phone: thumbs for gas, turbo and lanes; tilt it, or use two more buttons, to balance.
import { joinRoom } from './net.js?v=3';
import { askForMotion, createTilt } from './tilt.js?v=3';
import { COLORS, makeLook, ordinal } from './players.js?v=3';
import { TRACKS } from './sim/track.js?v=3';

const $ = (id) => document.getElementById(id);
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'back', ArrowRight: 'forward', ' ': 'gas', Shift: 'turbo' };
const REPEAT = 320; // ms before a held lane button moves another lane

export function startPhone(code, wanted, balance, motionAllowed, page) {
  const root = $('pad'), tilt = createTilt();
  const touched = new Set(), keyed = new Set();
  const held = (name) => touched.has(name) || keyed.has(name);
  let everJoined = false, seq = 0, leanButtons = 0, swapped = '', state = { phase: 'lobby' };
  let lane = 0, taps = 0, before = new Set(), laneAt = 0, listening = false, noTilt = '';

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
        state = msg;
        showState();
      }
    },
  });

  let sending = null, frame = null, wake = null;
  const on = [];
  const listen = (target, type, fn, options) => { target?.addEventListener?.(type, fn, options); on.push(() => target?.removeEventListener?.(type, fn, options)); };

  function begin() {
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) listen(root, type, onTouch, { passive: false });
    listen(root, 'mousedown', onMouse);
    listen(window, 'mouseup', () => { touched.clear(); pressed(); });
    listen(root, 'contextmenu', (event) => event.preventDefault());
    listen(window, 'keydown', onKey);
    listen(window, 'keyup', onKey);
    listen(window, 'blur', releaseAll);
    listen(document, 'visibilitychange', () => { if (document.hidden) releaseAll(); else keepAwake(); });
    listen(window, 'resize', layout);
    listen(screen.orientation, 'change', layout);
    listen($('start'), 'click', () => room.send({ t: 'start' }));
    listen($('bots'), 'click', () => room.send({ t: 'bots', on: !state.bots }));
    listen($('balance'), 'click', switchBalance);
    $('tracks').replaceChildren(...TRACKS.map((t, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.innerHTML = `<b>${t.name}</b><i>${t.hint}</i>`;
      el.addEventListener('click', () => room.send({ t: 'track', track: i }));
      return el;
    }));
    if (balance === 'tilt') useTilt(motionAllowed); else setBalance('buttons');
    layout();
    goLandscape();
    keepAwake();
    sending = setInterval(tick, 33);
    frame = requestAnimationFrame(draw);
  }

  function end() {
    clearInterval(sending);
    cancelAnimationFrame(frame);
    removeEventListener('devicemotion', tilt.read);
    for (const off of on) off();
    wake?.release?.();
  }

  // ---- Balance ----

  function useTilt(allowed) {
    noTilt = '';
    if (!allowed) { noTilt = 'Motion access is off, so you have buttons.'; setBalance('buttons'); return; }
    if (!listening) { listening = true; addEventListener('devicemotion', tilt.read); }
    setBalance('tilt');
    // No sensor? Give them buttons rather than a dead control.
    setTimeout(() => { if (balance === 'tilt' && !tilt.live) { noTilt = 'No motion sensor found, so you have buttons.'; setBalance('buttons'); } }, 2000);
  }
  async function switchBalance() {
    if (balance === 'tilt') { noTilt = ''; setBalance('buttons'); } else useTilt(await askForMotion());
    try { localStorage.mudBalance = balance; } catch { /* storage blocked */ }
  }
  function setBalance(how) {
    balance = how;
    root.dataset.balance = how;
    $('balance').innerHTML = `Balance: <b>${how === 'tilt' ? 'Tilt' : 'Buttons'}</b>`;
    showState();
  }
  const lean = () => (balance === 'tilt' && Math.abs(leanButtons) < 0.02 ? tilt.lean : leanButtons);

  // ---- Input ----

  // Look at every finger each time, so thumbs can slide between buttons.
  function onTouch(event) {
    if (event.target.closest?.('#setup')) return; // leave real buttons alone
    event.preventDefault();
    touched.clear();
    for (const t of event.touches) {
      const name = document.elementFromPoint(t.clientX, t.clientY)?.closest('[data-press]')?.dataset.press;
      if (name) touched.add(name);
    }
    pressed();
  }
  function onMouse(event) {
    const name = event.target.closest('[data-press]')?.dataset.press;
    if (name) { touched.add(name); pressed(); }
  }
  function onKey(event) {
    const name = KEYS[event.key];
    if (!name || (event.key === ' ' && event.target.closest?.('button'))) return; // Space still presses Start
    event.preventDefault();
    if (event.type === 'keydown') keyed.add(name); else keyed.delete(name);
    pressed();
  }
  function releaseAll() { touched.clear(); keyed.clear(); pressed(); }

  function pressed() {
    const now = new Set(['up', 'down', 'back', 'forward', 'gas', 'turbo'].filter(held));
    const fresh = (name) => now.has(name) && !before.has(name);
    if (fresh('up') || fresh('down')) { lane += fresh('up') ? 1 : -1; laneAt = performance.now(); }
    if (fresh('gas') || fresh('turbo')) taps++;
    if (now.size > before.size && state.phase === 'racing') navigator.vibrate?.(12);
    before = now;
    for (const el of root.querySelectorAll('[data-press]')) el.classList.toggle('down', now.has(el.dataset.press));
    send(); // straight away, not on the next tick
  }

  function tick() {
    const want = (held('back') ? 1 : 0) - (held('forward') ? 1 : 0);
    leanButtons += (want - leanButtons) * 0.32;
    if ((held('up') || held('down')) && performance.now() - laneAt > REPEAT) { lane += held('up') ? 1 : -1; laneAt = performance.now(); }
    send();
  }

  function send() {
    room.send({ t: 'i', n: ++seq, a: +lean().toFixed(3), g: +held('gas'), b: +held('turbo'), l: lane, k: taps });
  }

  // ---- Display ----

  function showState() {
    const { phase, place, lap, laps, leader, leaderName, time } = state;
    root.dataset.phase = phase;
    window.party?.playing(phase !== 'lobby' && phase !== 'results');
    let big = '', text = '';
    const how = balance === 'tilt' ? 'Tilt the phone like the bike: right end up leans back.' : 'Back lifts the front wheel. Forward puts it down.';
    if (phase === 'lobby') text = `${swapped}${noTilt || how}`;
    if (phase === 'waiting') text = 'Race under way. You’re in the next one.';
    if (phase === 'countdown') { big = 'Ready'; text = 'Watch the TV'; }
    if (phase === 'racing') { big = ordinal(place); text = `Lap ${lap} of ${laps}`; }
    if (phase === 'racing' && state.hot) { big = 'Too hot!'; text = 'Wait for the engine'; }
    if (phase === 'racing' && state.down) { big = 'Wipeout!'; text = 'Tap Gas to get up'; }
    if (phase === 'done' || phase === 'results') { big = place ? ordinal(place) : ''; text = place ? (time ? `Finished in ${time}` : 'Didn’t finish') : ''; }
    $('pad-big').textContent = big;
    if (!root.classList.contains('lost')) $('pad-status').textContent = text;
    $('heat').firstElementChild.style.transform = `scaleX(${state.heat || 0})`;
    root.classList.toggle('hot', !!state.hot || state.heat > 0.7);
    root.classList.toggle('fallen', !!state.down);
    root.classList.toggle('leads', !!leader);
    $('waiting').textContent = leader ? '' : `${leaderName || 'The first rider'} picks the track and starts${phase === 'results' ? ' the next race' : ''}.`;
    [...$('tracks').children].forEach((el, i) => el.setAttribute('aria-pressed', String(i === state.track)));
    $('bots').innerHTML = `Computer riders: <b>${state.bots ? 'On' : 'Off'}</b>`;
    $('start').textContent = phase === 'results' ? 'Race again' : 'Start race';
    if (state.bump > 3) { navigator.vibrate?.(state.bump > 22 ? [90, 40, 160] : 15 + state.bump * 3); state.bump = 0; }
  }

  function draw() {
    const angle = balance === 'tilt' && Math.abs(leanButtons) < 0.02 ? tilt.angle : leanButtons * 32;
    $('level').style.transform = `rotate(${-Math.max(-45, Math.min(45, angle))}deg)`;
    frame = requestAnimationFrame(draw);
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
      Object.assign(root.style, { width: `${w}px`, height: `${h}px`, transform: 'none', left: 0, top: 0 });
    } else {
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
