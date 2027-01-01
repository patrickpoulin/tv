// The TV's sound: the kitchen's own noises, the tune that comes with the game, and songs people bring.
// Runs on the TV, so no ?. or ??.
import { playTune } from './tune.js?v=2';

export function createSound() {
  const Context = window.AudioContext || window.webkitAudioContext;
  const ctx = Context ? new Context() : null;
  let muted = false, master = null, noise = null, brought = null;
  if (ctx) {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 10;
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(limiter).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const wake = () => {
    if (ctx && ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
    if (brought && brought.blocked) brought.begin();
  };
  wake();
  // If the browser held sound back, the next click or key press lets it through.
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, wake);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

  function tone(freq, at, length, volume, type = 'triangle') {
    if (!ctx) return;
    const t = ctx.currentTime + at, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }
  const run = (notes, gap, volume) => notes.forEach((f, i) => tone(f, i * gap, gap * 2.4, volume));

  // A brought song plays through an ordinary audio element, which costs a TV far less memory than decoding it whole.
  function playBlob(url) {
    const el = new Audio();
    el.src = url;
    el.muted = muted;
    let guess = 0, guessAt = 0, fading = null;
    const me = {
      blocked: false,
      begin() {
        me.blocked = false;
        const going = el.play();
        if (going) going.catch((err) => { if (err.name === 'NotAllowedError') me.blocked = true; else if (err.name !== 'AbortError') me.broken = true; });
      },
      run() {},
      // The element's own clock can move in jumps, so run a smooth one beside it and keep pulling it into line.
      time() {
        const now = performance.now(), real = el.currentTime;
        if (el.paused || el.readyState < 3) { guess = real; guessAt = now; return real; }
        guess += (now - guessAt) / 1000;
        guessAt = now;
        const off = real - guess;
        guess += Math.abs(off) > 0.12 ? off : off * 0.05;
        return guess;
      },
      held: () => me.blocked,
      ended: () => el.ended || me.broken || !!el.error,
      stop(fade = 0.1) {
        if (fading) return;
        let left = 10;
        fading = setInterval(() => { left--; el.volume = Math.max(0, left / 10); if (left <= 0) { clearInterval(fading); el.pause(); el.removeAttribute('src'); el.load(); if (brought === me) brought = null; } }, fade * 100);
      },
      mute(on) { el.muted = on; },
    };
    me.begin();
    return me;
  }
  // No sound at all on this browser? Keep time anyway.
  function silent() { const start = performance.now(); return { run() {}, time: () => (performance.now() - start) / 1000, held: () => false, stop() {} }; }

  return {
    ctx,
    // `song` is { url } for a brought one, or without one the tune that comes with the game.
    play(song) {
      if (song.url) { brought = playBlob(song.url); return brought; }
      return ctx ? playTune(ctx, master, noise) : silent();
    },
    joined() { run([392, 494], 0.09, 0.2); },
    ready() { run([587, 740, 880], 0.09, 0.2); },
    rated(key) { if (key === 'sizzling') run([1175, 1480, 1760], 0.05, 0.09); else if (key === 'hot') run([988, 1175], 0.05, 0.07); },
    star() { run([880, 1319], 0.08, 0.16); },
    done() { run([440, 554, 659, 880, 659, 880], 0.13, 0.2); },
    mute(on) { muted = on; if (ctx) master.gain.setTargetAtTime(on ? 0 : 0.8, ctx.currentTime, 0.02); if (brought) brought.mute(on); },
  };
}
