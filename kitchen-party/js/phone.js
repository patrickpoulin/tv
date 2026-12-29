// The phone: picks the song, then stands by the TV, watches one player, and sends the TV where their body is.
import { joinRoom } from './net.js?v=1';
import { COLORS, makeLook } from './players.js?v=1';
import { sendSong } from './share.js?v=1';
import { believable, pack, turnedAspect, uprightTurns } from './body.js?v=1';

const $ = (id) => document.getElementById(id);
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
const CAMERA_ERRORS = {
  NotAllowedError: 'This page isn’t allowed to use the camera. Allow it in your browser’s settings for this site, then try again.',
  NotFoundError: 'This phone doesn’t seem to have a camera to use.',
  NotReadableError: 'Another app is using the camera. Close it and try again.',
  NotSupportedError: 'This browser can’t use the camera here. Open the published site in Safari or Chrome.',
};

export function startPhone(code, wanted, page) {
  const root = $('pad'), video = $('camera'), overlay = $('overlay'), draw = overlay.getContext('2d');
  let everJoined = false, seq = 0, state = { phase: 'lobby' }, heardAt = 0;
  let stream = null, tracker = null, turns = 0, leaning = 0, leaningSince = 0, wake = null, over = false;
  let sender = null, busy = '';
  let looks = []; // { now, took } for the last second

  const room = joinRoom(code, wanted, {
    status(status) {
      if (status === 'connecting') return;
      if (status === 'joined') {
        if (!everJoined) { everJoined = true; keepAwake(); }
        root.classList.remove('lost');
        page.joined();
        showState();
      } else if (status === 'lost') { root.classList.add('lost'); showState(); } else {
        end();
        page.failed(status);
      }
    },
    message(msg) {
      if (msg.t === 'welcome') {
        const me = makeLook(wanted.name, COLORS[msg.color] ? msg.color : wanted.color);
        root.style.setProperty('--me', me.color);
        root.style.setProperty('--me-ink', me.ink);
        $('pad-name').textContent = me.name;
        seq = 0; // the TV starts counting afresh after a reconnect
      } else if (msg.t === 'got') { if (sender) sender.got(msg); } else if (msg.t === 's') { heardAt = performance.now(); state = msg; showState(); }
    },
  });

  // ---- Song ----

  $('house').onclick = () => { stopSending(); $('song-error').textContent = ''; room.send({ t: 'house' }); };
  for (const input of document.querySelectorAll('[name="length"]')) input.onchange = () => room.send({ t: 'short', on: input.value === 'short' });
  $('own').onchange = async () => {
    const file = $('own').files[0];
    $('own').value = '';
    if (!file) return;
    stopSending();
    $('song-error').textContent = '';
    const mine = sender = { got() {}, stop() {} };
    const working = (text) => { if (sender === mine || busy) { busy = text; showSong(); } };
    try {
      const { readSong } = await import('./pick.js?v=1');
      const { bytes, about } = await readSong(file, working);
      if (sender !== mine || over) return; // they chose something else meanwhile
      busy = 'Sending it to the TV';
      showSong();
      sender = sendSong((msg) => room.send(msg), bytes, about, {
        progress: (n) => { busy = `Sending it to the TV, ${Math.round(n * 100)}%`; showSong(); },
        done: () => { sender = null; busy = ''; showSong(); },
      });
    } catch (err) { if (sender === mine) { sender = null; busy = ''; $('song-error').textContent = err.message; showSong(); } }
  };
  $('end').onclick = () => room.send({ t: 'end' });
  function stopSending() { if (sender) sender.stop(); sender = null; busy = ''; showSong(); }
  function showSong() {
    root.classList.toggle('leads', !!state.leads);
    root.dataset.phase = state.phase;
    $('song-now').textContent = busy || state.song || '';
    $('song-now').classList.toggle('busy', !!busy);
    $('house').hidden = !state.own && !busy;
    $('lengths').hidden = !state.long || !!busy;
    const pick = document.querySelector(`[name="length"][value="${state.short ? 'short' : 'full'}"]`);
    if (pick && !pick.checked) pick.checked = true;
  }

  // ---- Camera ----

  $('camera-on').onclick = turnOn;
  $('switch').onclick = async () => {
    if (!tracker) return;
    $('switch').disabled = true;
    $('stats').textContent = 'Switching';
    await tracker.switch();
    $('switch').disabled = false;
  };

  async function turnOn() {
    $('camera-on').disabled = true;
    $('camera-error').textContent = '';
    say('Starting the camera');
    try {
      const { openCamera, loadFiles, track } = await import('./camera.js?v=1');
      // Ask first, while the tap still counts, then fetch the tracking files.
      stream = await openCamera(video);
      if (over) { stopCamera(); return; }
      root.dataset.stage = 'camera';
      say('Loading body tracking');
      const files = await loadFiles((n) => say(`Loading body tracking, ${n}%`));
      say('Getting ready');
      tracker = await track(video, files, 'GPU', seen, broke);
      if (over) { stopCamera(); return; }
      root.dataset.stage = 'tracking';
      showState();
    } catch (err) { broke(err); }
  }
  function broke(err) {
    console.error(err);
    stopCamera();
    root.dataset.stage = 'off';
    $('camera-on').disabled = false;
    $('camera-on').textContent = 'Try again';
    $('pad-status').textContent = '';
    $('camera-error').textContent = CAMERA_ERRORS[err?.name] || `Body tracking didn’t start. Check your connection and try again. (${err?.message || err})`;
  }
  function stopCamera() {
    tracker?.stop();
    tracker = null;
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
  }

  // One camera picture, tracked.
  function seen(marks, { aspect, took, at }) {
    const now = performance.now(), found = marks && believable(marks);
    looks = looks.filter((l) => now - l.now < 1000);
    looks.push({ now, took });
    if (found) settleTurn(uprightTurns(marks, aspect), now);
    const msg = { t: 'p', n: ++seq, w: turnedAspect(aspect, turns), b: found ? pack(marks, aspect, turns) : null, a: Math.round(performance.now() - at), k: Math.round(took), g: tracker?.using === 'GPU' };
    // The TV's own clock back again, and how long it waited here, so it can time the trip.
    if (Number.isFinite(state.now)) Object.assign(msg, { e: state.now, h: Math.round(performance.now() - heardAt) });
    room.send(msg);
    sketch(found ? marks : null);
  }
  // Which way up the picture is, for a phone with its rotation locked. It only changes when it has
  // looked different for a while and nobody is playing, so a dance move isn't mistaken for a turned phone.
  function settleTurn(now, time) {
    if (now === turns || state.phase === 'dance') { leaning = turns; return; }
    if (now !== leaning) { leaning = now; leaningSince = time; }
    if (time - leaningSince > 700) turns = now;
  }

  function sketch(marks) {
    const w = video.videoWidth, h = video.videoHeight;
    if (overlay.width !== w || overlay.height !== h) { overlay.width = w; overlay.height = h; }
    draw.clearRect(0, 0, w, h);
    if (!marks) return;
    draw.lineWidth = Math.max(w, h) / 70;
    draw.lineCap = 'round';
    draw.strokeStyle = getComputedStyle(root).getPropertyValue('--hot');
    draw.beginPath();
    for (const [a, b] of BONES) { draw.moveTo(marks[a].x * w, marks[a].y * h); draw.lineTo(marks[b].x * w, marks[b].y * h); }
    draw.stroke();
  }

  // ---- Display ----

  const say = (text) => { $('pad-status').textContent = text; };
  function showState() {
    const playing = state.phase === 'dance';
    window.party?.playing(playing);
    if (root.classList.contains('lost')) { say('Reconnecting to the TV'); return; }
    showSong();
    if (!tracker) return;
    say(playing ? 'Dancing. Watch the TV.' : state.hint || 'Stand the phone up by the TV, then step back.');
  }
  const stats = setInterval(() => {
    if (!tracker || !looks.length || $('switch').disabled) return;
    const now = performance.now(), fresh = looks.filter((l) => now - l.now < 1000);
    const took = fresh.reduce((sum, l) => sum + l.took, 0) / (fresh.length || 1);
    $('stats').textContent = `${fresh.length} a second, ${Math.round(took)} ms each, on the ${tracker.using === 'GPU' ? 'graphics chip' : 'processor'}`;
  }, 500);

  // The TV gives up on a phone that says nothing, and there's nothing else to say until the camera is on.
  const beat = setInterval(() => room.send({ t: 'here' }), 1000);

  async function keepAwake() {
    if (document.hidden) return;
    try { wake = await navigator.wakeLock.request('screen'); } catch { /* not supported here */ }
  }
  // Leaving the page can end the camera for good, so start it again on the way back.
  async function back() {
    if (document.hidden) return;
    keepAwake();
    if (!stream) return;
    if (stream.getVideoTracks().some((t) => t.readyState === 'ended')) {
      try { const { openCamera } = await import('./camera.js?v=1'); stream = await openCamera(video); } catch (err) { broke(err); }
    } else video.play().catch(() => {});
  }
  document.addEventListener('visibilitychange', back);

  function end() {
    over = true;
    if (sender) sender.stop();
    clearInterval(stats);
    clearInterval(beat);
    document.removeEventListener('visibilitychange', back);
    wake?.release?.();
    stopCamera();
  }
  addEventListener('pagehide', stopCamera);

  root.dataset.stage = 'off';
}
