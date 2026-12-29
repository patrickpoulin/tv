// Every sound is made on the spot with Web Audio, so there are no files to load.
// Like the renderer, this reads the round and never changes it.

export function createSound(ctx) {
  // Everything goes through a limiter, so a pile-up doesn't distort.
  const master = ctx.createGain(), limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  master.gain.value = 0.7;
  master.connect(limiter).connect(ctx.destination);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  let round = null, lastCount = 0;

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
  function burst(freq, { at = 0, length = 0.2, volume = 0.3, to = freq, q = 1, type = 'bandpass' } = {}) {
    const t = ctx.currentTime + at, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    source.buffer = noise;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    source.connect(filter).connect(envelope(t, length, volume));
    source.start(t, Math.random());
    source.stop(t + length + 0.05);
  }

  // A goat: a buzzy note that wobbles, through a mouth that opens.
  function bleat({ at = 0, pitch = 420, length = 0.5, volume = 0.3, to = 0.85 } = {}) {
    const t = ctx.currentTime + at, osc = ctx.createOscillator(), wobble = ctx.createOscillator(), depth = ctx.createGain(), shiver = ctx.createGain(), chop = ctx.createGain(), mouth = ctx.createBiquadFilter();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(pitch, t);
    osc.frequency.linearRampToValueAtTime(pitch * to, t + length);
    wobble.frequency.value = 17;
    depth.gain.value = pitch * 0.06;
    shiver.gain.value = 0.4;
    chop.gain.value = 0.6;
    wobble.connect(depth).connect(osc.frequency);
    wobble.connect(shiver).connect(chop.gain);
    mouth.type = 'bandpass';
    mouth.Q.value = 1.6;
    mouth.frequency.setValueAtTime(700, t);
    mouth.frequency.linearRampToValueAtTime(1500, t + 0.09);
    osc.connect(mouth).connect(chop).connect(envelope(t, length, volume));
    osc.start(t); wobble.start(t);
    osc.stop(t + length + 0.05); wobble.stop(t + length + 0.05);
  }
  function honk({ at = 0, pitch = 330, volume = 0.3 } = {}) {
    for (const [ratio, wait, length] of [[1, 0, 0.1], [1.45, 0.09, 0.22]]) {
      const t = ctx.currentTime + at + wait, osc = ctx.createOscillator(), nose = ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(pitch * ratio, t);
      osc.frequency.linearRampToValueAtTime(pitch * ratio * 0.88, t + length);
      nose.type = 'bandpass';
      nose.Q.value = 3;
      nose.frequency.value = 950;
      osc.connect(nose).connect(envelope(t, length, volume * 1.6));
      osc.start(t);
      osc.stop(t + length + 0.05);
    }
  }
  const run = (notes, gap, options) => notes.forEach((f, n) => tone(f, Object.assign({ at: n * gap, length: gap * 2 }, options)));
  const voiceOf = (slot) => 340 + slot * 70; // each goat has its own voice

  const EVENTS = {
    eat(e) { burst(1700, { length: 0.05, volume: 0.22, q: 2 }); burst(1300, { at: 0.07, length: 0.05, volume: 0.18, q: 2 }); if (e.full) run([659, 988], 0.07, { volume: 0.13 }); },
    charge(e) { burst(500, { length: 0.4, volume: 0.35, to: 2400 }); bleat({ pitch: voiceOf(e.slot) * 1.25, length: 0.3, volume: 0.28, to: 1.2 }); },
    smash() { burst(900, { length: 0.35, volume: 0.6, to: 250 }); for (let i = 0; i < 5; i++) burst(2400 - i * 250, { at: 0.03 + i * 0.045, length: 0.05, volume: 0.22, q: 5 }); },
    thud() { tone(130, { length: 0.16, volume: 0.45, to: 55, type: 'sine' }); },
    bounce() { tone(190, { length: 0.13, volume: 0.35, to: 330, type: 'square' }); tone(240, { at: 0.03, length: 0.1, volume: 0.2, to: 110 }); },
    dizzy(e) { tone(920, { length: 0.09, volume: 0.4, to: 600, type: 'square' }); bleat({ at: 0.08, pitch: voiceOf(e.slot), length: 0.45, volume: 0.25, to: 0.6 }); },
    hatdrop() { run([784, 988, 1175, 1568], 0.08, { volume: 0.15 }); },
    hat(e) { run([392, 523, 659, 784, 1047], 0.06, { volume: 0.2, type: 'square' }); bleat({ at: 0.2, pitch: voiceOf(e.slot) * 0.5, length: 0.7, volume: 0.5, to: 0.9 }); },
    hatoff() { run([784, 587, 440], 0.07, { volume: 0.13 }); },
    hatknock() { tone(300, { length: 0.35, volume: 0.35, to: 1300, type: 'triangle' }); burst(600, { length: 0.12, volume: 0.4 }); },
    landed() { honk({ pitch: 300, volume: 0.3 }); },
    shoo() { honk({ pitch: 420, volume: 0.3 }); for (let i = 0; i < 4; i++) burst(700, { at: 0.1 + i * 0.09, length: 0.06, volume: 0.25 }); },
    wild() { [0, 0.22, 0.44].forEach((at, i) => honk({ at, pitch: 300 + i * 50, volume: 0.4 })); },
    out(e) {
      if (e.by === null) honk({ pitch: 280, volume: 0.45 }); else tone(110, { length: 0.25, volume: 0.55, to: 45, type: 'sine' });
      burst(400, { length: 0.15, volume: 0.45 });
      bleat({ at: 0.1, pitch: voiceOf(e.slot) * 1.1, length: 0.9, volume: 0.4, to: 0.45 });
    },
    over(e) { if (e.slot !== null) [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.42]].forEach(([f, at], n) => { tone(f, { at: 0.5 + at, length: n === 3 ? 0.7 : 0.2, volume: 0.24, type: 'sawtooth' }); tone(f / 2, { at: 0.5 + at, length: 0.25, volume: 0.2 }); }); else run([392, 370, 349, 330], 0.18, { volume: 0.2 }); },
  };

  // Call once a frame.
  function follow(current) {
    if (current !== round) { round = current; lastCount = 4; }
    const count = round.phase === 'countdown' ? Math.min(3, Math.ceil(round.countdown)) : 0;
    if (count < lastCount) {
      if (count > 0) tone(392, { length: 0.18, volume: 0.3 }); else bleat({ pitch: 520, length: 0.6, volume: 0.4 });
      lastCount = count;
    }
    for (const e of round.events) if (EVENTS[e.type]) EVENTS[e.type](e);
  }
  function champion() {
    [[392, 0], [523, 0.14], [659, 0.28], [784, 0.42], [659, 0.62], [784, 0.76], [1047, 0.95]].forEach(([f, at], n) => {
      const length = n === 6 ? 1 : 0.24;
      tone(f, { at, length, volume: 0.24, type: 'sawtooth' });
      tone(f / 2, { at, length, volume: 0.22 });
    });
    [0, 1, 2, 3].forEach((i) => bleat({ at: 1.3 + i * 0.16, pitch: voiceOf(i), length: 0.6, volume: 0.22 }));
  }

  return {
    follow,
    output: master,
    champion,
    joined(slot) { bleat({ pitch: voiceOf(slot), length: 0.5, volume: 0.35 }); },
    mute(on) { master.gain.setTargetAtTime(on ? 0 : 0.7, ctx.currentTime, 0.02); },
  };
}
