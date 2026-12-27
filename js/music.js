// Background music: two original tunes, played by a small step sequencer.
//
// Tunes are written as bars of eight steps. A note name starts a note, "-" holds
// it and "." is a rest. Each bar has a chord, which the bass and backing follow.

const CHORDS = {
  D: ['D2', 'D4', 'F#4', 'A4'], G: ['G2', 'D4', 'G4', 'B4'], A: ['A2', 'C#4', 'E4', 'A4'],
  Bm: ['B2', 'D4', 'F#4', 'B4'], 'F#m': ['F#2', 'C#4', 'F#4', 'A4'],
  Em7: ['E2', 'D4', 'G4', 'B4'], Gmaj7: ['G2', 'D4', 'F#4', 'B4'], Cmaj7: ['C2', 'E4', 'G4', 'B4'],
};

const TUNES = {
  race: {
    tempo: 152,
    lead: { type: 'square', volume: 0.075 },
    bass: { steps: [0, 1, 0, 1, 0, 1, 0, 1], type: 'sawtooth', volume: 0.12 }, // 1 = up an octave
    chop: [2, 5, 7],
    drums: { kick: [0, 3, 4], snare: [2, 6], hat: [1, 3, 5, 7] },
    bars: [
      ['D', 'D5 . F#5 . A5 - F#5 .'],
      ['D', 'B5 - A5 . F#5 - E5 .'],
      ['G', 'G5 . G5 F#5 E5 . D5 .'],
      ['A', 'E5 - - C#5 E5 . . .'],
      ['D', 'D5 . F#5 . A5 - D6 .'],
      ['Bm', 'C#6 - B5 . F#5 - B5 .'],
      ['G', 'A5 . G5 . E5 . G5 .'],
      ['A', 'A5 - - - . . E5 F#5'],
      ['G', 'G5 - . G5 B5 . A5 G5'],
      ['A', 'A5 - . E5 A5 . G5 F#5'],
      ['F#m', 'F#5 - . C#5 F#5 . E5 C#5'],
      ['Bm', 'D5 - - - B4 . C#5 D5'],
      ['G', 'G5 . F#5 . G5 . B5 .'],
      ['A', 'C#6 . B5 . A5 . E5 .'],
      ['D', 'F#5 - D5 . A5 - F#5 .'],
      ['D', 'D5 - - - . . . .'],
    ],
  },
  menu: {
    tempo: 98,
    lead: { type: 'triangle', volume: 0.13 },
    bass: { steps: [0, null, null, 0, null, null, 1, null], type: 'triangle', volume: 0.2 },
    chop: [1, 2, 4, 5, 7],
    drums: { kick: [0], snare: [], hat: [2, 4, 6] },
    bars: [
      ['Gmaj7', 'B4 - - - D5 - - -'],
      ['Em7', 'G4 - - - . . A4 B4'],
      ['Cmaj7', 'E5 - - D5 - - B4 -'],
      ['D', 'A4 - - - - . . .'],
      ['Gmaj7', 'B4 - - - D5 - G5 -'],
      ['Em7', 'F#5 - - E5 - - D5 -'],
      ['Cmaj7', 'E5 - D5 - B4 - G4 -'],
      ['D', 'A4 - - - . . . .'],
    ],
  },
};

const SEMITONES = { C: 0, 'C#': 1, D: 2, E: 4, F: 5, 'F#': 6, G: 7, A: 9, B: 11 };
export function noteFrequency(name) {
  const midi = SEMITONES[name.slice(0, -1)] + 12 * (Number(name.slice(-1)) + 1);
  return 440 * 2 ** ((midi - 69) / 12);
}

// Turn "D5 - ." into [{ step, freq, length }], with lengths in steps.
export function readBar(text) {
  const notes = [];
  text.split(' ').forEach((mark, step) => {
    if (mark === '-') notes[notes.length - 1].length++;
    else if (mark !== '.') notes.push({ step, freq: noteFrequency(mark), length: 1 });
  });
  return notes;
}

const LOOK_AHEAD = 0.25; // seconds of music queued up, enough to ride out a slow frame

// `destination` is where the music plugs in, so it shares the game's limiter.
export function createMusic(ctx, destination) {
  const out = ctx.createGain();
  out.gain.value = 1;
  out.connect(destination);

  const hiss = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  let tune = null, bus = null, step = 0, next = 0, off = false;

  function note(freq, at, length, { type, volume }, cutoff = 0) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.01);
    gain.gain.setTargetAtTime(volume * 0.55, at + 0.01, 0.08);
    gain.gain.setTargetAtTime(0, at + length * 0.85, 0.03);
    if (cutoff) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      osc.connect(filter).connect(gain);
    } else osc.connect(gain);
    gain.connect(bus);
    osc.start(at);
    osc.stop(at + length + 0.2);
  }

  function hit(at, length, volume, freq) {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = hiss;
    filter.type = 'highpass';
    filter.frequency.value = freq;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(gain).connect(bus);
    source.start(at, Math.random() * 0.2);
    source.stop(at + length);
  }

  function kick(at, volume) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.setValueAtTime(140, at);
    osc.frequency.exponentialRampToValueAtTime(45, at + 0.12);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    osc.connect(gain).connect(bus);
    osc.start(at);
    osc.stop(at + 0.22);
  }

  function playStep(t, index, at, stepTime) {
    const [chord, melody] = t.bars[Math.floor(index / 8) % t.bars.length];
    const s = index % 8, [root, ...upper] = CHORDS[chord];
    for (const n of readBar(melody)) if (n.step === s) note(n.freq, at, n.length * stepTime, t.lead, 3200);
    const octave = t.bass.steps[s];
    if (octave !== null) note(noteFrequency(root) * 2 ** octave, at, stepTime * 0.9, t.bass, 700);
    if (t.chop.includes(s)) note(noteFrequency(upper[(index + (index >> 3)) % 3]), at, stepTime * 0.7, { type: 'triangle', volume: 0.07 });
    if (t.drums.kick.includes(s)) kick(at, t === TUNES.race ? 0.3 : 0.16);
    if (t.drums.snare.includes(s)) hit(at, 0.13, 0.13, 1400);
    if (t.drums.hat.includes(s)) hit(at, 0.04, 0.045, 7000);
  }

  // Call once a frame with 'race', 'menu' or null for silence.
  function play(name, hurry = false) {
    const wanted = name ? TUNES[name] : null, now = ctx.currentTime;
    if (wanted !== tune) {
      if (bus) {
        // Fade out whatever was already queued.
        const old = bus;
        old.gain.setTargetAtTime(0, now, 0.08);
        setTimeout(() => old.disconnect(), 1500);
      }
      tune = wanted;
      bus = null;
      if (tune) { bus = ctx.createGain(); bus.connect(out); step = 0; next = now + 0.05; }
    }
    if (!tune) return;
    const stepTime = 30 / (tune.tempo * (hurry ? 1.14 : 1));
    while (next < now) { next += stepTime; step++; } // after a stall, stay on the beat
    while (next < now + LOOK_AHEAD) {
      if (!off) playStep(tune, step, next, stepTime);
      next += stepTime;
      step++;
    }
  }

  return {
    play,
    mute(on) { off = on; out.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.03); },
  };
}

export { TUNES, CHORDS };
