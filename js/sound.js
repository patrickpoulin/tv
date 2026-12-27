// Every sound is made on the spot with Web Audio, so there are no files to load.
// Like the renderer, this reads the race and never changes it.

const ENGINE_IDLE = 48, ENGINE_TOP = 175; // Hz

export function createSound(ctx) {
  // Everything goes through a limiter, so four karts at once don't distort.
  const master = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  master.gain.value = 0.7;
  master.connect(limiter).connect(ctx.destination);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  let voices = [], race = null, lastCount = 0, raceOver = false;

  // ---- One-off sounds ----

  function tone(freq, { at = 0, length = 0.15, volume = 0.2, type = 'triangle', to = freq, pan = 0 } = {}) {
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    osc.connect(envelope(t, length, volume, pan));
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  function burst(freq, { length = 0.2, volume = 0.3, to = freq, q = 1, type = 'bandpass', pan = 0 } = {}) {
    const t = ctx.currentTime;
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    source.buffer = noise;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    source.connect(filter).connect(envelope(t, length, volume, pan));
    source.start(t, Math.random());
    source.stop(t + length + 0.05);
  }

  function envelope(t, length, volume, pan) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    gain.connect(panner(pan)).connect(master);
    return gain;
  }

  function panner(pan) {
    if (!ctx.createStereoPanner) return ctx.createGain(); // older TV browsers
    const node = ctx.createStereoPanner();
    node.pan.value = pan;
    return node;
  }

  // ---- A kart's running sounds: engine and tyres ----

  function createVoice(slot, pan) {
    const out = panner(pan);
    out.connect(master);

    const low = ctx.createOscillator(), high = ctx.createOscillator();
    low.type = 'sawtooth';
    high.type = 'square';
    const highLevel = ctx.createGain(), tone = ctx.createBiquadFilter(), engine = ctx.createGain();
    highLevel.gain.value = 0.35;
    tone.type = 'lowpass';
    engine.gain.value = 0;
    low.connect(tone);
    high.connect(highLevel).connect(tone);
    tone.connect(engine).connect(out);

    const tyres = ctx.createBufferSource(), squeal = ctx.createBiquadFilter(), skid = ctx.createGain();
    tyres.buffer = noise;
    tyres.loop = true;
    squeal.type = 'bandpass';
    skid.gain.value = 0;
    tyres.connect(squeal).connect(skid).connect(out);

    low.start();
    high.start();
    tyres.start(0, slot * 0.4);

    return {
      slot, pan, level: 0, boost: 0, lap: 1, done: false, hitAt: -1, airborne: false, sunk: false,
      run(k, share, over) {
        const t = ctx.currentTime;
        const set = (param, value, lag = 0.06) => param.setTargetAtTime(value, t, lag);
        const pace = Math.min(1.3, Math.abs(k.speed) / 32);
        // Three gears: the note climbs, drops back, and climbs again.
        const gear = Math.min(2, Math.floor(pace * 3)), within = pace * 3 - gear;
        const pitch = ENGINE_IDLE + (ENGINE_TOP - ENGINE_IDLE) * (gear * 0.2 + within * 0.45)
          + slot * 3; // a slightly different note for each kart
        set(low.frequency, pitch);
        set(high.frequency, pitch * 1.5);
        set(tone.frequency, 260 + pace * 1100);
        // Hush once the race is over, so people can talk over the results.
        set(engine.gain, over ? 0 : (k.finishTime === null ? 0.1 + pace * 0.1 : 0.05) * share, over ? 0.6 : 0.06);

        const sliding = k.driftDir && k.speed > 8 && !k.airborne, rough = k.offRoad && Math.abs(k.speed) > 3;
        set(squeal.frequency, sliding ? 1500 + k.driftLevel * 350 : 320, 0.04);
        set(squeal.Q, sliding ? 5 : 0.8, 0.04);
        set(skid.gain, (over ? 0 : sliding ? 0.32 : rough ? 0.16 : 0) * share, 0.04);
      },
      stop() {
        const t = ctx.currentTime;
        engine.gain.setTargetAtTime(0, t, 0.1);
        skid.gain.setTargetAtTime(0, t, 0.05);
        for (const node of [low, high, tyres]) node.stop(t + 0.8);
      },
    };
  }

  function clearVoices() {
    for (const v of voices) v.stop();
    voices = [];
  }

  // ---- Following the race ----

  // Call once a frame. `pans` maps a slot to its side of the screen, -1 to 1.
  function follow(current, pans) {
    if (current !== race) {
      clearVoices();
      race = current;
      lastCount = 4;
      raceOver = false;
      voices = race.karts.map((k) => createVoice(k.slot, pans[k.slot] || 0));
    }

    const count = race.phase === 'countdown' ? Math.ceil(race.countdown) : 0;
    if (count < lastCount) {
      if (count > 0) tone(440, { length: 0.22, volume: 0.35, type: 'square' });
      else tone(880, { length: 0.7, volume: 0.35, type: 'square' });
      lastCount = count;
    }

    const share = 1 / Math.sqrt(race.karts.length);
    race.karts.forEach((k, i) => {
      const v = voices[i], pan = v.pan;
      v.run(k, share, race.phase === 'finished');

      if (k.driftLevel > v.level) tone(k.driftLevel === 1 ? 620 : 930, { length: 0.16, volume: 0.16, to: k.driftLevel === 1 ? 830 : 1240, pan });
      v.level = k.driftLevel;

      if (k.boost > v.boost + 0.05) {
        burst(500, { length: 0.7, volume: 0.5, to: 2600, q: 0.7, pan });
        tone(180, { length: 0.45, volume: 0.2, to: 520, type: 'sawtooth', pan });
      }
      v.boost = k.boost;

      // Off the ramp, back on the road, or in the water
      if (k.airborne && !v.airborne && k.vy > 1) burst(380, { length: 0.6, volume: 0.3, to: 1500, q: 0.9, pan });
      v.airborne = k.airborne;
      if (k.touchdown > 3) {
        burst(300, { length: 0.14, volume: 0.45, to: 100, type: 'lowpass', pan });
        tone(95, { length: 0.16, volume: 0.35, to: 48, type: 'sine', pan });
      }
      if (k.sunk > 0 && !v.sunk) {
        burst(2400, { length: 0.9, volume: 0.75, to: 260, type: 'lowpass', pan });
        [0.35, 0.6, 0.8, 1.05].forEach((at, n) => tone(210 + n * 45, { at, length: 0.11, volume: 0.22, to: 460 + n * 60, type: 'sine', pan }));
      }
      v.sunk = k.sunk > 0;

      if (k.hit > 6 && ctx.currentTime - v.hitAt > 0.25) {
        const force = Math.min(1, k.hit / 25);
        burst(420, { length: 0.16, volume: 0.35 + force * 0.4, to: 120, type: 'lowpass', pan });
        tone(110, { length: 0.18, volume: 0.25 + force * 0.25, to: 45, type: 'sine', pan });
        v.hitAt = ctx.currentTime;
      }

      if (k.finishTime !== null && !v.done) {
        v.done = true;
        [523, 659, 784].forEach((f, n) => tone(f, { at: n * 0.11, length: 0.3, volume: 0.24, pan }));
      } else if (k.lap > v.lap && !v.done) {
        [784, 1047].forEach((f, n) => tone(f, { at: n * 0.1, length: 0.22, volume: 0.2, pan }));
        // Last lap gets an extra, higher note.
        if (k.lap === race.laps) tone(1319, { at: 0.2, length: 0.4, volume: 0.22, pan });
      }
      v.lap = k.lap;
    });

    if (race.phase === 'finished' && !raceOver) {
      raceOver = true;
      [[523, 0], [523, 0.15], [523, 0.3], [698, 0.45], [659, 0.75], [698, 0.9], [784, 1.05]].forEach(([f, at], n, all) => {
        const length = n === all.length - 1 ? 0.9 : 0.28;
        tone(f, { at, length, volume: 0.24, type: 'square' });
        tone(f / 2, { at, length, volume: 0.2 });
      });
    }
  }

  return {
    follow,
    output: master,
    joined(slot) { [392, 523 + slot * 60].forEach((f, n) => tone(f, { at: n * 0.09, length: 0.2, volume: 0.22 })); },
    quiet() { clearVoices(); race = null; },
    mute(on) {
      master.gain.setTargetAtTime(on ? 0 : 0.7, ctx.currentTime, 0.02);
    },
  };
}
