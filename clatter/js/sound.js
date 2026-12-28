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
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate / 10), ctx.sampleRate);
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
  // One knock of a die on a wooden table.
  function knock(at, volume) {
    const t = ctx.currentTime + at, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.value = 1300 + Math.random() * 1700;
    filter.Q.value = 5;
    gain.gain.setValueAtTime(volume * 3, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t);
    source.stop(t + 0.06);
    tone(190 + Math.random() * 90, { at, to: 120, length: 0.05, volume: volume * 0.6, type: 'sine' });
  }
  const chord = (notes, gap, options) => notes.forEach((f, i) => tone(f, { at: i * gap, ...options }));

  const sounds = {
    // Each die knocks a few times, faster and quieter as it settles.
    roll(count) {
      for (let i = 0; i < count; i++) {
        let at = 0.12 + i * 0.06 + Math.random() * 0.05;
        for (let hit = 0; hit < 4; hit++) {
          knock(at, 0.4 / (hit + 1));
          at += 0.21 / (hit + 1) + Math.random() * 0.04;
        }
      }
    },
    keep() { knock(0, 0.2); },
    made() { chord([523, 659, 784], 0.07, { volume: 0.14 }); },
    clatter() { chord([392, 523, 659, 784, 1047, 1319, 1568], 0.08, { length: 0.45, volume: 0.26 }); },
    score() { chord([440, 659], 0.09, { volume: 0.18 }); },
    zero() { chord([294, 220], 0.14, { volume: 0.16 }); },
    encore() { chord([659, 784, 988, 1319], 0.1, { length: 0.35, volume: 0.24 }); },
    start() { chord([330, 440, 554], 0.12, { length: 0.3 }); },
    win() { chord([523, 659, 784, 1047, 784, 1047], 0.13, { length: 0.35, volume: 0.28 }); },
    join() { chord([523, 784], 0.08); },
  };
  return {
    play(name, arg) { if (on && ctx && ctx.state === 'running') sounds[name](arg); },
    toggle() { on = !on; return on; },
  };
}
