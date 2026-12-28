// The caller's voice, where the browser has one, and chimes made on the spot with Web Audio.
import { letterOf } from './rules.js?v=1';

export function createSound() {
  let on = true;
  const speech = window.speechSynthesis && window.SpeechSynthesisUtterance ? window.speechSynthesis : null;
  function say(text) {
    if (!on || !speech) return;
    try {
      speech.cancel();
      const words = new window.SpeechSynthesisUtterance(text);
      words.lang = 'en-US';
      words.rate = 0.9;
      speech.speak(words);
    } catch { /* some TVs have the feature but no voices */ }
  }

  const Context = window.AudioContext || window.webkitAudioContext;
  const ctx = Context ? new Context() : null;
  let master = null;
  if (ctx) {
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(ctx.destination);
    const wake = () => { if (ctx.state !== 'running') ctx.resume().catch(() => {}); };
    wake();
    for (const type of ['pointerdown', 'keydown']) addEventListener(type, wake);
  }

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
    // Two knocks as the ball drops, then a chime that's higher for later letters.
    ball(n) {
      tone(240, { to: 150, length: 0.07, volume: 0.35, type: 'sine' });
      tone(280, { at: 0.11, to: 170, length: 0.06, volume: 0.25, type: 'sine' });
      const note = [392, 440, 523, 587, 659]['BINGO'.indexOf(letterOf(n))];
      tone(note, { at: 0.22, length: 0.5, volume: 0.2 });
    },
    close() { chord([784, 988], 0.09, { volume: 0.1 }); },
    start() { chord([392, 523, 659], 0.12, { length: 0.3 }); },
    bingo() { chord([523, 659, 784, 1047, 1319], 0.1, { length: 0.4, volume: 0.28 }); },
    win() { chord([523, 659, 784, 1047, 784, 1047], 0.13, { length: 0.35, volume: 0.28 }); },
    join() { chord([523, 784], 0.08); },
  };
  return {
    say,
    play(name, arg) { if (on && ctx && ctx.state === 'running') sounds[name](arg); },
    toggle() { on = !on; if (!on && speech) speech.cancel(); return on; },
  };
}
