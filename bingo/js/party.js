// The winner's song: an original eight-bar loop, played on the spot with Web Audio.
const BEAT = 60 / 126, STEP = BEAT / 4, BARS = 8, STEPS = BARS * 16, TIMES = 4;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

const CHORDS = [[55, 59, 62, 67], [60, 64, 67, 72], [57, 60, 64, 69], [62, 66, 69, 74]]; // G, C, A minor, D
const ROOTS = [43, 48, 45, 50];
// [step in the bar, note, length in steps], one line per bar
const TUNE = [
  [[0, 79, 2], [3, 79, 1], [4, 83, 2], [7, 86, 3], [12, 83, 2], [14, 79, 2]],
  [[0, 84, 2], [3, 84, 1], [4, 88, 3], [8, 86, 2], [10, 84, 2], [12, 79, 4]],
  [[0, 81, 2], [3, 81, 1], [4, 84, 2], [7, 88, 3], [12, 84, 2], [14, 81, 2]],
  [[0, 86, 2], [2, 85, 2], [4, 86, 2], [8, 90, 2], [10, 88, 2], [12, 86, 4]],
  [[0, 79, 2], [3, 79, 1], [4, 83, 2], [7, 86, 3], [12, 91, 4]],
  [[0, 88, 2], [3, 88, 1], [4, 91, 3], [8, 88, 2], [10, 86, 2], [12, 84, 4]],
  [[0, 81, 1], [2, 84, 1], [4, 88, 1], [6, 84, 1], [8, 81, 1], [10, 84, 1], [12, 88, 2], [14, 91, 2]],
  [[0, 90, 3], [4, 86, 3], [8, 90, 2], [10, 93, 2], [12, 86, 1], [14, 86, 1]],
];

export function createParty(ctx, out) {
  const noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  let timer = null, bus = null;

  function envelope(t, length, volume, attack = 0.005) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    gain.connect(bus);
    return gain;
  }
  function note(t, freq, length, volume, type, to = freq) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to !== freq) osc.frequency.exponentialRampToValueAtTime(to, t + length * 0.6);
    osc.connect(envelope(t, length, volume));
    osc.start(t);
    osc.stop(t + length + 0.02);
  }
  function hiss(t, length, volume, type, freq) {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    source.buffer = noise;
    filter.type = type;
    filter.frequency.value = freq;
    source.connect(filter);
    filter.connect(envelope(t, length, volume, 0.002));
    source.start(t, Math.random() * 0.2);
    source.stop(t + length + 0.02);
  }

  function step(n, t) {
    const at = n % 16, bar = Math.floor(n / 16) % BARS, chord = CHORDS[bar % 4], root = ROOTS[bar % 4];
    if (at % 4 === 0) note(t, 150, 0.22, 0.5, 'sine', 45); // kick
    if (at % 8 === 4) { hiss(t, 0.14, 0.3, 'bandpass', 1500); hiss(t + 0.012, 0.1, 0.2, 'bandpass', 2100); } // clap
    hiss(t, at % 4 === 2 ? 0.09 : 0.03, at % 4 === 2 ? 0.14 : 0.05, 'highpass', 7500); // hats
    if (at % 4 === 2 || at === 7 || at === 15) note(t, hz(root + (at % 8 === 6 ? 12 : 0)), 0.2, 0.26, 'sawtooth');
    if (at === 3 || at === 6 || at === 11 || at === 14) for (const m of chord) note(t, hz(m), 0.13, 0.05, 'square');
    for (const [when, midi, length] of TUNE[bar]) {
      if (when !== at) continue;
      note(t, hz(midi), length * STEP + 0.08, 0.13, 'triangle');
      note(t, hz(midi) * 1.004, length * STEP + 0.05, 0.035, 'sawtooth');
    }
    if (bar === BARS - 1 && at >= 12) hiss(t, 0.08, 0.16 + (at - 12) * 0.05, 'bandpass', 1900); // fill into the next time round
  }

  function stop(fade = 0.3) {
    clearInterval(timer);
    timer = null;
    if (!bus) return;
    const old = bus;
    bus = null;
    old.gain.cancelScheduledValues(ctx.currentTime);
    old.gain.setValueAtTime(old.gain.value, ctx.currentTime);
    old.gain.linearRampToValueAtTime(0, ctx.currentTime + fade);
    setTimeout(() => old.disconnect(), fade * 1000 + 100);
  }
  // Plays four times round, about a minute, unless stopped first.
  function start(delay = 0) {
    stop();
    bus = ctx.createGain();
    bus.gain.value = 1.5;
    bus.connect(out);
    const begin = ctx.currentTime + delay;
    let n = 0;
    const ahead = () => {
      while (n <= STEPS * TIMES && begin + n * STEP < ctx.currentTime + 0.4) {
        const t = Math.max(begin + n * STEP, ctx.currentTime);
        if (n < STEPS * TIMES) step(n, t);
        else for (const m of [43, 55, 67, 71, 74, 79]) note(t, hz(m), 1.4, 0.09, 'triangle'); // and a last chord
        n++;
      }
      if (n > STEPS * TIMES) { clearInterval(timer); timer = null; }
    };
    ahead();
    timer = setInterval(ahead, 100);
  }
  return { start, stop };
}
