// Draws the race on one canvas. It reads the race and never changes it.
// Must run in old TV browsers, and quickly: scenery is drawn once and reused.
import { LANES } from './sim/track.js?v=2';
import { BUD, INK, MUD, PINK, PLUM, SNOW, birch, disc, drawBike, drawFallen, drawRider, fans, hash, hills, line, shack, shape } from './art.js?v=2';

const LANE = 1.3;                 // metres between lanes
const MARGIN = 0.5;               // verge on each side
const WIDTH = LANES * LANE + MARGIN * 2;
const SKEW = 0.5, RISE = 0.6;     // how the far side of the track sits: across and up
const laneZ = (lane) => MARGIN + (lane + 0.5) * LANE;
const TALL = [0, 20, 16, 13, 11.5]; // metres of height shown, by how many strips there are

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let quality = 1, slow = 0, frames = 0, sets = {}, track = null, scenery = [];
  const cams = {};
  let bits = []; // flying mud and water

  function fit() {
    const ratio = Math.min(1.5, window.devicePixelRatio || 1) * quality;
    const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; sets = {}; }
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

  function setFor(h, scale) {
    const key = `${Math.round(h)}/${scale.toFixed(1)}`;
    if (!sets[key]) {
      sets[key] = {
        far: hills(Math.round(h * 3.2 + 500), Math.round(h * 0.5), 'far'),
        near: hills(Math.round(h * 2.6 + 700), Math.round(h * 0.42), 'near'),
        birches: [1, 2, 3, 4].map((s) => birch(scale, s * 13)),
        fans: [1, 2, 3].map((s) => fans(scale, s * 29)),
        shack: shack(scale),
      };
    }
    return sets[key];
  }

  // Trees and people keep the same places for a whole race.
  function plant() {
    scenery = [];
    for (let x = track.start; x < track.end; x += 5.5) {
      const n = Math.round(x * 2);
      if (hash(n) < 0.72) scenery.push({ kind: 'birch', x: x + hash(n + 1) * 4, z: WIDTH + 0.7 + hash(n + 2) * 3, n: Math.floor(hash(n + 3) * 4) });
    }
    const crowd = (x, count) => { for (let i = 0; i < count; i++) scenery.push({ kind: 'fans', x: x + i * 5.6, z: WIDTH + 0.55, n: (i + Math.floor(Math.abs(x))) % 3 }); };
    crowd(-22, 9);
    crowd(track.length - 26, 10);
    track.ramps.forEach((x, i) => crowd(x + 4 + (i % 3) * 4, 1 + (i % 2)));
    track.laps.forEach((x) => scenery.push({ kind: 'shack', x: x + 62, z: WIDTH + 4, n: 0 }));
    scenery.sort((a, b) => b.z - a.z);
  }

  function resetCameras() { for (const k in cams) delete cams[k]; bits = []; }

  // ---- One strip ----

  // pane: { slot, x, y, w, h } as shares of the screen. `tall` is metres of height to show.
  function strip(race, looks, pane, dt, options) {
    const px = pane.x * canvas.width, py = pane.y * canvas.height, w = pane.w * canvas.width, h = pane.h * canvas.height;
    const tall = options.tall || TALL[1], S = h / tall, set = setFor(h, S);
    const b = race.bikes.find((k) => k.slot === pane.slot) || race.bikes[0];

    // Look further ahead the faster it goes; look up only for a jump that needs it.
    let cam = cams[pane.slot];
    const wide = w / S;
    const lead = options.still === undefined ? wide * (0.34 - Math.min(1, b.v / 30) * 0.1) : wide * options.still;
    const groundY = (track.height(b.x) + track.height(b.x + 7) + track.height(b.x - 3)) / 3;
    const wantY = groundY + Math.max(0, b.y - groundY + 3.1 - tall * 0.5) * 0.85;
    if (!cam) cam = cams[pane.slot] = { lead, y: wantY };
    cam.lead += (lead - cam.lead) * Math.min(1, dt * 1.6);
    cam.y += (wantY - cam.y) * Math.min(1, dt * 5);
    const left = b.x - cam.lead, base = h * (options.base || 0.86);
    const X = (x, z) => (x - left + z * SKEW) * S;
    const Y = (y, z) => base - (y - cam.y) * S - z * RISE * S;

    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, w, h);
    ctx.clip();
    ctx.translate(px, py);

    // Sky and hills
    ctx.fillStyle = PINK;
    ctx.fillRect(0, 0, w, h);
    disc(ctx, '#ffd0c4', w * 0.7, h * 0.3, h * 0.2);
    disc(ctx, SNOW, w * 0.7, h * 0.3, h * 0.135);
    const horizon = base - WIDTH * RISE * S;
    band(set.far, left * S * 0.06, horizon + h * 0.03 + cam.y * S * 0.05, w);
    band(set.near, left * S * 0.2, horizon + h * 0.14 + cam.y * S * 0.14, w);

    const from = Math.max(track.start, left - WIDTH - 2), to = Math.min(track.end, left + wide + 2);

    // Behind the track
    shapeAlong(from, to, (x) => [X(x, WIDTH + 5), Y(track.height(x), WIDTH + 5)], h, '#c9688a');
    for (const s of scenery) {
      const at = s.x + s.z * SKEW - left;
      if (at < -6 || at > wide + 6) continue;
      const art = s.kind === 'birch' ? set.birches[s.n] : s.kind === 'fans' ? set.fans[s.n] : set.shack;
      const jump = s.kind === 'fans' ? Math.abs(Math.sin(race.time * 7 + s.x)) * 0.16 : 0;
      ctx.drawImage(art.canvas, at * S - art.canvas.width / 2, Y(track.height(s.x) + jump, s.z) - art.canvas.height + 2);
    }

    drawTrack(from, to, X, Y, h, S);
    for (const mark of track.hazards) if (mark.x < to && mark.x + mark.length > from) drawHazard(mark, X, Y, S);
    track.laps.forEach((x, i) => gantry(x, i ? `LAP ${i + 1}` : 'START', X, Y, S, from, to, true));
    gantry(track.length, 'FINISH', X, Y, S, from, to, true);

    // Bikes, far lanes first
    const order = race.bikes.slice().sort((a, c) => c.z - a.z);
    for (const k of order) if (k.x > left - 4 && k.x < left + wide + 4) drawOne(k, looks[k.slot], X, Y, S, race, pane.slot === k.slot, options);
    drawBits(X, Y, S);
    track.laps.forEach((x, i) => gantry(x, i ? `LAP ${i + 1}` : 'START', X, Y, S, from, to, false));
    gantry(track.length, 'FINISH', X, Y, S, from, to, false);
    ctx.restore();
  }

  function band(image, shift, bottom, w) {
    const first = -(((shift % image.width) + image.width) % image.width);
    for (let x = first; x < w; x += image.width) ctx.drawImage(image, Math.round(x), Math.round(bottom - image.height));
  }

  // Fill everything below a line that follows the ground.
  function shapeAlong(from, to, at, bottom, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    let [x, y] = at(from);
    ctx.moveTo(x, bottom);
    ctx.lineTo(x, y);
    walk(from, to, (p) => { [x, y] = at(p); ctx.lineTo(x, y); });
    ctx.lineTo(x, bottom);
    ctx.fill();
  }
  // Visit each corner of the ground between two places.
  function walk(from, to, visit) {
    visit(from);
    for (let i = track.segment(from) + 1; i < track.points.length && track.points[i].x < to; i++) visit(track.points[i].x);
    visit(to);
  }

  function drawTrack(from, to, X, Y, h, S) {
    const H = track.height;
    // The top, then darker or lighter where it climbs or drops
    ctx.fillStyle = MUD;
    ctx.beginPath();
    let first = true;
    walk(from, to, (x) => { ctx[first ? 'moveTo' : 'lineTo'](X(x, WIDTH), Y(H(x), WIDTH)); first = false; });
    const xs = [];
    walk(from, to, (x) => xs.push(x));
    for (let i = xs.length - 1; i >= 0; i--) ctx.lineTo(X(xs[i], 0), Y(H(xs[i]), 0));
    ctx.fill();
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i], c = xs[i + 1], ya = H(a), yc = H(c), slope = (yc - ya) / (c - a);
      if (Math.abs(slope) < 0.05) continue;
      const k = Math.min(1, Math.abs(slope) * 1.7);
      ctx.fillStyle = slope > 0 ? `rgba(196,132,82,${k * 0.9})` : `rgba(58,29,18,${k * 0.55})`;
      ctx.beginPath();
      ctx.moveTo(X(a, 0), Y(ya, 0)); ctx.lineTo(X(c, 0) + 0.7, Y(yc, 0));
      ctx.lineTo(X(c, WIDTH) + 0.7, Y(yc, WIDTH)); ctx.lineTo(X(a, WIDTH), Y(ya, WIDTH));
      ctx.fill();
    }
    // Ruts between the lanes, and snow along both sides
    ctx.lineJoin = 'round';
    const along = (z, width, color) => {
      ctx.strokeStyle = color; ctx.lineWidth = width * S; ctx.beginPath();
      xs.forEach((x, i) => ctx[i ? 'lineTo' : 'moveTo'](X(x, z), Y(H(x), z)));
      ctx.stroke();
    };
    for (let l = 1; l < LANES; l++) along(MARGIN + l * LANE, 0.07, 'rgba(58,29,18,.45)');
    along(WIDTH, 0.34, SNOW);
    // The cut face at the front
    shapeAlong(from, to, (x) => [X(x, 0), Y(H(x), 0)], h, INK);
    ctx.fillStyle = '#5a3020';
    for (let i = Math.floor(from / 2.3); i < to / 2.3; i++) {
      const x = i * 2.3 + hash(i) * 2, r = (0.12 + hash(i + 50) * 0.2) * S, y = Y(H(x), 0) + (0.9 + hash(i + 90) * 2.2) * S;
      ctx.beginPath(); ctx.ellipse(X(x, 0), y, r * 1.5, r, 0, 0, 7); ctx.fill();
    }
    along(0, 0.3, SNOW);
  }

  function patch(m, X, Y, S, color, grow) {
    const y = track.height(m.x + 0.1), z = laneZ(m.lane), n = 14;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, r = 0.9 + hash(i + Math.round(m.x) + m.lane * 7) * 0.2;
      const x = m.x + m.length / 2 + Math.cos(a) * (m.length / 2 + grow) * r, across = z + Math.sin(a) * (LANE * 0.47 + grow * 0.3) * r;
      ctx[i ? 'lineTo' : 'moveTo'](X(x, across), Y(y, across));
    }
    ctx.fill();
  }

  function drawHazard(m, X, Y, S) {
    const z = laneZ(m.lane), y = track.height(m.x);
    if (m.kind === 'mud') {
      patch(m, X, Y, S, INK, 0.25);
      patch({ x: m.x + 0.5, length: m.length - 1, lane: m.lane }, X, Y, S, '#4f2a1a', -0.1);
      for (let i = 0; i < 5; i++) {
        const x = m.x + 1 + i * (m.length - 2) / 4;
        ctx.fillStyle = '#8f5c3b';
        ctx.beginPath(); ctx.ellipse(X(x, z + (i % 2 ? 0.2 : -0.2)), Y(y, z + (i % 2 ? 0.2 : -0.2)), 0.36 * S, 0.12 * S, 0, 0, 7); ctx.fill();
      }
    } else if (m.kind === 'melt') {
      patch(m, X, Y, S, SNOW, 0.45);
      patch(m, X, Y, S, '#5cc8e8', -0.1);
      for (let i = 0; i < 3; i++) line(ctx, 0.08 * S, SNOW, X(m.x + 1.6 + i * 2.2, z + 0.15 - (i % 2) * 0.3), Y(y, z + 0.15 - (i % 2) * 0.3), X(m.x + 2.8 + i * 2.2, z + 0.15 - (i % 2) * 0.3), Y(y, z + 0.15 - (i % 2) * 0.3));
    } else { // a birch log across the lane
      const a = z - LANE * 0.5, c = z + LANE * 0.5, x = m.x + 0.5;
      ctx.lineCap = 'butt';
      line(ctx, 0.52 * S, INK, X(x, a), Y(y + 0.16, a), X(x, c), Y(y + 0.16, c));
      line(ctx, 0.4 * S, SNOW, X(x, a), Y(y + 0.22, a), X(x, c), Y(y + 0.22, c));
      for (let i = 0; i < 2; i++) disc(ctx, INK, X(x + 0.06, a + 0.4 + i * 0.5), Y(y + 0.26, a + 0.4 + i * 0.5), 0.07 * S);
      if (m.lane === 0) { disc(ctx, INK, X(x, a), Y(y + 0.22, a), 0.27 * S); disc(ctx, '#e8b98a', X(x, a), Y(y + 0.22, a), 0.18 * S); }
      ctx.lineCap = 'round';
    }
  }

  // Posts either side of the track with a banner between. Drawn in two goes so bikes pass through.
  function gantry(x, text, X, Y, S, from, to, back) {
    if (x < from - 4 || x > to + 4) return;
    const y = track.height(x), high = 4.6;
    if (back) {
      for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { // a chequered line
        const z = (i * WIDTH) / 12, z2 = ((i + 1) * WIDTH) / 12, a = x + j * 0.5;
        shape(ctx, (i + j) % 2 ? INK : SNOW, X(a, z), Y(y, z), X(a + 0.5, z), Y(y, z), X(a + 0.5, z2), Y(y, z2), X(a, z2), Y(y, z2));
      }
      line(ctx, 0.3 * S, INK, X(x, WIDTH), Y(y, WIDTH), X(x, WIDTH), Y(y + high, WIDTH));
      return;
    }
    const x0 = X(x, 0), x1 = X(x, WIDTH), size = 1.05 * S;
    line(ctx, 0.3 * S, INK, x0, Y(y, 0), x0, Y(y + high, 0));
    line(ctx, 0.3 * S, INK, x0, Y(y + high, 0), x1, Y(y + high, WIDTH));
    ctx.font = `${size}px Shrikhand, serif`;
    const half = ctx.measureText(text).width / 2 + 0.5 * S, cx = (x0 + x1) / 2, cy = Y(y + high, WIDTH / 2);
    ctx.fillStyle = BUD;
    ctx.fillRect(cx - half, cy - 0.85 * S, half * 2, 1.6 * S);
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.fillText(text, cx, cy + 0.32 * S);
  }

  // ---- Bikes ----

  function drawOne(k, look, X, Y, S, race, mine, options) {
    const z = laneZ(k.z), ground = track.height(k.x);
    // Shadow
    ctx.fillStyle = 'rgba(43,20,10,.38)';
    ctx.beginPath();
    const far = Math.max(0.35, 1 - (k.y - ground) * 0.09);
    ctx.ellipse(X(k.x, z), Y(ground, z), 1.25 * S * far, 0.2 * S * far, -Math.atan2(track.height(k.x + 0.9) - track.height(k.x - 0.9), 1.8), 0, 7);
    ctx.fill();

    const squash = k.squash || 0;
    ctx.save();
    if (k.down > 0) {
      // The bike slides on its side, the rider rolls and then sits there.
      const t = k.downFor, roll = Math.min(1, t / 0.7);
      ctx.translate(X(k.x + 0.9, z), Y(ground, z));
      ctx.scale(S, -S);
      ctx.translate(0, Math.sin(roll * Math.PI) * 1.3);
      ctx.rotate(-1.5 * roll - Math.sin(roll * Math.PI) * 2);
      ctx.translate(-0.4 * roll, -0.5 * roll);
      drawBike(ctx, look, { turn: k.wheel + t * 9 });
      ctx.restore();
      ctx.save();
      ctx.translate(X(k.x - 1.6, z), Y(ground, z) - Math.sin(roll * Math.PI) * 2.2 * S);
      ctx.scale(S, -S);
      drawFallen(ctx, look, (1 - roll) * -7, t);
    } else {
      if (k.safe && race.phase !== 'countdown' && Math.floor(k.safe * 9) % 2) ctx.globalAlpha = 0.45;
      const shake = k.gas && !k.air ? Math.sin(race.time * 70 + k.slot) * 0.014 : 0;
      ctx.translate(X(k.x, z), Y(k.y + shake, z));
      ctx.scale(S, -S);
      ctx.rotate(k.angle);
      if (k.turbo || k.kick) {
        const f = 0.5 + Math.random() * 0.5;
        shape(ctx, '#ff8412', -1, 0.98, -1.5 - f * 0.7, 0.96, -1, 0.8);
        shape(ctx, '#ffe26a', -1, 0.94, -1.2 - f * 0.4, 0.92, -1, 0.84);
      }
      drawBike(ctx, look, { turn: k.wheel, squash });
      drawRider(ctx, look, { lean: k.lean, squash, stand: k.air ? 1 : k.lift > 0.1 ? 0.5 : 0 });
      ctx.restore();
      ctx.save();
      if (k.stalled) for (let i = 0; i < 4; i++) { // steam
        const t = (race.time * 1.3 + i / 4) % 1;
        ctx.globalAlpha = 1 - t;
        disc(ctx, SNOW, X(k.x - t * 1.4 + Math.sin(i * 9) * 0.3, z), Y(k.y + 1 + t * 2.4, z), (0.2 + t * 0.45) * S);
      }
    }
    ctx.restore();

    if (options.names !== false && !mine && race.time > 2) {
      ctx.font = `${Math.max(13, 0.72 * S)}px Shrikhand, serif`;
      ctx.textAlign = 'center';
      const y = Y(k.y + 3.25, z);
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(4, 0.22 * S); ctx.strokeStyle = INK; ctx.strokeText(look.name, X(k.x, z), y);
      ctx.fillStyle = look.color; ctx.fillText(look.name, X(k.x, z), y);
    }
  }

  // ---- Flying mud and water ----

  function throwBits(race, dt) {
    for (const k of race.bikes) {
      const z = laneZ(k.z), add = (color, count, up, back, x = k.x - 0.9) => {
        for (let i = 0; i < count && bits.length < 220; i++) bits.push({ color, x, y: k.y + 0.1, z: z + (Math.random() - 0.5) * 0.6, vx: k.v * 0.6 - Math.random() * back, vy: Math.random() * up, r: 0.06 + Math.random() * 0.13, t: 0.9 });
      };
      k.squash = Math.max(0, (k.squash || 0) - dt * 0.8);
      for (const e of k.events) {
        if (e.type === 'land') { k.squash = Math.min(0.2, 0.05 + e.impact * 0.012); add(MUD, 6 + Math.min(10, e.impact), 5, 4); }
        if (e.type === 'crash') add(INK, 26, 9, 8, k.x);
        if (e.type === 'log') { add(SNOW, 8, 5, 3, k.x + 0.9); k.squash = 0.14; }
        if (e.type === 'mud') add(INK, 12, 6, 6);
        if (e.type === 'melt') add('#5cc8e8', 14, 7, 5);
      }
      if (k.air || k.down || k.v < 3) continue;
      if (k.on && k.on.kind === 'mud') add(INK, 1, 5, 8);
      else if (k.on && k.on.kind === 'melt') add('#5cc8e8', 1, 5, 6);
      else if (k.gas && Math.random() < (k.turbo ? 0.5 : 0.25)) add(MUD, 1, 4, 8);
    }
    for (const p of bits) { p.t -= dt; p.vy -= 17 * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.y < track.height(p.x)) p.t = 0; }
    bits = bits.filter((p) => p.t > 0);
  }
  function drawBits(X, Y, S) {
    for (const p of bits) { ctx.fillStyle = p.color; const r = p.r * S; ctx.fillRect(X(p.x, p.z) - r, Y(p.y, p.z) - r, r * 2, r * 2); }
  }

  // ---- Everything ----

  function draw(race, looks, panes, dt, options = {}) {
    if (race.track !== track) { track = race.track; plant(); resetCameras(); }
    pace(dt);
    fit();
    throwBits(race, dt);
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const tall = TALL[panes.length];
    for (const pane of panes) strip(race, looks, pane, dt, Object.assign({ tall }, options));
    ctx.fillStyle = INK;
    for (const pane of panes) if (pane.y > 0) ctx.fillRect(0, pane.y * canvas.height - 3 * quality, canvas.width, 6 * quality);
  }

  return { draw, resetCameras, get quality() { return quality; } };
}

