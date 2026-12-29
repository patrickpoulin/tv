// Every sound is made on the spot with Web Audio.
export function createSound() {
  let on = true;
  const Context = window.AudioContext || window.webkitAudioContext;
  const ctx = Context ? new Context() : null;
  let master = null, noise = null;
  if (ctx) {
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate / 2), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const wake = () => { if (ctx.state !== 'running') ctx.resume().catch(() => {}); };
    wake();
    for (const type of ['pointerdown', 'keydown']) addEventListener(type, wake);
  }

  function tone(freq, { at = 0, length = 0.18, volume = 0.2, to = freq, type = 'triangle' } = {}) {
    const t = ctx.currentTime + at, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }
  // One stroke of chalk on the pavement.
  function stroke(at, length, volume, pitch = 3200) {
    const t = ctx.currentTime + at, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(pitch, t);
    filter.frequency.linearRampToValueAtTime(pitch * 1.4, t + length);
    filter.Q.value = 2.5;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + length * 0.3);
    gain.gain.linearRampToValueAtTime(0.0001, t + length);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t);
    source.stop(t + length + 0.02);
  }
  const chord = (notes, gap, options) => notes.forEach((f, i) => tone(f, { ...options, at: (options && options.at || 0) + i * gap }));

  const sounds = {
    join() { chord([494, 740], 0.08); },
    // The squares being chalked in, then a skip up the scale.
    start() {
      for (let i = 0; i < 8; i++) stroke(i * 0.09, 0.08, 0.35, 2600 + (i % 2) * 900);
      chord([392, 494, 587], 0.1, { at: 0.75, length: 0.25 });
    },
    found() { stroke(0, 0.09, 0.18); stroke(0.1, 0.07, 0.14, 4000); },
    tick() { tone(1200, { length: 0.05, volume: 0.14, to: 900, type: 'square' }); },
    end() { for (let i = 0; i < 3; i++) for (const f of [1480, 1976]) tone(f, { at: i * 0.22, length: 0.5, volume: 0.13, type: 'sine' }); },
    win() { [494, 587, 740, 988, 740, 988].forEach((f, i) => tone(f, { at: 1 + i * 0.13, length: 0.35, volume: 0.24 })); },
  };
  return {
    play(name) { if (on && ctx && ctx.state === 'running') sounds[name](); },
    toggle() { on = !on; return on; },
  };
}
