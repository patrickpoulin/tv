// Goats, geese, hedges and the hat, all drawn in code. One unit is one cell of the maze.
export const INK = '#1d1436', PATH = '#cdbcf4', PATH_DARK = '#b19be3', LEAF = '#17905a', LEAF_LIGHT = '#35b374', LEAF_DARK = '#0b5b3e',
  LAWN = '#0a4632', STRAW = '#ffc233', CREAM = '#fff6e2', HORN = '#d9b98a', CABBAGE = '#a5e04b', RED = '#e5322d';
const LINE = 0.045;
let pen = LINE; // the outline; thinner when a goat is drawn very large

export function hash(n) { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); }

function blob(ctx, x, y, rx, ry, fill, turn = 0, outline = true) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (outline) ctx.stroke();
}
function path(ctx, points, fill, closed = true) {
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : p.length === 4 ? ctx.quadraticCurveTo(p[0], p[1], p[2], p[3]) : ctx.lineTo(p[0], p[1])));
  if (closed) ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.stroke();
}
function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function setUp(ctx) { ctx.strokeStyle = INK; ctx.lineWidth = pen; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; }

function leg(ctx, x, top, bottom, fill) {
  ctx.lineWidth = 0.06 + pen * 1.55;
  ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
  ctx.lineWidth = 0.06;
  ctx.strokeStyle = fill;
  ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom - pen * 0.78); ctx.stroke();
  setUp(ctx);
}
// A goat's eye has a sideways pupil. Dizzy goats get crosses.
function eye(ctx, x, y, r, dizzy) {
  if (dizzy) {
    ctx.lineWidth = 0.035;
    ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); ctx.stroke();
    ctx.lineWidth = pen;
    return;
  }
  blob(ctx, x, y, r, r, STRAW, 0, false);
  ctx.fillStyle = INK;
  ctx.fillRect(x - r * 0.72, y - r * 0.3, r * 1.44, r * 0.6);
}

export function drawHat(ctx, x, y, size, turn = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(size, size);
  setUp(ctx);
  ctx.lineWidth = pen / size;
  path(ctx, [[-0.27, 0], [-0.27, -0.36, -0.13, -0.36], [0, -0.27, 0.13, -0.36], [0.27, -0.36, 0.27, 0]], STRAW);
  ctx.fillStyle = RED;
  ctx.fillRect(-0.262, -0.11, 0.524, 0.09);
  path(ctx, [[-0.52, -0.13], [-0.4, 0.13, 0, 0.12], [0.4, 0.13, 0.52, -0.13], [0.34, -0.01, 0, -0.01], [-0.34, -0.01, -0.52, -0.13]], STRAW);
  ctx.restore();
}