// The whole track in miniature, with a dot for everyone.
export function createProfile(canvas) {
  const ctx = canvas.getContext('2d');
  return (race, looks) => {
    const { track } = race, w = canvas.width, h = canvas.height, pad = 16;
    const X = (x) => pad + (Math.max(0, Math.min(track.length, x)) / track.length) * (w - pad * 2), Y = (y) => h - 18 - y * 4;
    ctx.clearRect(0, 0, w, h);
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.beginPath();
    track.points.forEach((p) => { if (p.x >= 0 && p.x <= track.length) ctx[p.x === 0 ? 'moveTo' : 'lineTo'](X(p.x), Y(p.y)); });
    ctx.lineWidth = 13; ctx.strokeStyle = INK; ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = SNOW; ctx.stroke();
    for (const x of track.laps.slice(1).concat(track.length)) line(ctx, 6, BUD, X(x), Y(0) - 10, X(x), Y(0) + 10);
    race.bikes.slice().sort((a) => (a.bot === undefined ? 1 : -1)).forEach((b) => {
      const y = Y(track.height(Math.min(b.x, track.length))), r = b.bot === undefined ? 13 : 9;
      disc(ctx, INK, X(b.x), y, r + 4);
      disc(ctx, looks[b.slot].color, X(b.x), y, r);
    });
  };
}
export { PLUM };
