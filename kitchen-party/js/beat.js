// Finds the beat of a song, and which parts of it are alike, so a routine can be built on it.
// Works on plain samples, with no display, sound or network code. Runs on a TV too, so no ?. or ??.

const RATE = 11025, SIZE = 512, HOP = 128; // about 86 looks a second
export const STEP = HOP / RATE;
const BANDS = 24;

// Mix to one channel and thin it out to about 11 kHz.
export function thin(channels, rate) {
  const by = rate / RATE, length = Math.floor(channels[0].length / by), out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const from = Math.floor(i * by), to = Math.max(from + 1, Math.floor((i + 1) * by));
    let sum = 0;
    for (const data of channels) for (let k = from; k < to; k++) sum += data[k];
    out[i] = sum / ((to - from) * channels.length);
  }
  return out;
}

function createFft(n) {
  const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), flip = new Uint16Array(n), bits = Math.log2(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = Math.sin((2 * Math.PI * i) / n); }
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); flip[i] = r; }
  return (re, im) => {
    for (let i = 0; i < n; i++) if (flip[i] > i) { const a = re[i], b = im[i]; re[i] = re[flip[i]]; im[i] = im[flip[i]]; re[flip[i]] = a; im[flip[i]] = b; }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2, step = n / size;
      for (let start = 0; start < n; start += size) for (let k = 0; k < half; k++) {
        const c = cos[k * step], s = sin[k * step], a = start + k, b = a + half;
        const x = re[b] * c + im[b] * s, y = im[b] * c - re[b] * s;
        re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
      }
    }
  };
}

const rest = () => new Promise((done) => setTimeout(done));

// For each look: how loud each band is, how much just started, and how much of that was low (the drum).
async function listen(samples, progress) {
  const fft = createFft(SIZE), count = Math.max(0, Math.floor((samples.length - SIZE) / HOP)), re = new Float32Array(SIZE), im = new Float32Array(SIZE);
  const hann = new Float32Array(SIZE).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  const edges = [];
  for (let b = 0; b <= BANDS; b++) edges.push(Math.max(b + 1, Math.round(2 * Math.pow(SIZE / 4, b / BANDS))));
  const bands = new Float32Array(count * BANDS), onset = new Float32Array(count), low = new Float32Array(count);
  for (let n = 0; n < count; n++) {
    for (let i = 0; i < SIZE; i++) { re[i] = samples[n * HOP + i] * hann[i]; im[i] = 0; }
    fft(re, im);
    for (let b = 0; b < BANDS; b++) {
      let sum = 0;
      for (let k = edges[b]; k < Math.max(edges[b] + 1, edges[b + 1]); k++) sum += re[k] * re[k] + im[k] * im[k];
      const loud = Math.log(1 + 100 * Math.sqrt(sum)), was = n ? bands[(n - 1) * BANDS + b] : loud, more = Math.max(0, loud - was);
      bands[n * BANDS + b] = loud;
      onset[n] += more;
      if (b < 5) low[n] += more;
    }
    if (n % 3000 === 2999) { progress(n / count); await rest(); }
  }
  return { bands, onset: sharpen(onset), low: sharpen(low), count };
}

// Take away the local average, so only what stands out is left, on an even scale.
function sharpen(x) {
  const out = new Float32Array(x.length), reach = 20;
  let sum = 0, n = 0;
  for (let i = 0; i < x.length + reach; i++) {
    if (i < x.length) { sum += x[i]; n++; }
    if (i - 2 * reach - 1 >= 0) { sum -= x[i - 2 * reach - 1]; n--; }
    const at = i - reach;
    if (at >= 0 && at < x.length) out[at] = Math.max(0, x[at] - sum / n);
  }
  const mean = Math.sqrt(out.reduce((s, v) => s + v * v, 0) / (out.length || 1)) || 1;
  return out.map((v) => v / mean);
}

// The gap between beats, in looks. People tap near 120 a minute, so lean that way.
function findGap(onset) {
  const shortest = 60 / 190 / STEP, longest = 60 / 65 / STEP, scores = [];
  const like = (lag) => { let sum = 0; for (let i = lag; i < onset.length; i++) sum += onset[i] * onset[i - lag]; return sum / Math.max(1, onset.length - lag); };
  const raw = [];
  for (let lag = 0; lag <= Math.ceil(longest * 4) + 2; lag++) raw.push(lag < 8 ? 0 : like(lag));
  const at = (x) => { const i = Math.floor(x); return raw[i] + (raw[i + 1] - raw[i]) * (x - i); };
  let best = 0, gap = 60 / 120 / STEP;
  for (let g = shortest; g <= longest; g *= 1.002) {
    const lean = Math.exp(-0.5 * Math.pow(Math.log2((g * STEP) / 0.5) / 0.7, 2));
    const score = (at(g) + 0.5 * at(2 * g) + 0.5 * at(4 * g)) * lean;
    scores.push(score);
    if (score > best) { best = score; gap = g; }
  }
  return gap;
}

// Follow the beat through the song: each beat should land on something, about one gap after the last.
function followBeat(onset, gap) {
  const n = onset.length, score = new Float32Array(n), from = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    let best = 0;
    for (let j = Math.max(0, Math.round(i - gap * 1.6)); j <= i - gap * 0.6; j++) {
      const off = Math.log((i - j) / gap), s = score[j] - 300 * off * off;
      if (s > best) { best = s; from[i] = j; }
    }
    score[i] = onset[i] + best;
  }
  let end = Math.max(0, n - Math.round(gap));
  for (let i = end; i < n; i++) if (score[i] > score[end]) end = i;
  const beats = [];
  for (let i = end; i >= 0; i = from[i]) beats.unshift(i);
  return beats;
}

