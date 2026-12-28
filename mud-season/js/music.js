// Background music: two original tunes for a small mechanical banjo band.
//
// Each bar has a chord and eight steps of melody. A note name starts a note, "-" holds it and "."
// is a rest. Under it the banjo rolls through the chord in sixteenths, and the bass walks.

const CHORDS = {
  G: ['G2', 'D3', 'G3', 'B3', 'D4', 'G4'], C: ['C3', 'G2', 'G3', 'C4', 'E4', 'G4'], D: ['D3', 'A2', 'F#3', 'A3', 'D4', 'F#4'],
  Em: ['E2', 'B2', 'G3', 'B3', 'E4', 'G4'], F: ['F2', 'C3', 'F3', 'A3', 'C4', 'F4'], Am: ['A2', 'E3', 'A3', 'C4', 'E4', 'A4'],
};

const TUNES = {
  race: {
    tempo: 138, roll: [2, 3, 4, 5, 3, 4, 5, 3, 4, 5, 3, 4, 5, 4, 3, 4], lead: 0.1, stomp: true,
    bars: [
      ['G', 'G4 . B4 D5 - B4 G4 A4'], ['G', 'B4 - . D5 B4 A4 G4 .'],
      ['F', 'A4 . C5 F5 - C5 A4 G4'], ['C', 'E5 - D5 C5 - . G4 A4'],
      ['G', 'B4 . D5 G5 - D5 B4 D5'], ['Em', 'E5 - . G5 E5 D5 B4 .'],
      ['D', 'A4 . D5 A4 F#4 A4 D5 E5'], ['G', 'D5 - B4 G4 - . . .'],
      ['C', 'E5 E5 . G5 E5 . D5 C5'], ['G', 'D5 D5 . B4 D5 . B4 G4'],
      ['Am', 'C5 C5 . E5 C5 . B4 A4'], ['D', 'F#5 - . D5 A4 . B4 C5'],
      ['C', 'E5 . C5 G4 - C5 E5 G5'], ['F', 'F5 - . C5 A4 . C5 F5'],
      ['D', 'E5 D5 . A4 D5 . F#5 A5'], ['G', 'G5 - - . . . D4 E4'],
    ],
  },
  menu: {
    tempo: 84, roll: [2, 4, 3, 5, 4, 3, 2, 4], lead: 0.09, stomp: false,
    bars: [
      ['G', 'D5 - - B4 - - G4 -'], ['Em', 'B4 - - - . . A4 G4'],
      ['C', 'E4 - G4 - C5 - B4 -'], ['D', 'A4 - - - - . . .'],
      ['G', 'D5 - - B4 - - D5 -'], ['C', 'E5 - - - D5 - C5 -'],
      ['Am', 'C5 - B4 - A4 - F#4 -'], ['G', 'G4 - - - - . . .'],
    ],
  },
};

const SEMITONES = { C: 0, 'C#': 1, D: 2, E: 4, F: 5, 'F#': 6, G: 7, A: 9, B: 11 };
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
  const plucks = {};
  let tune = null, bus = null, step = 0, next = 0, off = false;

  // A plucked string: noise going round a short loop that dulls it a little each time.
  function pluck(freq) {
    if (plucks[freq]) return plucks[freq];
    const rate = ctx.sampleRate, size = Math.round(rate / freq), buffer = ctx.createBuffer(1, Math.round(rate * 0.9), rate), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = i < size ? Math.random() * 2 - 1 : (data[i - size] + data[Math.max(0, i - size - 1)]) * 0.497;
    return (plucks[freq] = buffer);
  }
  function string(freq, at, volume, length = 0.8) {
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = pluck(freq);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.setTargetAtTime(0, at + length, 0.06);
    source.connect(gain).connect(bus);
    source.start(at);
  }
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
  function stomp(at, volume) {
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.setValueAtTime(130, at);
    osc.frequency.exponentialRampToValueAtTime(48, at + 0.1);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
    osc.connect(gain).connect(bus);
    osc.start(at);
    osc.stop(at + 0.2);
  }

  function playStep(t, index, at, stepTime) {
    const [name, melody] = t.bars[Math.floor(index / 8) % t.bars.length], s = index % 8, chord = CHORDS[name];
    // The melody is a fiddle in the race, and the banjo itself on the menu.
    for (const n of readBar(melody)) {
      if (n.step !== s) continue;
      if (t.stomp) tone('sawtooth', n.freq, at, n.length * stepTime, t.lead * 0.62, 2600);
      else string(n.freq, at, t.lead * 3.4);
    }
    const speed = t.roll.length / 8;
    for (let i = 0; i < speed; i++) string(noteFrequency(chord[t.roll[(s * speed + i) % t.roll.length]]) * (t.stomp ? 2 : 1), at + (i * stepTime) / speed, i ? 0.13 : 0.19, 0.4);
    if (s % 4 === 0) tone('triangle', noteFrequency(chord[s ? 1 : 0]), at, stepTime * 2.4, 0.24, 500);
    if (t.stomp) {
      if (s % 4 === 0) stomp(at, 0.32);
      if (s % 4 === 2) { string(2100, at, 0.16, 0.03); string(1700, at, 0.12, 0.03); } // spoons
    }
  }

  // Call once a frame with 'race', 'menu' or null for silence.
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
