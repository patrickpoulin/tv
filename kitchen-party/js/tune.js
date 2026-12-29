// "Boots by the Door", the song that comes with the game: an original tune for a kitchen band.
// Written out as notes, and played with Web Audio, so there's no file to load.
//
// Each bar has a chord and eight steps of melody. A note name starts a note, "-" holds it and "."
// is a rest. A part is four bars, which is one phrase of the routine.

const CHORDS = {
  D: ['D2', 'A2', 'D3', 'F#3', 'A3'], C: ['C2', 'G2', 'E3', 'G3', 'C4'], G: ['G2', 'D3', 'D3', 'G3', 'B3'], A: ['A2', 'E3', 'E3', 'A3', 'C#4'], Bm: ['B2', 'F#3', 'D3', 'F#3', 'B3'],
};
const PARTS = {
  porch: [['D', '. . . . . . . .'], ['D', '. . . . . . . .'], ['C', '. . . . . . . .'], ['D', '. . . . A3 - B3 C#4']],
  verse: [['D', 'D4 . F#4 A4 - F#4 A4 .'], ['D', 'B4 A4 F#4 D4 - . D4 E4'], ['C', 'C4 . E4 G4 - E4 G4 .'], ['D', 'A4 G4 E4 D4 - - . .']],
  turn: [['D', 'A4 . A4 D5 - A4 F#4 .'], ['D', 'B4 A4 F#4 A4 - . F#4 A4'], ['C', 'G4 . E4 C5 - G4 E4 .'], ['A', 'A4 B4 C#5 E5 - - . .']],
  chorus: [['G', 'B4 - D5 B4 D5 - E5 D5'], ['A', 'C#5 - A4 C#5 E5 - - .'], ['Bm', 'D5 D5 . F#5 E5 D5 B4 .'], ['D', 'F#5 E5 D5 B4 D5 - - .']],
  quiet: [['Bm', 'F#4 - - B4 - - D5 -'], ['G', 'B4 - - - D5 - B4 -'], ['D', 'A4 - - F#4 - - A4 -'], ['A', 'C#5 - - - E5 - - .']],
};
const ORDER = [ // part, how many of the band are playing (1 to 4), and how lively that is for the dancer
  ['porch', 2, 0.5], ['verse', 2, 0.6], ['turn', 3, 0.7], ['chorus', 4, 0.95], ['chorus', 4, 0.95], ['verse', 3, 0.6], ['turn', 3, 0.7],
  ['chorus', 4, 0.95], ['chorus', 4, 0.95], ['quiet', 1, 0.5], ['quiet', 2, 0.55], ['chorus', 4, 0.95], ['chorus', 4, 0.95],
];
const TEMPO = 120, BEAT = 60 / TEMPO, STEP = BEAT / 2;
const KINDS = Object.keys(PARTS), TOTAL = ORDER.length * 16;

// What findBeat would say about it, so the same routine maker can use it.
export const TUNE = {
  name: 'Boots by the Door', tempo: TEMPO, first: 0, length: TOTAL * BEAT + 2,
  beats: Array.from({ length: TOTAL + 4 }, (_, i) => i * BEAT),
  phrases: ORDER.map(([part, , energy], i) => ({ beat: i * 16, kind: KINDS.indexOf(part), energy })),
};

const SEMITONES = { C: 0, 'C#': 1, D: 2, E: 4, F: 5, 'F#': 6, G: 7, A: 9, B: 11 };
export const frequency = (name) => 440 * Math.pow(2, (SEMITONES[name.slice(0, -1)] + 12 * (Number(name.slice(-1)) + 1) - 69) / 12);
// Turn "D5 - ." into [{ step, freq, length }], with lengths in steps.
export function readBar(text) {
  const notes = [];
  text.split(' ').forEach((mark, step) => {
    if (mark === '-') notes[notes.length - 1].length++;
    else if (mark !== '.') notes.push({ step, freq: frequency(mark), length: 1 });
  });
  return notes;
}
export { ORDER, PARTS, CHORDS };

const AHEAD = 0.3; // seconds of music queued up, enough to ride out a slow frame

