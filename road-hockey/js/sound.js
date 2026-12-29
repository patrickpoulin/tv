// Every sound is made on the spot with Web Audio, so there are no files to load.
export function createSound(ctx) {
  const master = ctx.createGain(), limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  master.gain.value = 0.7;
  master.connect(limiter).connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  function envelope(t, length, volume) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    gain.connect(master);
    return gain;
  }
  function tone(freq, { at = 0, length = 0.15, volume = 0.2, type = 'triangle', to = freq } = {}) {
    const t = ctx.currentTime + at, osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    osc.connect(envelope(t, length, volume));
    osc.start(t);
    osc.stop(t + length + 0.05);
  }
  function burst(freq, { at = 0, length = 0.2, volume = 0.3, to = freq, q = 1 } = {}) {
    const t = ctx.currentTime + at, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    source.connect(filter).connect(envelope(t, length, volume));
    source.start(t, Math.random());
    source.stop(t + length + 0.05);
  }
  const run = (notes, gap, options) => notes.forEach((f, n) => tone(f, Object.assign({ at: n * gap, length: gap * 2 }, options)));

  const EVENTS = {
    shot(e) { burst(1900, { length: 0.07, volume: 0.7, q: 2 }); tone(260, { length: 0.08, volume: 0.35, to: 120, type: 'square' }); burst(700, { at: 0.04, length: 0.25 + 0.1 * e.level, volume: 0.12 + 0.05 * e.level, to: 1600 }); },
    save() { tone(150, { length: 0.16, volume: 0.6, to: 60, type: 'sine' }); burst(900, { length: 0.09, volume: 0.4 }); run([659, 880], 0.08, { at: 0.1, volume: 0.16 }); },
    goal() { burst(2600, { length: 0.35, volume: 0.25, to: 900 }); tone(233, { at: 0.08, length: 0.6, volume: 0.22, type: 'sawtooth' }); tone(294, { at: 0.08, length: 0.6, volume: 0.18, type: 'sawtooth' }); },
    car() { for (const at of [0.1, 0.4]) { tone(392, { at, length: 0.2, volume: 0.16, type: 'square' }); tone(494, { at, length: 0.2, volume: 0.14, type: 'square' }); } burst(180, { at: 0.6, length: 2.2, volume: 0.5, to: 420, q: 0.7 }); },
  };
  return {
    play(e) { if (EVENTS[e.type]) EVENTS[e.type](e); },
    joined() { run([392, 523], 0.09, { volume: 0.2 }); },
    ready() { run([523, 659, 784], 0.1, { volume: 0.2 }); },
    done() { run([392, 523, 659, 784, 659, 784, 1047], 0.14, { volume: 0.22, type: 'sawtooth' }); },
    mute(on) { master.gain.setTargetAtTime(on ? 0 : 0.7, ctx.currentTime, 0.02); },
  };
}
