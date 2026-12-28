// Everything drawn: bikes and riders, birches, fans and the far hills. Units are metres, y up.
export const INK = '#3a1d12', MUD = '#7b4a2d', SNOW = '#fff6e6', BUD = '#c4e02f';
const PINK = '#ff9db2', ROSE = '#e8708f', PLUM = '#a8466b';

const TURN = Math.PI * 2;
function line(ctx, width, color, ...points) {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](points[i], points[i + 1]);
  ctx.stroke();
}
function shape(ctx, color, ...points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](points[i], points[i + 1]);
  ctx.fill();
}
function disc(ctx, color, x, y, r) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TURN);
  ctx.fill();
}
// Where a two-part limb bends. `side` picks which way.
function joint(ax, ay, bx, by, l1, l2, side) {
  const dx = bx - ax, dy = by - ay, d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.001) || 0.001;
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)) * side;
  return [ax + (dx * a - dy * h) / d, ay + (dy * a + dx * h) / d];
}

function wheel(ctx, x, turn) {
  const y = 0.44;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-turn);
  disc(ctx, INK, 0, 0, 0.44);
  for (let i = 0; i < 9; i++) { ctx.rotate(TURN / 9); ctx.fillStyle = INK; ctx.fillRect(-0.06, 0.4, 0.12, 0.1); }
  disc(ctx, SNOW, 0, 0, 0.27);
  for (let i = 0; i < 3; i++) { ctx.rotate(TURN / 6); line(ctx, 0.035, INK, -0.27, 0, 0.27, 0); }
  disc(ctx, INK, 0, 0, 0.07);
  ctx.restore();
}

// The bike alone, its middle between the wheels at 0, standing on y = 0.
export function drawBike(ctx, look, { turn = 0, squash = 0 }) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  wheel(ctx, -0.9, turn);
  wheel(ctx, 0.9, turn);
  const d = -squash;
  line(ctx, 0.11, INK, -0.9, 0.44, -0.1, 0.56 + d);            // swingarm
  line(ctx, 0.1, '#b9aea4', 0.9, 0.44, 0.56, 1.22 + d);        // fork
  line(ctx, 0.06, INK, 0.9, 0.44, 0.74, 0.8 + d);
  shape(ctx, INK, -0.28, 0.42 + d, 0.3, 0.42 + d, 0.42, 0.86 + d, -0.2, 0.92 + d); // engine
  disc(ctx, '#b9aea4', 0.04, 0.62 + d, 0.15);
  line(ctx, 0.09, '#d8cfc4', 0.24, 0.5 + d, 0.36, 0.34 + d, -0.2, 0.36 + d, -0.72, 0.8 + d, -0.98, 0.9 + d); // pipe
  shape(ctx, look.dark, -0.5, 0.98 + d, 0.2, 0.86 + d, 0.52, 1.16 + d, 0.1, 1.2 + d);
  shape(ctx, look.color, -0.04, 1.04 + d, 0.32, 0.78 + d, 0.62, 1.1 + d, 0.5, 1.28 + d, 0.02, 1.26 + d); // tank
  shape(ctx, look.color, -0.62, 1 + d, -1.2, 1.22 + d, -1.16, 1.3 + d, -0.5, 1.18 + d);  // tail
  line(ctx, 0.13, INK, -0.72, 1.2 + d, -0.1, 1.14 + d, 0.06, 1.24 + d); // seat
  shape(ctx, look.color, 0.6, 0.98 + d, 1.3, 1.02 + d, 1.26, 1.1 + d, 0.62, 1.12 + d);   // front mudguard
  line(ctx, 0.07, INK, 0.56, 1.22 + d, 0.48, 1.44 + d, 0.36, 1.47 + d); // bars
  shape(ctx, SNOW, 0.58, 1.16 + d, 0.78, 1.18 + d, 0.68, 1.48 + d, 0.52, 1.46 + d); // number plate
}

// The rider, in the bike's own space. `lean` is 1 for right back, -1 for right forward.
export function drawRider(ctx, look, { lean = 0, squash = 0, stand = 0 }) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const hipX = -0.22 - lean * 0.34, hipY = 1.32 + stand * 0.22 - Math.abs(lean) * 0.04 - squash * 1.5;
  const tilt = 0.62 - lean * 0.6;
  const neckX = hipX + Math.sin(tilt) * 0.66, neckY = hipY + Math.cos(tilt) * 0.66;
  const handX = 0.38, handY = 1.47 - squash, footX = 0, footY = 0.5 - squash;
  const [kneeX, kneeY] = joint(hipX, hipY, footX, footY, 0.52, 0.52, 1);
  line(ctx, 0.25, INK, hipX, hipY, kneeX, kneeY);
  line(ctx, 0.19, INK, kneeX, kneeY, footX, footY);
  line(ctx, 0.2, SNOW, kneeX + (footX - kneeX) * 0.45, kneeY + (footY - kneeY) * 0.45, footX, footY + 0.02);
  line(ctx, 0.17, SNOW, footX - 0.02, footY - 0.02, footX + 0.2, footY - 0.03);
  line(ctx, 0.4, look.color, hipX + 0.02, hipY + 0.06, neckX, neckY - 0.08);
  const shoulderX = neckX - 0.02, shoulderY = neckY - 0.1;
  const [elbowX, elbowY] = joint(shoulderX, shoulderY, handX, handY, 0.4, 0.42, 1);
  line(ctx, 0.19, look.dark, shoulderX, shoulderY, elbowX, elbowY, handX, handY);
  disc(ctx, INK, handX, handY, 0.1);
  drawHead(ctx, look, neckX + 0.07, neckY + 0.22, -tilt * 0.35 + 0.2);
}