// Draws a goat with its feet at (0, 0.34). `o`: { look, d, step, dizzy, hat, charging, pen }
export function drawGoat(ctx, o) {
  const { look } = o, swing = Math.sin(o.step) * 0.07, bob = Math.abs(Math.sin(o.step)) * 0.03;
  pen = o.pen || LINE;
  setUp(ctx);
  if (o.d === 1 || o.d === 3) {
    ctx.save();
    if (o.d === 3) ctx.scale(-1, 1);
    leg(ctx, -0.17 - swing, 0.1, 0.34, look.dark);
    leg(ctx, 0.17 + swing, 0.1, 0.34, look.dark);
    ctx.translate(0, -bob);
    path(ctx, [[-0.3, -0.08], [-0.4, -0.22, -0.41, -0.25], [-0.28, -0.24, -0.21, -0.12]], CREAM);          // tail
    rounded(ctx, -0.34, -0.17, 0.6, 0.35, 0.16);
    ctx.fillStyle = look.color; ctx.fill(); ctx.stroke();
    ctx.translate(0, bob);
    leg(ctx, -0.21 + swing, 0.12, 0.34, look.color);
    leg(ctx, 0.13 - swing, 0.12, 0.34, look.color);
    ctx.translate(0, -bob);
    const down = o.charging ? 0.75 : 0.12; // head down to charge
    ctx.translate(0.2, -0.13);
    ctx.rotate(down);
    path(ctx, [[-0.13, 0.13], [-0.07, -0.12], [0.1, -0.12], [0.1, 0.12]], look.color);                      // neck
    path(ctx, [[0.17, 0.02], [0.2, 0.16, 0.13, 0.2], [0.1, 0.1, 0.08, 0]], CREAM);                          // beard
    path(ctx, [[-0.06, -0.2], [-0.02, -0.32, 0.1, -0.28], [0.3, -0.16, 0.29, -0.06], [0.24, 0.05, 0.1, 0.02], [-0.06, 0, -0.06, -0.2]], CREAM); // face
    path(ctx, [[-0.02, -0.17], [-0.2, -0.2, -0.24, -0.08], [-0.12, -0.06, -0.02, -0.11]], look.dark);       // ear
    eye(ctx, 0.08, -0.16, 0.055, o.dizzy);
    blob(ctx, 0.25, -0.08, 0.018, 0.018, INK, 0, false);
    if (o.hat) drawHat(ctx, 0.06, -0.28, 0.72, -0.1);
    path(ctx, [[-0.01, -0.25], [-0.06, -0.5, -0.27, -0.42], [-0.16, -0.4, -0.12, -0.21]], HORN);            // horn, through the hat
    ctx.restore();
    pen = LINE;
    return;
  }
  const away = o.d === 0;
  leg(ctx, -0.14, 0.1, 0.34 - Math.max(0, swing), look.dark);
  leg(ctx, 0.14, 0.1, 0.34 - Math.max(0, -swing), look.dark);
  ctx.save();
  ctx.translate(0, -bob);
  if (away) { // head beyond the body
    head(ctx, o, -0.21, true);
    blob(ctx, 0, 0.04, 0.23, 0.22, look.color);
    path(ctx, [[-0.07, -0.02], [-0.1, -0.17, 0, -0.2], [0.1, -0.17, 0.07, -0.02], [0, 0.05, -0.07, -0.02]], CREAM);
  } else {
    blob(ctx, 0, -0.03, 0.23, 0.22, look.color);
    head(ctx, o, o.charging ? 0.07 : -0.08, false);
  }
  ctx.restore();
  pen = LINE;
}
const horns = (ctx) => { for (const s of [-1, 1]) path(ctx, [[s * 0.03, -0.15], [s * 0.1, -0.4, s * 0.29, -0.33], [s * 0.18, -0.3, s * 0.13, -0.12]], HORN); };
function head(ctx, o, y, away) {
  ctx.save();
  ctx.translate(0, y);
  for (const s of [-1, 1]) {
    path(ctx, [[s * 0.1, -0.1], [s * 0.33, -0.16, s * 0.3, 0.02], [s * 0.18, 0.03, s * 0.1, -0.02]], o.look.dark);
  }
  if (!o.hat) horns(ctx);
  if (away) blob(ctx, 0, -0.05, 0.15, 0.14, o.look.color);
  else {
    path(ctx, [[-0.07, 0.17], [0, 0.42, 0.07, 0.17]], CREAM);
    path(ctx, [[-0.14, -0.13], [0, -0.24, 0.14, -0.13], [0.15, 0.02, 0.09, 0.16], [0, 0.24, -0.09, 0.16], [-0.15, 0.02, -0.14, -0.13]], CREAM);
    eye(ctx, -0.075, -0.05, 0.05, o.dizzy);
    eye(ctx, 0.075, -0.05, 0.05, o.dizzy);
    blob(ctx, -0.03, 0.13, 0.015, 0.02, INK, 0, false);
    blob(ctx, 0.03, 0.13, 0.015, 0.02, INK, 0, false);
  }
  if (o.hat) { drawHat(ctx, 0, -0.16, 0.78); horns(ctx); }
  ctx.restore();
}

// A Canada goose, side on. `o`: { left, step, flap, wild }
export function drawGoose(ctx, o) {
  const swing = Math.sin(o.step) * 0.06, reach = o.wild ? 0.1 : 0;
  setUp(ctx);
  ctx.save();
  if (o.left) ctx.scale(-1, 1);
  ctx.lineWidth = 0.05;
  ctx.beginPath();
  ctx.moveTo(-0.05, 0.16); ctx.lineTo(-0.05 + swing, 0.33); ctx.lineTo(0.04 + swing, 0.33);
  ctx.moveTo(0.06, 0.16); ctx.lineTo(0.06 - swing, 0.33); ctx.lineTo(0.15 - swing, 0.33);
  ctx.stroke();
  ctx.lineWidth = LINE;
  path(ctx, [[-0.4, -0.08], [-0.2, -0.13, 0, -0.14], [0.26, -0.14, 0.24, 0.06], [0.16, 0.24, -0.08, 0.21], [-0.28, 0.16, -0.4, -0.08]], '#8d7260');
  path(ctx, [[-0.4, -0.08], [-0.26, 0.17, -0.06, 0.21], [-0.14, 0.06, -0.22, -0.02]], CREAM);
  if (o.flap === undefined) path(ctx, [[-0.26, -0.04], [-0.1, -0.16, 0.08, -0.06], [0.04, 0.12, -0.12, 0.1], [-0.22, 0.06, -0.26, -0.04]], '#6b5346');
  else path(ctx, [[0.1, -0.06], [0, -0.1 - o.flap * 0.4, -0.24, -0.08 - o.flap * 0.5], [-0.22, 0, -0.08, 0.04]], '#6b5346');
  ctx.save();
  ctx.translate(0.17, 0.02);
  ctx.rotate(o.wild ? 0.5 : Math.sin(o.step) * 0.07);
  path(ctx, [[-0.09, 0], [-0.06, -0.2, -0.03, -0.38 - reach], [0.02, -0.5 - reach, 0.12, -0.44 - reach], [0.16, -0.36 - reach, 0.06, -0.31 - reach], [0.04, -0.2, 0.09, 0]], INK);
  path(ctx, [[0.12, -0.44 - reach], [0.28, -0.38 - reach], [0.1, -0.33 - reach]], o.wild ? RED : '#4d4468');
  blob(ctx, 0.015, -0.36 - reach, 0.04, 0.055, CREAM, 0.3, false);
  blob(ctx, 0.075, -0.415 - reach, 0.02, 0.02, o.wild ? '#ff6a5e' : CREAM, 0, false);
  ctx.restore();
  ctx.restore();
}

