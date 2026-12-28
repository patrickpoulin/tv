// Every sound is made on the spot with Web Audio, so there are no files to load.
// Like the renderer, this reads the race and never changes it.

export function createSound(ctx) {
  // Everything goes through a limiter, so four bikes at once don't distort.
  const master = ctx.createGain(), limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  master.gain.value = 0.7;
  master.connect(limiter).connect(ctx.destination);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  let voices = [], race = null, lastCount = 0, raceOver = false;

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

  // A small two-stroke: a buzz whose note climbs with speed and jumps when the back wheel leaves the ground.
  function createVoice(index) {
    const low = ctx.createOscillator(), high = ctx.createOscillator(), body = ctx.createBiquadFilter(), highLevel = ctx.createGain(), engine = ctx.createGain();
    low.type = 'sawtooth';
    high.type = 'square';
    highLevel.gain.value = 0.4;
    body.type = 'bandpass';
    body.Q.value = 0.8;
    engine.gain.value = 0;
    low.connect(body);
    high.connect(highLevel).connect(body);
    body.connect(engine).connect(master);
    low.start();
    high.start();
    return {
      run(b, share, over) {
        const t = ctx.currentTime, set = (param, value, lag) => param.setTargetAtTime(value, t, lag);
        const gears = Math.min(3.99, b.v / 7.5), gear = Math.floor(gears), within = gears - gear;
        let pitch = 62 + gear * 14 + within * 52 + index * 4;
        if (b.gas && b.v < 1) pitch = 130 + index * 5;
        if (b.air && b.gas) pitch *= 1.35;
        if (b.turbo) pitch *= 1.15;
        const loud = b.down || b.stalled ? 0 : b.finishTime !== null ? 0.03 : b.gas ? 0.17 + (b.turbo ? 0.05 : 0) : 0.07;
        set(low.frequency, pitch, 0.05);
        set(high.frequency, pitch * 2.01, 0.05);
        set(body.frequency, 420 + pitch * 4, 0.06);
        set(engine.gain, over ? 0 : loud * share, over ? 0.6 : 0.05);
      },
      stop() {
        const t = ctx.currentTime;
        engine.gain.setTargetAtTime(0, t, 0.1);
        low.stop(t + 0.8);
        high.stop(t + 0.8);
      },
    };
  }
  function clear() { for (const v of voices) v.voice.stop(); voices = []; }

  const EVENTS = {
    land(e, s) {
      burst(260, { length: 0.13, volume: Math.min(0.5, 0.2 + e.impact * 0.02) * s, to: 90, type: 'lowpass' });
      if (e.flips) [523, 659, 784, 1047].forEach((f, n) => tone(f, { at: n * 0.07, length: 0.2, volume: 0.22 * s }));
      else if (e.clean) [659, 988].forEach((f, n) => tone(f, { at: n * 0.07, length: 0.16, volume: 0.16 * s }));
    },
    crash(e, s) {
      burst(500, { length: 0.5, volume: 0.7 * s, to: 90, type: 'lowpass' });
      [0.05, 0.22, 0.34].forEach((at, n) => burst(1900 - n * 400, { at, length: 0.09, volume: 0.3 * s, q: 6 }));
      tone(330, { at: 0.1, length: 0.6, volume: 0.14 * s, to: 80, type: 'sawtooth' });
    },
    log(e, s) { tone(210, { length: 0.12, volume: 0.45 * s, to: 90, type: 'square' }); burst(900, { length: 0.08, volume: 0.4 * s, q: 3 }); },
    mud(e, s) { burst(420, { length: 0.35, volume: 0.5 * s, to: 140, type: 'lowpass' }); tone(150, { at: 0.05, length: 0.2, volume: 0.2 * s, to: 70, type: 'sine' }); },
    melt(e, s) { burst(2600, { length: 0.4, volume: 0.4 * s, to: 700, type: 'highpass' }); },
    hot(e, s) { burst(5000, { length: 1.3, volume: 0.35 * s, to: 1800, type: 'highpass' }); tone(260, { length: 0.7, volume: 0.22 * s, to: 60, type: 'sawtooth' }); },
    bump(e, s) { tone(160, { length: 0.1, volume: 0.3 * s, to: 80, type: 'square' }); },
    finish(e, s) { [523, 659, 784].forEach((f, n) => tone(f, { at: n * 0.11, length: 0.3, volume: 0.26 * s })); },
  };

  // Call once a frame.
  function follow(current) {
    if (current !== race) {
      clear();
      race = current;
      lastCount = 4;
      raceOver = false;
      voices = race.bikes.map((b, i) => ({ slot: b.slot, voice: createVoice(i) }));
    }
    const count = race.phase === 'countdown' ? Math.min(3, Math.ceil(race.countdown)) : 0;
    if (count < lastCount) {
      if (count > 0) { tone(392, { length: 0.2, volume: 0.35 }); tone(784, { length: 0.1, volume: 0.12 }); } else { tone(784, { length: 0.6, volume: 0.4 }); tone(1175, { length: 0.6, volume: 0.2 }); }
      lastCount = count;
    }
    const people = race.bikes.filter((b) => b.bot === undefined).length || 1;
    race.bikes.forEach((b, i) => {
      const share = (b.bot === undefined ? 1 : 0.3) / Math.sqrt(people);
      voices[i].voice.run(b, share, race.phase === 'finished');
      if (b.bot !== undefined) return; // computer riders keep their crashes to themselves
      for (const e of b.events) if (EVENTS[e.type]) EVENTS[e.type](e, Math.max(0.6, share));
    });
    if (race.phase === 'finished' && !raceOver) {
      raceOver = true;
      [[392, 0], [494, 0.14], [587, 0.28], [784, 0.42], [659, 0.7], [784, 0.84], [988, 0.98]].forEach(([f, at], n, all) => {
        const length = n === all.length - 1 ? 0.9 : 0.24;
        tone(f, { at, length, volume: 0.24, type: 'sawtooth' });
        tone(f / 2, { at, length, volume: 0.22 });
      });
    }
  }

  return {
    follow,
    output: master,
    joined(slot) { [392, 494 + slot * 50].forEach((f, n) => tone(f, { at: n * 0.09, length: 0.2, volume: 0.22 })); },
    quiet() { clear(); race = null; },
    mute(on) { master.gain.setTargetAtTime(on ? 0 : 0.7, ctx.currentTime, 0.02); },
  };
}