// A helmet in a woolly hat
function drawHead(ctx, look, x, y, turn) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  disc(ctx, SNOW, 0, 0, 0.29);
  shape(ctx, SNOW, 0, -0.27, 0.36, -0.2, 0.4, -0.04, 0.2, 0.06);
  shape(ctx, INK, 0.08, -0.06, 0.32, -0.05, 0.3, 0.13, 0.06, 0.13);
  ctx.fillStyle = look.color;
  ctx.beginPath();
  ctx.arc(0, 0.06, 0.31, 0.05, Math.PI - 0.05);
  ctx.fill();
  line(ctx, 0.11, look.dark, -0.3, 0.08, 0.3, 0.1);
  disc(ctx, SNOW, -0.06, 0.42, 0.11);
  ctx.restore();
}

// Someone who has come off, sat in the mud with their arms up
export function drawFallen(ctx, look, spin, t) {
  ctx.save();
  ctx.translate(0, 0.42);
  ctx.rotate(spin);
  ctx.lineCap = 'round';
  const wave = Math.sin(t * 14) * 0.1;
  line(ctx, 0.24, INK, 0, -0.2, 0.42, -0.02, 0.8, -0.22);
  line(ctx, 0.18, SNOW, 0.72, -0.2, 0.84, -0.2, 0.86, 0);
  line(ctx, 0.4, look.color, 0, -0.12, -0.12, 0.34);
  line(ctx, 0.18, look.dark, -0.1, 0.34, -0.44, 0.56, -0.5 + wave, 0.94);
  line(ctx, 0.18, look.dark, -0.1, 0.34, 0.24, 0.52, 0.36 + wave, 0.9);
  drawHead(ctx, look, -0.12, 0.7, 0.1);
  ctx.restore();
}

// ---- Scenery, drawn once onto small canvases ----

export function sprite(width, height, scale, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(width * scale));
  canvas.height = Math.max(1, Math.ceil(height * scale));
  const ctx = canvas.getContext('2d');
  ctx.translate(canvas.width / 2, canvas.height);
  ctx.scale(scale, -scale);
  draw(ctx);
  return { canvas, width, height };
}

// The same "random" numbers every time, so the scenery never shimmers.
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

export function birch(scale, seed) {
  const tall = 8 + hash(seed) * 4;
  return sprite(5, tall + 0.4, scale, (ctx) => {
    ctx.lineCap = 'round';
    const bend = (hash(seed + 5) - 0.5) * 0.8;
    const at = (t) => bend * t * t;
    for (let i = 0; i < 7; i++) {
      const t = 0.42 + i * 0.085, side = i % 2 ? 1 : -1, long = (1.05 - t) * 3.4;
      const x = at(t), y = t * tall;
      line(ctx, 0.09, INK, x, y, x + side * long * 0.6, y + long * 0.55);
      line(ctx, 0.05, INK, x + side * long * 0.35, y + long * 0.32, x + side * long * 0.4, y + long * 0.8);
      for (let k = 0; k < 3; k++) disc(ctx, BUD, x + side * long * (0.3 + k * 0.16), y + long * (0.34 + k * 0.1) + (k % 2) * 0.12, 0.11);
    }
    for (let i = 0; i < 12; i++) line(ctx, 0.42 * (1 - i / 14), SNOW, at(i / 12), (i / 12) * tall, at((i + 1) / 12), ((i + 1) / 12) * tall);
    for (let i = 0; i < 12; i++) {
      const t = 0.04 + i * 0.075 + hash(seed + i) * 0.03, w = 0.2 * (1 - t * 0.8), side = hash(seed * 3 + i) > 0.5 ? 1 : -1;
      line(ctx, 0.07, INK, at(t) + side * w, t * tall, at(t) + side * w * 0.1, t * tall + 0.03);
    }
  });
}

