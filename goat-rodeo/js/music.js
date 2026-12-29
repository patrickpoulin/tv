// Background music: two original tunes for tuba, squeezebox and wood blocks.
//
// Each bar has a chord and eight steps of melody. A note name starts a note, "-" holds it and "."
// is a rest. Under it the tuba and the squeezebox take turns: oom, pah, oom, pah.

const CHORDS = { // two tuba notes, then the squeezebox's three
  Dm: ['D2', 'A2', 'F3', 'A3', 'D4'], Gm: ['G2', 'D2', 'G3', 'A#3', 'D4'], A7: ['A2', 'E2', 'G3', 'C#4', 'E4'],
  Bb: ['A#2', 'F2', 'F3', 'A#3', 'D4'], F: ['F2', 'C3', 'F3', 'A3', 'C4'], C: ['C3', 'G2', 'G3', 'C4', 'E4'],
};

const TUNES = {
  chase: {
    tempo: 152, lead: 0.085,
    bars: [
      ['Dm', 'D5 . A4 D5 F5 . E5 D5'], ['A7', 'C#5 . E5 . A4 - . .'],
      ['Dm', 'D5 E5 F5 . A5 . F5 D5'], ['A7', 'E5 - C#5 - A4 . G4 A4'],
      ['Gm', 'A#4 . D5 A#4 G4 . A#4 D5'], ['Dm', 'A4 . D5 A4 F4 . A4 D5'],
      ['A7', 'E5 F5 E5 C#5 A4 . C#5 E5'], ['Dm', 'D5 - . A4 D5 - . .'],
      ['F', 'C5 . F5 . A5 A5 G5 F5'], ['C', 'E5 . G5 . E5 - . C5'],
      ['Bb', 'D5 . F5 . D5 D5 C5 A#4'], ['F', 'A4 . C5 . A4 - . .'],
      ['Gm', 'A#4 A#4 . D5 G5 . F5 D5'], ['Dm', 'F5 F5 . D5 A4 . D5 F5'],
      ['A7', 'E5 . A5 . G5 E5 C#5 E5'], ['Dm', 'D5 - - . . A4 A#4 C#5'],
    ],
  },
  menu: {
    tempo: 96, lead: 0.07,
    bars: [
      ['F', 'A4 - C5 - F5 - - C5'], ['C', 'E5 - - D5 C5 - . .'],
      ['Bb', 'D5 - A#4 - F4 - A#4 -'], ['F', 'C5 - - - A4 - . .'],
      ['Gm', 'A#4 - D5 - G5 - - F5'], ['Dm', 'F5 - - E5 D5 - . .'],
      ['C', 'E5 - C5 - G4 - A#4 -'], ['F', 'A4 - - - . . . .'],
    ],
  },
};

const SEMITONES = { C: 0, 'C#': 1, D: 2, E: 4, F: 5, 'F#': 6, G: 7, A: 9, 'A#': 10, B: 11 };
export function noteFrequency(name) {
  return 440 * 2 ** ((SEMITONES[name.slice(0, -1)] + 12 * (Number(name.slice(-1)) + 1) - 69) / 12);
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
  out.connect(destination);
  let tune = null, bus = null, step = 0, next = 0, off = false;

  function tone(type, freq, at, length, volume, cutoff) {
    const osc = ctx.createOscillator(), gain = ctx.createGain(), filter = ctx.createBiquadFilter();
    osc.type = type;
    osc.frequency.value = freq;
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.02);
    gain.gain.setTargetAtTime(0, at + length * 0.85, 0.05);
    osc.connect(filter).connect(gain).connect(bus);
    osc.start(at);
    osc.stop(at + length + 0.3);
  }
  function playStep(t, index, at, stepTime) {
    const [name, melody] = t.bars[Math.floor(index / 8) % t.bars.length], s = index % 8, chord = CHORDS[name];
    for (const n of readBar(melody)) {
      if (n.step !== s) continue;
      // Two reeds, very slightly out of tune, make a squeezebox.
      tone('square', n.freq, at, n.length * stepTime * 0.9, t.lead * 0.5, 2200);
      tone('sawtooth', n.freq * 1.006, at, n.length * stepTime * 0.9, t.lead * 0.6, 2600);
    }
    if (s % 4 === 0) { const f = noteFrequency(chord[s ? 1 : 0]); tone('triangle', f, at, stepTime * 1.8, 0.3, 700); tone('sawtooth', f, at, stepTime * 1.6, 0.08, 420); }
    if (s % 4 === 2) for (const note of chord.slice(2)) tone('sawtooth', noteFrequency(note), at, stepTime * 0.9, 0.032, 1500);
    if (t === TUNES.chase && s % 2) tone('sine', s % 4 === 1 ? 1050 : 790, at, 0.03, 0.1, 4000); // wood blocks
  }

  // Call once a frame with 'chase', 'menu' or null for silence.
  function play(name, hurry = false) {
    const wanted = name ? TUNES[name] : null, now = ctx.currentTime;
    if (wanted !== tune) {
      if (bus) {
        const old = bus;
        old.gain.setTargetAtTime(0, now, 0.08);
        setTimeout(() => old.disconnect(), 1500);
      }
      tune = wanted;
      bus = null;
      if (tune) { bus = ctx.createGain(); bus.connect(out); step = 0; next = now + 0.05; }
    }
    if (!tune) return;
    const stepTime = 30 / (tune.tempo * (hurry ? 1.12 : 1));
    while (next < now) { next += stepTime; step++; } // after a stall, stay on the beat
    while (next < now + LOOK_AHEAD) {
      if (!off) playStep(tune, step, next, stepTime);
      next += stepTime;
      step++;
    }
  }

  return { play, mute(on) { off = on; out.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.03); } };
}

export { TUNES, CHORDS };
