// The phone: tilt to steer, thumbs for gas, brake and drift.
import { joinRoom } from './net.js?v=3';
import { createTilt } from './tilt.js?v=3';
import { COLORS, makeLook, ordinal } from './players.js?v=3';

const $ = (id) => document.getElementById(id);
const KEYS = { ArrowUp: 'gas', ArrowDown: 'brake', ' ': 'drift', Shift: 'drift', ArrowLeft: 'left', ArrowRight: 'right' };

export function startController(code, wanted, motionAllowed, page) {
  const root = $('controller');
  const tilt = createTilt();
  const touched = new Set(), keyed = new Set();
  const held = (name) => touched.has(name) || keyed.has(name);
  let everJoined = false, seq = 0, steerButtons = 0, swapped = '', wasWet = false, state = { phase: 'lobby' };

  const room = joinRoom(code, wanted, {
    status(status) {
      if (status === 'connecting') return;
      if (status === 'joined') {
        if (!everJoined) { everJoined = true; begin(); }
        root.classList.remove('lost');
        page.joined();
      } else if (status === 'lost') {
        root.classList.add('lost');
        $('pad-status').textContent = 'Reconnecting to the big screen';
      } else {
        end();
        page.failed(status);
      }
    },
    message(msg) {
      if (msg.t === 'welcome') {
        const color = COLORS[msg.color] ? msg.color : wanted.color;
        const me = makeLook(wanted.name, color);
        swapped = color !== wanted.color ? `${COLORS[wanted.color].name} was taken, so you’re ${me.colorName}` : '';
        root.style.setProperty('--me', me.color);
        root.style.setProperty('--me-ink', me.ink);
        $('pad-name').textContent = me.name;
        seq = 0; // the big screen starts counting afresh after a reconnect
      } else if (msg.t === 's') {
        state = msg;
        showState();
      }
    },
  });

  let sending = null, frame = null, wake = null;

  function begin() {
    if (motionAllowed) addEventListener('devicemotion', tilt.read);
    // No sensor, or permission refused: offer steering buttons instead.
    if (!motionAllowed) root.classList.add('no-tilt');
    else setTimeout(() => { if (!tilt.live) root.classList.add('no-tilt'); }, 1500);

    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
      root.addEventListener(type, onTouch, { passive: false });
    }
    root.addEventListener('mousedown', onMouse);
    addEventListener('mouseup', onMouseUp);
    root.addEventListener('contextmenu', stopDefault);
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', onVisible);
    addEventListener('resize', layout);
    screen.orientation?.addEventListener?.('change', layout);
    $('pad-start').addEventListener('click', start);

    layout();
    goLandscape();
    keepAwake();
    sending = setInterval(send, 33);
    frame = requestAnimationFrame(draw);
  }

  function end() {
    clearInterval(sending);
    cancelAnimationFrame(frame);
    removeEventListener('devicemotion', tilt.read);
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) root.removeEventListener(type, onTouch);
    root.removeEventListener('mousedown', onMouse);
    removeEventListener('mouseup', onMouseUp);
    root.removeEventListener('contextmenu', stopDefault);
    removeEventListener('keydown', onKey);
    removeEventListener('keyup', onKey);
    removeEventListener('blur', releaseAll);
    document.removeEventListener('visibilitychange', onVisible);
    removeEventListener('resize', layout);
    screen.orientation?.removeEventListener?.('change', layout);
    $('pad-start').removeEventListener('click', start);
    wake?.release?.();
  }

  // ---- Input ----

  // Look at every finger each time, so thumbs can slide between buttons.
  function onTouch(event) {
    if (event.target.closest?.('#pad-start')) return; // leave the real button alone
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
  function onMouseUp() { touched.clear(); pressed(); }
  function onKey(event) {
    const name = KEYS[event.key];
    if (!name || (event.key === ' ' && event.target.closest?.('button'))) return; // Space still presses Start
    event.preventDefault();
    if (event.type === 'keydown') keyed.add(name); else keyed.delete(name);
    pressed();
  }
  function releaseAll() { touched.clear(); keyed.clear(); pressed(); }
  const stopDefault = (event) => event.preventDefault();

  function pressed() {
    for (const el of root.querySelectorAll('[data-press]')) el.classList.toggle('down', held(el.dataset.press));
    send(); // straight away, not on the next tick
  }

  function steering() {
    return Math.abs(steerButtons) > 0.01 || !tilt.live ? steerButtons : tilt.steer;
  }

  function send() {
    const want = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
    steerButtons += (want - steerButtons) * 0.35;
    room.send({ t: 'i', n: ++seq, s: +steering().toFixed(3), g: +held('gas'), b: +held('brake'), d: +held('drift') });
  }

  function start() { room.send({ t: 'start' }); }

  // ---- Display ----

  function showState() {
    const { phase, place, lap, laps, leader, leaderName, time } = state;
    root.dataset.phase = phase;
    window.party?.playing(phase !== 'lobby' && phase !== 'results');
    const big = $('pad-big'), status = $('pad-status');
    if (phase === 'lobby') { big.textContent = ''; status.textContent = swapped || (leader ? 'Start when everyone’s in' : `${leaderName} starts the race`); }
    if (phase === 'waiting') { big.textContent = ''; status.textContent = 'Race under way. You’re in the next one.'; }
    if (phase === 'countdown') { big.textContent = 'Ready'; status.textContent = 'Watch the big screen'; }
    if (phase === 'racing') { big.textContent = ordinal(place); status.textContent = `Lap ${lap} of ${laps}`; }
    if (phase === 'racing' && state.wet) { big.textContent = 'OH SHIT!'; status.textContent = 'Back in a moment'; }
    root.classList.toggle('wet', phase === 'racing' && !!state.wet);
    if (phase === 'done') { big.textContent = ordinal(place); status.textContent = time ? `Finished in ${time}` : 'Finished'; }
    if (phase === 'results') {
      big.textContent = place ? ordinal(place) : '';
      status.textContent = leader ? (time || 'Ready for another?') : `${leaderName} starts the next race`;
    }
    const canStart = leader && (phase === 'lobby' || phase === 'results');
    $('pad-start').hidden = !canStart;
    $('pad-start').textContent = phase === 'results' ? 'Race again' : 'Start race';
    root.dataset.drift = state.drift || 0;
    root.classList.toggle('boosting', !!state.boost);
    if (state.wet && !wasWet) navigator.vibrate?.([120, 60, 220]);
    wasWet = !!state.wet;
    if (state.bump) navigator.vibrate?.(Math.min(90, 20 + state.bump * 3));
  }

  function draw() {
    if (tilt.live) root.classList.remove('no-tilt'); // the sensor can be slow to start
    const angle = tilt.live && Math.abs(steerButtons) < 0.01 ? tilt.angle : steerButtons * 45;
    $('pad-wheel').style.transform = `rotate(${angle}deg)`;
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
      Object.assign(root.style, {
        width: `${h}px`, height: `${w}px`,
        left: `${(w - h) / 2}px`, top: `${(h - w) / 2}px`,
        transform: `rotate(${lastTurn}deg)`,
      });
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
  function onVisible() {
    if (document.visibilityState === 'visible') keepAwake(); else releaseAll();
  }
}
