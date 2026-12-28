// The caller's voice, a recording that ships with the game, plus chimes and music made on the spot
// with Web Audio.
import { letterOf } from './rules.js?v=2';
import { NUMBERS, PHRASES } from './clips.js?v=2';
import { createParty } from './party.js?v=2';

const LOUD = 0.8;

export function createSound() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return { play() {}, say: () => 0, busy: () => 0, party() {}, toggle: () => false };
  const ctx = new Context();
  const master = ctx.createGain();
  master.gain.value = LOUD;
  master.connect(ctx.destination);
  const wake = () => { if (ctx.state !== 'running') ctx.resume().catch(() => {}); };
  wake();
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, wake);

  // ---- The voice ----

  let recording = null, speaking = null;
  (function load(tries) {
    fetch('voice/caller.mp3?v=2')
      .then((response) => { if (!response.ok) throw new Error(`Voice: ${response.status}`); return response.arrayBuffer(); })
      .then((data) => new Promise((resolve, reject) => ctx.decodeAudioData(data, resolve, reject)))
      .then((buffer) => { recording = buffer; })
      .catch((err) => { console.warn(err); if (tries) setTimeout(load, 3000, tries - 1); });
  }(3));

  // Takes a number from 1 to 75, or the name of a phrase, some of which have a few versions.
  // Cuts off whatever was being said. Returns how many seconds from now it finishes.
  const turn = {};
  let until = 0;
  function say(what, delay = 0) {
    let clip = NUMBERS[what - 1];
    if (!clip) {
      turn[what] = ((turn[what] || 0) + 1) % PHRASES[what].length;
      clip = PHRASES[what][turn[what]];
    }
    if (!recording || ctx.state !== 'running') return 0;
    if (speaking) speaking.stop();
    speaking = ctx.createBufferSource();
    speaking.buffer = recording;
    speaking.connect(master);
    // The gaps between phrases leave room for players that start an mp3 a touch late.
    speaking.start(ctx.currentTime + delay, clip[0] - 0.03, clip[1] + 0.1);
    until = ctx.currentTime + delay + clip[1];
    return delay + clip[1];
  }

  // ---- Chimes ----

  function tone(freq, { at = 0, length = 0.18, volume = 0.2, to = freq, type = 'triangle' } = {}) {
    const t = ctx.currentTime + at, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }
  const chord = (notes, gap, options) => notes.forEach((f, i) => tone(f, { at: i * gap, ...options }));

  const sounds = {
    // Two knocks as the ball drops, then a soft chime under the voice that's higher for later letters.
    ball(n) {
      tone(240, { to: 150, length: 0.07, volume: 0.35, type: 'sine' });
      tone(280, { at: 0.11, to: 170, length: 0.06, volume: 0.25, type: 'sine' });
      tone([392, 440, 523, 587, 659]['BINGO'.indexOf(letterOf(n))], { at: 0.2, length: 0.4, volume: 0.1 });
    },
    close() { chord([784, 988, 784, 988, 1175], 0.09, { volume: 0.12 }); },
    start() { chord([392, 523, 659], 0.12, { length: 0.3 }); },
    bingo() { chord([523, 659, 784, 1047, 1319], 0.1, { length: 0.4, volume: 0.24 }); },
    join() { chord([523, 784], 0.08); },
  };

  const music = createParty(ctx, master);
  let on = true;
  return {
    say,
    busy: () => Math.max(0, until - ctx.currentTime), // seconds of talking still to go
    play(name, arg) { if (ctx.state === 'running') sounds[name](arg); },
    party(playing, delay) { if (playing) music.start(delay); else music.stop(); },
    toggle() {
      on = !on;
      master.gain.value = on ? LOUD : 0;
      return on;
    },
  };
}