// Plays it once from the start. Call run() every frame.
export function playTune(ctx, destination, noise) {
  const bus = ctx.createGain(), start = ctx.currentTime + 0.1;
  bus.gain.value = 0.9;
  bus.connect(destination);
  let step = 0, over = false;

  function note(type, freq, at, length, volume, cutoff, bend) {
    const osc = ctx.createOscillator(), gain = ctx.createGain(), filter = ctx.createBiquadFilter();
    osc.type = type;
    osc.frequency.setValueAtTime(freq * (bend || 1), at);
    if (bend) osc.frequency.exponentialRampToValueAtTime(freq, at + 0.06);
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.015);
    gain.gain.setTargetAtTime(volume * 0.6, at + 0.03, 0.1);
    gain.gain.setTargetAtTime(0, at + length * 0.86, 0.035);
    osc.connect(filter).connect(gain).connect(bus);
    osc.start(at);
    osc.stop(at + length + 0.25);
  }
  function hit(freq, at, length, volume, q) {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(gain).connect(bus);
    source.start(at, (step * 0.137) % 1);
    source.stop(at + length + 0.02);
  }
  function boot(at, volume) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.setValueAtTime(150, at);
    osc.frequency.exponentialRampToValueAtTime(46, at + 0.12);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.24);
    osc.connect(gain).connect(bus);
    osc.start(at);
    osc.stop(at + 0.26);
    hit(320, at, 0.05, volume * 0.5, 1);
  }

  function play(n, at) {
    const [part, band] = ORDER[Math.floor(n / 32)], bar = Math.floor((n % 32) / 8), s = n % 8, [name, melody] = PARTS[part][bar], chord = CHORDS[name];
    // Boots on every beat, a clap on two and four, spoons in between.
    if (s % 2 === 0 && (band > 1 || s === 0)) boot(at, band > 2 ? 0.75 : 0.6);
    if (s % 4 === 2 && band > 1) { hit(1500, at, 0.13, 0.5, 0.9); hit(1100, at + 0.012, 0.09, 0.35, 0.9); }
    if (band > 1) { if (s % 2 === 1) hit(5200, at, 0.05, 0.3, 3); if (band > 2) hit(6800, at + STEP / 2, 0.03, 0.14, 4); }
    // A fill into the next part.
    if (bar === 3 && s >= 6 && band > 1) { hit(900, at, 0.1, 0.4, 1); hit(1300, at + STEP / 2, 0.1, 0.45, 1); }
    // Bass, then the squeezebox pumping off the beat.
    if ([0, 3, 4, 6].includes(s)) note('triangle', frequency(chord[s === 4 || s === 6 ? 1 : 0]), at, STEP * (s === 0 ? 2.4 : 0.9), 0.36, 520);
    if (s % 2 === 1 || band === 1) for (const c of chord.slice(2)) { note('sawtooth', frequency(c), at, STEP * (band === 1 ? 1 : 0.65), 0.035, 1900); note('sawtooth', frequency(c) * 1.006, at, STEP * 0.65, 0.025, 1900); }
    for (const m of readBar(melody)) {
      if (m.step !== s) continue;
      const length = m.length * STEP;
      note('sawtooth', m.freq, at, length, 0.1, 2700, 0.97); // fiddle
      if (band > 2) note('square', m.freq, at, length, 0.035, 2200);
      if (band > 3) { note('sawtooth', m.freq * 2, at, length, 0.03, 4200, 0.98); note('triangle', m.freq / 2, at, length, 0.08, 1500); }
    }
  }
  function finish(at) {
    boot(at, 0.8);
    hit(1500, at, 0.2, 0.5, 0.8);
    for (const c of ['D2', 'D3', 'A3', 'D4', 'F#4', 'D5']) note('sawtooth', frequency(c), at, 1.1, 0.06, 2600);
  }

  return {
    run() {
      while (!over && step <= TOTAL * 2 && start + step * STEP < ctx.currentTime + AHEAD) {
        const at = start + step * STEP;
        if (at > ctx.currentTime - 0.02) { if (step === TOTAL * 2) finish(at); else play(step, at); }
        step++;
      }
    },
    time: () => ctx.currentTime - start - (ctx.outputLatency || 0),
    held: () => ctx.state !== 'running',
    stop(fade = 0.1) { over = true; bus.gain.setTargetAtTime(0, ctx.currentTime, fade / 3); setTimeout(() => bus.disconnect(), fade * 1000 + 600); },
  };
}
