// The sound of one clap, made from noise. The TV loads this, so no ?. or ??.
export function createClaps() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  let ctx = null, noise = null;
  try {
    ctx = new Audio();
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.12, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.018));
  } catch (err) { /* no sound here; the meter still moves */ }
  return {
    clap() {
      if (!noise || ctx.state !== 'running') return;
      const source = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), level = ctx.createGain();
      source.buffer = noise;
      source.playbackRate.value = 0.8 + Math.random() * 0.5;
      tone.type = 'bandpass';
      tone.frequency.value = 1000 + Math.random() * 900;
      level.gain.value = 0.5 + Math.random() * 0.4;
      source.connect(tone); tone.connect(level); level.connect(ctx.destination);
      source.start(ctx.currentTime + Math.random() * 0.05);
    },
  };
}
