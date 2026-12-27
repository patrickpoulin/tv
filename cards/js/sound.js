// Table sounds, made on the spot with Web Audio, so there are no files to load.
export function createSound() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return { play() {}, toggle: () => false };
  const ctx = new Context();
  const master = ctx.createGain();
  master.gain.value = 0.6;
  master.connect(ctx.destination);
  const wake = () => { if (ctx.state !== 'running') ctx.resume().catch(() => {}); };
  wake();
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, wake);

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  function envelope(t, length, volume) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    gain.connect(master);
    return gain;
  }
  function tone(freq, { at = 0, length = 0.18, volume = 0.2, to = freq, type = 'triangle' } = {}) {
    const t = ctx.currentTime + at, osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    osc.connect(envelope(t, length, volume));
    osc.start(t);
    osc.stop(t + length + 0.05);
  }
  function flick(at = 0, volume = 0.5, freq = 1800) {
    const t = ctx.currentTime + at, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(freq / 3, t + 0.09);
    source.connect(filter).connect(envelope(t, 0.1, volume));
    source.start(t, Math.random() * 0.8);
    source.stop(t + 0.15);
  }
  const chord = (notes, gap, options) => notes.forEach((f, i) => tone(f, { at: i * gap, ...options }));

  const sounds = {
    play() { flick(0.28, 0.7); tone(170, { at: 0.3, to: 90, length: 0.09, volume: 0.35, type: 'sine' }); },
    draw(n) { for (let i = 0; i < Math.min(n, 7); i++) flick(i * 0.11, 0.4, 2400); if (n > 1) tone(220, { at: 0.1, to: 110, length: 0.4, volume: 0.22 }); },
    deal() { for (let i = 0; i < 14; i++) flick(i * 0.07, 0.35, 2400); },
    skip() { tone(520, { at: 0.35, to: 260, length: 0.2 }); },
    reverse() { tone(300, { at: 0.35, to: 600, length: 0.14 }); tone(600, { at: 0.5, to: 300, length: 0.16 }); },
    color() { chord([392, 494, 587], 0.06); },
    call() { chord([659, 880, 1175], 0.09, { volume: 0.28 }); },
    catch() { chord([440, 349, 262], 0.12, { volume: 0.28 }); },
    challenge() { chord([330, 311, 330, 311], 0.08); },
    win() { chord([523, 659, 784, 1047, 784, 1047], 0.13, { length: 0.35, volume: 0.28 }); },
    join() { chord([523, 784], 0.08); },
  };
  let on = true;
  return {
    play(name, arg) { if (on && ctx.state === 'running') sounds[name] && sounds[name](arg); },
    toggle() { on = !on; return on; },
  };
}