// Most pop songs keep perfect time. If a ruler fits the beats, use the ruler.
function straighten(beats, onset) {
  const n = beats.length;
  if (n < 16) return beats;
  // Fit the middle, where the drums are, and let odd beats at either end go.
  let gap = (beats[Math.floor(n * 0.9)] - beats[Math.floor(n * 0.1)]) / (Math.floor(n * 0.9) - Math.floor(n * 0.1));
  const hits = (g, start) => { let sum = 0; for (let x = start; x < onset.length - 1; x += g) { const i = Math.floor(x); sum += onset[i] + (onset[i + 1] - onset[i]) * (x - i); } return sum / (onset.length / g); };
  let best = -1, start = 0, ruler = gap;
  const wobble = gap / n; // a whole beat out over the song
  for (let k = -40; k <= 40; k++) {
    const g = gap + (wobble * k) / 20;
    for (let s = 0; s < g; s += 0.5) { const score = hits(g, s); if (score > best) { best = score; start = s; ruler = g; } }
  }
  const near = beats.filter((b) => { const off = (b - start) / ruler; return Math.abs(off - Math.round(off)) * ruler * STEP < 0.04; }).length;
  if (near / n < 0.8) return beats;
  const out = [];
  for (let x = start; x < onset.length; x += ruler) out.push(x);
  return out;
}

const cosine = (a, b) => { let ab = 0, aa = 0, bb = 0; for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; } return ab / (Math.sqrt(aa * bb) || 1); };

// Returns { beats: seconds, tempo, first: the first beat of a phrase, phrases: [{ beat, kind, energy }] }.
// A phrase is 16 beats. Phrases of the same `kind` sound alike, and `energy` runs from 0 to 1.
export async function findBeat(channels, rate, progress = () => {}) {
  const samples = thin(channels, rate), heard = await listen(samples, progress), { bands, onset, low, count } = heard;
  if (count * STEP < 20) throw Object.assign(new Error('too short'), { name: 'TooShort' });
  const beats = straighten(followBeat(onset, findGap(onset)), onset), total = beats.length;
  if (total < 40) throw Object.assign(new Error('no beat'), { name: 'NoBeat' });
  // What each beat sounds like, less what the whole song sounds like.
  const sound = [], mean = new Float32Array(BANDS);
  let loudest = 0;
  for (let b = 0; b < total; b++) {
    const from = Math.min(count - 1, Math.round(beats[b])), to = Math.min(count, Math.max(from + 1, Math.round(b + 1 < total ? beats[b + 1] : beats[b] + 40))), v = new Float32Array(BANDS);
    for (let i = from; i < to; i++) for (let k = 0; k < BANDS; k++) v[k] += bands[i * BANDS + k] / (to - from);
    for (let k = 0; k < BANDS; k++) mean[k] += v[k] / total;
    sound.push(v);
  }
  const loud = sound.map((v) => v.reduce((s, x) => s + x, 0) / BANDS);
  loudest = Math.max(...loud);
  for (const v of sound) for (let k = 0; k < BANDS; k++) v[k] -= mean[k];
  // Bars start where the sound changes most and the drum is strongest; phrases where it changes most of all.
  const average = (from, to) => { const v = new Float32Array(BANDS); for (let b = Math.max(0, from); b < Math.min(total, to); b++) for (let k = 0; k < BANDS; k++) v[k] += sound[b][k]; return v.map((x) => x / Math.max(1, to - from)); };
  const change = (b, reach) => { const x = average(b - reach, b), y = average(b, b + reach); let sum = 0; for (let k = 0; k < BANDS; k++) sum += (x[k] - y[k]) * (x[k] - y[k]); return Math.sqrt(sum); };
  const strongest = (starts, value) => starts.reduce((a, b) => (value(b) > value(a) ? b : a));
  const every = (start, step, value) => { let sum = 0, n = 0; for (let b = start; b < total - 4; b += step) { if (b < 4) continue; sum += value(b); n++; } return sum / Math.max(1, n); };
  const lowAt = (b) => { let top = 0; for (let i = Math.max(0, Math.round(beats[b]) - 2); i <= Math.min(count - 1, Math.round(beats[b]) + 2); i++) top = Math.max(top, low[i]); return top; };
  const bar = strongest([0, 1, 2, 3], (s) => every(s, 4, (b) => change(b, 4)) + 0.1 * every(s, 4, lowAt));
  const big = (b) => Math.pow(change(b, 8), 2);
  const first = strongest([bar, bar + 4, bar + 8, bar + 12], (s) => every(s, 16, big));

  const phrases = [];
  const kinds = [];
  for (let b = first; b + 16 <= total; b += 16) {
    const shape = [];
    for (let k = 0; k < 8; k++) shape.push(...average(b + k * 2, b + k * 2 + 2));
    const energy = loud.slice(b, b + 16).reduce((s, x) => s + x, 0) / 16 / loudest;
    let kind = -1, best = 0.8;
    kinds.forEach((other, i) => { const like = cosine(shape, other); if (like > best) { best = like; kind = i; } });
    if (kind < 0) { kind = kinds.length; kinds.push(shape); }
    phrases.push({ beat: b, kind, energy });
  }
  const seconds = beats.map((b) => Math.round((b * STEP + SIZE / 2 / RATE + 0.012) * 1000) / 1000);
  const middle = Math.floor(total / 4);
  return { beats: seconds, tempo: Math.round((60 * (total - 1 - 2 * middle)) / (seconds[total - 1 - middle] - seconds[middle])), first, phrases, length: samples.length / RATE };
}