const HATS = ['#e5322d', '#2b6cf0', BUD, '#ffd21f', '#7a3ee0', SNOW];
export function fans(scale, seed) {
  return sprite(6, 2.6, scale, (ctx) => {
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const x = -2.3 + i * 0.9 + hash(seed + i) * 0.3, h = 1.2 + hash(seed + i * 7) * 0.35;
      const coat = HATS[Math.floor(hash(seed + i * 3) * 6)], hat = HATS[Math.floor(hash(seed + i * 5 + 1) * 6)];
      line(ctx, 0.62, coat === SNOW ? PLUM : coat, x, 0.3, x, h - 0.2);
      if (hash(seed + i * 11) > 0.45) line(ctx, 0.17, coat === SNOW ? PLUM : coat, x + 0.2, h - 0.1, x + 0.45, h + 0.7);
      disc(ctx, ['#f3c39c', '#a86a43', '#6d4028', '#ffd9bb'][i % 4], x, h + 0.3, 0.25);
      ctx.fillStyle = hat;
      ctx.beginPath(); ctx.arc(x, h + 0.36, 0.28, 0, Math.PI); ctx.fill();
      disc(ctx, INK, x, h + 0.68, 0.09);
    }
    // Knocked back towards the hills, so riders stand out in front of them
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(201,104,138,.5)';
    ctx.fillRect(-3, 0, 6, 2.6);
  });
}

export function shack(scale) {
  return sprite(11, 8, scale, (ctx) => {
    shape(ctx, PLUM, -4, 0, 4, 0, 4, 3.2, -4, 3.2);
    for (let i = 1; i < 8; i++) line(ctx, 0.05, '#7d2f50', -4 + i, 0, -4 + i, 3.2);
    shape(ctx, SNOW, -4.8, 3, 4.8, 3, 3, 5.4, -3, 5.4);
    shape(ctx, PLUM, -1, 5.2, 1, 5.2, 1, 6, -1, 6);
    shape(ctx, SNOW, -1.4, 5.9, 1.4, 5.9, 0, 6.8);
    shape(ctx, INK, -0.8, 0, 0.8, 0, 0.8, 2.2, -0.8, 2.2);
    shape(ctx, '#ffd21f', 1.7, 1.2, 3, 1.2, 3, 2.3, 1.7, 2.3);
    shape(ctx, '#ffd21f', -3, 1.2, -1.7, 1.2, -1.7, 2.3, -3, 2.3);
    disc(ctx, SNOW, 0.6, 7.2, 0.4);
    disc(ctx, SNOW, 1.2, 7.5, 0.3);
  });
}

// A strip of far hills that repeats sideways. `w` and `h` in pixels.
export function hills(w, h, kind) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  // Whole numbers of waves, so the ends meet.
  const wave = (x, parts) => parts.reduce((sum, [n, a, p]) => sum + a * Math.sin((x / w) * TURN * n + p), 0);
  if (kind === 'far') {
    const peaks = 7, step = w / peaks;
    for (let i = -1; i <= peaks; i++) {
      const k = (i + peaks) % peaks, x = i * step + step / 2, top = h * (0.12 + hash(k + 3) * 0.3), half = step * (0.75 + hash(k) * 0.3);
      shape(ctx, ROSE, x - half, h, x, top, x + half, h);
      const drop = (h - top) * 0.36, side = half * 0.36;
      shape(ctx, SNOW, x, top, x + side, top + drop, x + side * 0.4, top + drop * 0.72, x + side * 0.05, top + drop * 1.1, x - side * 0.4, top + drop * 0.7, x - side, top + drop);
    }
  } else {
    const parts = [[2, 0.09, 1], [5, 0.045, 2], [9, 0.015, 0]];
    const top = (x) => h * (0.42 + wave(x, parts));
    // Bare trees along the ridge
    for (let i = 0; i < 90; i++) {
      const x = (i / 90) * w + hash(i) * 6, y = top(x), t = h * (0.1 + hash(i + 40) * 0.12);
      ctx.fillStyle = i % 4 ? '#8d3859' : SNOW;
      ctx.fillRect(x, y - t, Math.max(1, h * 0.008), t + 4);
      if (i % 3 === 0) shape(ctx, '#8d3859', x - t * 0.28, y, x + 1, y - t * 1.15, x + t * 0.3, y);
    }
    ctx.fillStyle = PLUM;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 6) ctx.lineTo(x, top(x));
    ctx.lineTo(w, h);
    ctx.fill();
    ctx.fillStyle = SNOW;
    for (let i = 0; i < 16; i++) { // the last of the snow
      const x = 40 + hash(i + 9) * (w - 80), y = top(x) + h * (0.1 + hash(i + 70) * 0.3), r = w * (0.008 + hash(i + 20) * 0.014);
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.2, 0, 0, TURN); ctx.fill();
    }
  }
  return canvas;
}

export { PINK, ROSE, PLUM, shape, line, disc };