export function drawCabbage(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  setUp(ctx);
  ctx.lineWidth = 0.09;
  blob(ctx, -0.34, 0.08, 0.4, 0.42, '#6fb52c');
  blob(ctx, 0.34, 0.08, 0.4, 0.42, '#6fb52c');
  blob(ctx, 0, -0.04, 0.46, 0.46, CABBAGE);
  ctx.strokeStyle = '#6fb52c';
  ctx.beginPath(); ctx.moveTo(0, 0.38); ctx.lineTo(0, -0.24); ctx.moveTo(0, 0.12); ctx.lineTo(-0.22, -0.12); ctx.moveTo(0, 0.12); ctx.lineTo(0.22, -0.12); ctx.stroke();
  ctx.restore();
}

// ---- Hedges ----

export const THICK = 0.3, TALL = 0.25; // how wide a hedge is, and how high it stands up from the path

// A piece of hedge as its own picture, `s` pixels to a cell. `across` runs left to right.
export function hedge(s, across, seed) {
  const canvas = document.createElement('canvas'), w = across ? 1 + THICK : THICK, d = across ? THICK : 1 + THICK, pad = 0.04;
  canvas.width = Math.ceil((w + pad * 2) * s);
  canvas.height = Math.ceil((d + TALL + pad * 2) * s);
  const ctx = canvas.getContext('2d');
  ctx.scale(s, s);
  ctx.translate(pad, pad);
  const speckle = (x, y, wide, high, colors, count, size) => {
    for (let i = 0; i < count; i++) {
      const k = seed * 97 + i * 5;
      ctx.beginPath();
      ctx.ellipse(x + hash(k) * wide, y + hash(k + 1) * high, size * (0.7 + hash(k + 2) * 0.6), size * 0.6, hash(k + 3) * 3, 0, 7);
      ctx.fillStyle = colors[i % colors.length];
      ctx.fill();
    }
  };
  rounded(ctx, 0, d - 0.12, w, TALL + 0.12, 0.08);
  ctx.save();
  ctx.fillStyle = LEAF_DARK; ctx.fill(); ctx.clip();
  speckle(0, d, w, TALL, ['#0f6c49', '#084a32'], across ? 26 : 8, 0.05);
  ctx.restore();
  rounded(ctx, 0, 0, w, d, 0.09);
  ctx.save();
  ctx.fillStyle = LEAF; ctx.fill(); ctx.clip();
  speckle(0, 0, w, d, [LEAF_LIGHT, '#127a4c', '#22a266'], 44, 0.055);
  for (let i = 0; i < 2; i++) { // a flower or two
    if (hash(seed * 31 + i) < 0.55) continue;
    const x = w * (0.28 + hash(seed * 7 + i) * 0.44), y = d * (0.28 + hash(seed * 11 + i) * 0.44);
    ctx.fillStyle = i ? '#ffb3d1' : CREAM;
    for (let p = 0; p < 5; p++) { ctx.beginPath(); ctx.arc(x + Math.cos(p * 1.257) * 0.034, y + Math.sin(p * 1.257) * 0.034, 0.027, 0, 7); ctx.fill(); }
    ctx.fillStyle = STRAW;
    ctx.beginPath(); ctx.arc(x, y, 0.02, 0, 7); ctx.fill();
  }
  ctx.restore();
  return { canvas, pad };
}
