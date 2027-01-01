// Draws a round on one canvas. It reads the round and never changes it.
// Must run in old TV browsers, and quickly: the garden is drawn once and only touched up when a hedge breaks.
import { COLS, DIRS, ROWS, canGo, cellAt } from './sim/maze.js?v=3';
import { position } from './sim/round.js?v=3';
import { CREAM, INK, LAWN, LEAF, LEAF_LIGHT, PATH, PATH_DARK, RED, STRAW, TALL, THICK, drawCabbage, drawGoat, drawGoose, drawHat, hash, hedge } from './art.js?v=3';

const EDGE = 0.42; // lawn to leave round the garden, in cells
const LIFT = 0.15; // draw everything a little up the path, clear of the hedge in front

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let quality = 1, slow = 0, frames = 0, s = 0, pieces = null;
  let ground = null, strips = [], drawn = '', shownMaze = null;
  let bits = [], words = [], flying = [], smooth = {}, shake = 0, clock = 0;

  function fit() {
    const ratio = Math.min(1.5, window.devicePixelRatio || 1) * quality;
    const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; drawn = ''; }
  }
  // If the TV can't keep up, draw fewer pixels. It never goes back up, so it can't flicker between the two.
  function pace(dt) {
    frames++;
    if (frames < 60) return;
    slow += dt > 0.026 ? 1 : 0;
    if (frames >= 180) {
      if (slow > 60 && quality > 0.5) quality *= 0.75;
      frames = 0;
      slow = 0;
    }
  }

  const layer = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };

  // The path and the hedges' shadows.
  function layGround(maze) {
    ground = layer((COLS + THICK) * s - 2, (ROWS + THICK) * s - 3);
    const g = ground.getContext('2d');
    g.scale(s, s);
    g.fillStyle = PATH;
    g.fillRect(0, 0, COLS + THICK, ROWS + THICK);
    for (let i = 0; i < 700; i++) {
      g.fillStyle = i % 3 ? PATH_DARK : '#e2d6fb';
      g.beginPath();
      g.arc(hash(i) * COLS, hash(i + 0.5) * ROWS, 0.012 + hash(i + 0.7) * 0.02, 0, 7);
      g.fill();
    }
    g.translate(THICK / 2, THICK / 2);
    g.fillStyle = PATH_DARK;
    eachHedge(maze, (across, c, r) => {
      if (across) g.fillRect(c - THICK / 2, r, 1 + THICK, THICK / 2 + 0.16);
      else g.fillRect(c, r - THICK / 2, THICK / 2 + 0.1, 1 + THICK);
    });
  }
  // Calls draw(across, column, line) for every hedge, from the top of the garden down.
  function eachHedge(maze, draw, only) {
    for (let r = 0; r <= ROWS; r++) {
      if (only !== undefined && only !== r) continue;
      for (let c = 0; c < COLS; c++) if (r === 0 || r === ROWS || !canGo(maze, cellAt(c, r), 0)) draw(true, c, r);
      if (r < ROWS) for (let c = 0; c <= COLS; c++) if (c === 0 || c === COLS || !canGo(maze, cellAt(c, r), 3)) draw(false, c, r);
    }
  }
  // One strip for each row, so goats can walk behind the hedge in front and in front of the one behind.
  function growStrip(maze, r) {
    const strip = strips[r] || (strips[r] = layer((COLS + 1) * s, (1 + THICK + TALL + 0.2) * s));
    const g = strip.getContext('2d');
    g.clearRect(0, 0, strip.width, strip.height);
    eachHedge(maze, (across, c, line) => {
      const list = across ? pieces.across : pieces.down, p = list[Math.floor(hash(c * 7 + line * 31 + (across ? 0 : 3)) * list.length)];
      g.drawImage(p.canvas, Math.round((c + 0.5 - THICK / 2 - p.pad) * s), Math.round((0.1 - p.pad) * s));
    }, r);
  }
  function growAll(maze) {
    pieces = { across: [1, 2, 3, 4, 5].map((n) => hedge(s, true, n)), down: [6, 7, 8, 9, 10].map((n) => hedge(s, false, n)) };
    strips = [];
    layGround(maze);
    for (let r = 0; r <= ROWS; r++) growStrip(maze, r);
  }

  // ---- What just happened ----

  const chips = (x, y, count, colors, speed = 3) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.28, v = speed * (0.3 + Math.random());
      bits.push({ x, y, z: 0.2, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6, vz: 1.5 + Math.random() * 3, size: 0.05 + Math.random() * 0.07, color: colors[i % colors.length], life: 0.9, turn: a });
    }
    if (bits.length > 160) bits = bits.slice(-160);
  };
  const say = (text, at, color = CREAM) => words.push({ text, x: Math.max(1, Math.min(COLS - 2, at.x)), y: Math.max(0.6, at.y), color, age: 0 });
  const middle = (cell) => ({ x: cell % COLS, y: Math.floor(cell / COLS) });

  function note(round, looks) {
    for (const e of round.events) {
      const goat = round.goats.find((g) => g.slot === e.slot), at = e.at || (e.cell !== undefined ? middle(e.cell) : goat ? position(goat) : null);
      if (e.type === 'smash') {
        const [dx, dy] = DIRS[e.d];
        chips(at.x + dx / 2, at.y + dy / 2, 34, [LEAF, LEAF_LIGHT, '#0f6c49', CREAM], 3.4);
        shake = 0.22;
      } else if (e.type === 'thud') chips(at.x + DIRS[e.d][0] / 2, at.y + DIRS[e.d][1] / 2, 8, [LEAF, LEAF_LIGHT], 2);
      else if (e.type === 'eat') chips(at.x, at.y, 6, ['#a5e04b', '#6fb52c'], 1.4);
      else if (e.type === 'dizzy') { say('Bonk!', at); chips(at.x, at.y, 10, [STRAW, CREAM]); shake = 0.15; } else if (e.type === 'hatknock') say('Hat’s off!', at, STRAW);
      else if (e.type === 'hat') { say('Big goat!', at, STRAW); chips(at.x, at.y, 16, [STRAW, RED]); } else if (e.type === 'shoo') { say('Shoo!', at); chips(at.x, at.y, 12, ['#8d7260', CREAM, INK]); } else if (e.type === 'landed') chips(at.x, at.y, 8, [PATH_DARK, '#e2d6fb'], 2);
      else if (e.type === 'out') {
        say(e.by === null ? 'Honked!' : 'Butted!', at);
        const side = at.x < COLS / 2 ? -1 : 1;
        flying.push({ look: looks[e.slot], x: at.x, y: at.y, vx: side * (3 + Math.random() * 2), age: 0, hat: false });
        chips(at.x, at.y, 14, [CREAM, looks[e.slot].color]);
        shake = 0.3;
      }
    }
  }

  // ---- A frame ----

  function shadow(x, y, wide, dark = 0.3) {
    ctx.fillStyle = `rgba(48,28,104,${dark})`;
    ctx.beginPath();
    ctx.ellipse(x, y, wide, wide * 0.36, 0, 0, 7);
    ctx.fill();
  }
  function label(text, x, y, size, color, edge = INK) {
    ctx.font = `400 ${size}px 'Rammetto One', 'Arial Black', sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.3;
    ctx.strokeStyle = edge;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function oneGoat(round, g, look, time) {
    const at = position(g), was = smooth[g.slot];
    // Corners cut a little in the rules are smoothed over here.
    const near = was && Math.hypot(at.x - was.x, at.y - was.y) < 1;
    const x = near ? was.x + (at.x - was.x) * 0.55 : at.x, y = near ? was.y + (at.y - was.y) * 0.55 : at.y;
    const walked = near ? Math.hypot(x - was.x, y - was.y) : 0, grown = was ? was.grown + ((g.hat ? 1 : 0) - was.grown) * 0.2 : 0;
    const me = smooth[g.slot] = { x, y, grown, step: (was ? was.step : 0) + walked * 9 };
    const pulse = g.hat && g.hat < 2 && Math.sin(time * 22) > 0 ? 0.12 : 0; // about to shrink
    const size = 1.06 + (0.5 - pulse) * grown;
    shadow(x, y + 0.3, 0.33 * size);
    if (g.charge) { // speed lines
      const [dx, dy] = DIRS[g.d];
      ctx.strokeStyle = CREAM;
      ctx.lineWidth = 0.06;
      ctx.beginPath();
      for (const off of [-0.2, 0, 0.2]) { ctx.moveTo(x - dx * 0.4 - dy * off, y - dy * 0.4 - dx * off); ctx.lineTo(x - dx * (1 + Math.random() * 0.5) - dy * off, y - dy * (1 + Math.random() * 0.5) - dx * off); }
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(x, y + 0.34 - 0.34 * size);
    ctx.scale(size, size);
    if (g.dizzy) ctx.rotate(Math.sin(time * 9) * 0.12);
    if (g.safe && Math.sin(time * 30) > 0.2) ctx.globalAlpha = 0.45;
    drawGoat(ctx, { look, d: g.d, step: g.moving || g.shove ? me.step : 0, dizzy: g.dizzy > 0, hat: g.hat > 0, charging: g.charge > 0 });
    ctx.restore();
    if (g.dizzy) for (let i = 0; i < 3; i++) star(x + Math.cos(time * 5 + i * 2.1) * 0.34, y - 0.52 + Math.sin(time * 5 + i * 2.1) * 0.1);
  }
  function star(x, y) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.045 : 0.11, a = i * 0.628 - 1.57; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    ctx.closePath();
    ctx.fillStyle = STRAW;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.035;
    ctx.stroke();
    ctx.fill();
  }

  function oneGoose(goose, round, time) {
    const at = position(goose);
    if (goose.d === 1 || goose.d === 3) goose.left = goose.d === 3;
    const high = goose.land > 0 ? goose.land : 0;
    shadow(at.x, at.y + 0.3, 0.3 + high * 0.14, 0.42 - high * 0.12);
    if (high > 1.1) return;
    ctx.save();
    ctx.translate(at.x, at.y - high * 4.5);
    ctx.scale(1.08, 1.08);
    drawGoose(ctx, { left: goose.left, step: goose.moving ? time * 13 : 0, flap: high || round.wild ? Math.sin(time * 24) * 0.5 + 0.5 : undefined, wild: round.wild });
    ctx.restore();
  }

  // Draw into the part of the screen given by `box`, as shares of it. `names`: show them over the goats.
  function draw(round, looks, box, dt, names) {
    fit();
    pace(dt);
    const W = canvas.width, H = canvas.height, bx = box.x * W, by = box.y * H, bw = box.w * W, bh = box.h * H;
    const size = Math.floor(Math.min(bw / (COLS + EDGE * 2), bh / (ROWS + EDGE * 2 + TALL)));
    const key = `${size}/${W}/${H}`;
    if (key !== drawn || shownMaze !== round.maze) {
      if (shownMaze !== round.maze) { smooth = {}; bits = []; words = []; flying = []; }
      s = size; drawn = key; shownMaze = round.maze;
      shownMaze.drawn = round.maze.version;
      growAll(round.maze);
    } else if (shownMaze.drawn !== round.maze.version) {
      shownMaze.drawn = round.maze.version;
      const rows = new Set();
      for (const e of round.events) if (e.type === 'smash') { const r = Math.floor(e.cell / COLS); rows.add(r); rows.add(r + (e.d === 2 ? 1 : 0)); }
      if (rows.size) { layGround(round.maze); rows.forEach((r) => growStrip(round.maze, r)); } else growAll(round.maze);
    }
    note(round, looks);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = LAWN;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#0c5039';
    for (let x = 0; x < W; x += s * 2) ctx.fillRect(x, 0, s, H);

    const time = (clock += dt);
    shake = Math.max(0, shake - dt);
    const jolt = shake * s * 0.35;
    // (left, top) is the top left corner of the first cell, in pixels.
    const left = Math.round(bx + (bw - COLS * s) / 2 + (Math.random() - 0.5) * jolt), top = Math.round(by + (bh - (ROWS + TALL) * s) / 2 + TALL * s * 0.6 + (Math.random() - 0.5) * jolt);
    const units = () => ctx.setTransform(s, 0, 0, s, left + s / 2, top + (0.5 - LIFT) * s); // now (c, r) is the middle of that cell
    ctx.drawImage(ground, left - Math.round((THICK / 2) * s), top - Math.round((THICK / 2) * s));

    units();
    for (const cell of round.cabbages) {
      const at = middle(cell);
      shadow(at.x, at.y + 0.13, 0.19, 0.25);
      drawCabbage(ctx, at.x, at.y, 0.27);
    }

    const rows = Array.from({ length: ROWS }, () => []);
    const put = (y, fn) => rows[Math.max(0, Math.min(ROWS - 1, Math.round(y)))].push({ y, fn });
    if (round.hat) {
      const at = middle(round.hat.cell), age = round.time - round.hat.since, fall = Math.max(0, 0.5 - age) * 8;
      put(at.y, () => {
        shadow(at.x, at.y + 0.26, 0.36);
        ctx.fillStyle = 'rgba(255,226,140,.75)';
        ctx.beginPath(); ctx.ellipse(at.x, at.y + 0.1, 0.46 + Math.sin(time * 5) * 0.05, 0.36, 0, 0, 7); ctx.fill();
        drawHat(ctx, at.x, at.y + 0.14 - fall - Math.abs(Math.sin(time * 4)) * 0.12, 0.92, Math.sin(time * 4) * 0.1);
      });
    }
    for (const g of round.goats) if (g.out === null) put(position(g).y, () => oneGoat(round, g, looks[g.slot], time));
    for (const goose of round.geese) if (!goose.away) put(position(goose).y, () => oneGoose(goose, round, time));

    for (let r = 0; r <= ROWS; r++) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(strips[r], left - Math.round(s / 2), top + Math.round((r - THICK / 2 - TALL - 0.1) * s));
      if (r === ROWS) break;
      units();
      rows[r].sort((a, b) => a.y - b.y).forEach((o) => o.fn());
    }

    units();
    bits = bits.filter((b) => (b.life -= dt) > 0);
    for (const b of bits) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vz -= 12 * dt; b.turn += dt * 8;
      if (b.z < 0) { b.z = 0; b.vx *= 0.8; b.vy *= 0.8; }
      ctx.save();
      ctx.translate(b.x, b.y - b.z);
      ctx.rotate(b.turn);
      ctx.fillStyle = b.color;
      ctx.fillRect(-b.size, -b.size / 2, b.size * 2, b.size);
      ctx.restore();
    }
    flying = flying.filter((f) => (f.age += dt) < 1.6);
    for (const f of flying) {
      const up = f.age * 9 - f.age * f.age * 6;
      ctx.save();
      ctx.translate(f.x + f.vx * f.age, f.y - up);
      ctx.rotate(f.age * 11 * Math.sign(f.vx));
      ctx.scale(1 + f.age * 1.1, 1 + f.age * 1.1);
      drawGoat(ctx, { look: f.look, d: 1, step: f.age * 20, dizzy: true });
      ctx.restore();
    }

    ctx.setTransform(1, 0, 0, 1, left + s / 2, top + (0.5 - LIFT) * s);
    if (names) for (const g of round.goats) {
      const at = smooth[g.slot];
      if (g.out !== null || !at) continue;
      label(looks[g.slot].name, at.x * s, (at.y - 0.52 - at.grown * 0.92) * s, s * 0.22, looks[g.slot].color, looks[g.slot].ink === '#2b140a' ? INK : CREAM);
      if (g.food >= 3 && !g.hat && !g.dizzy) { ctx.save(); ctx.translate(at.x * s, (at.y - 0.92) * s); ctx.scale(s, s); star(0, Math.sin(time * 8) * 0.04); ctx.restore(); }
    }
    words = words.filter((w) => (w.age += dt) < 1.1);
    for (const w of words) label(w.text, w.x * s, (w.y - 0.7 - w.age * 0.7) * s, s * 0.42 * Math.min(1, 0.4 + w.age * 6), w.color);
  }

  return { draw };
}
