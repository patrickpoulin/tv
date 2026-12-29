// Draws the kitchen, the dancer, the recipe cards on the fridge and the players in their picture frames.
// Reads the game and never changes it. Runs on the TV, so no ?. or ??.
import { CARD, FLOOR, MOVES, bodyOf, poseOn } from './moves.js?v=1';

const INK = '#33211d', LOUD = "'Spicy Rice', 'Arial Rounded MT Bold', sans-serif", PLAIN = "'Barlow Condensed', 'Arial Narrow', sans-serif";
export const RATING_COLORS = { cold: '#8fb7c9', warm: '#ffd45c', hot: '#ff9436', sizzling: '#e8402f' };
const BULBS = ['#e8402f', '#ffd45c', '#6fc7a4', '#ff9436', '#8fd0ef'];
const SAMPLE = { cards: ['shelf', 'boat', 'rope'].map((move, i) => ({ move, beat: 1 + i * CARD })) };
const FRIDGE = 0.735; // where the fridge starts, across the screen

export function createRenderer(canvas) {
  const c = canvas.getContext('2d');
  let w = 0, h = 0, room = null, small = new Map(), clock = 0;

  function size() {
    // 1080 lines at most: older TVs can't fill more in time.
    const scale = Math.min(window.devicePixelRatio || 1, 1080 / Math.max(1, canvas.clientHeight));
    const nw = Math.max(1, Math.round(canvas.clientWidth * scale)), nh = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (nw === w && nh === h) return;
    w = canvas.width = nw;
    h = canvas.height = nh;
    room = null;
    small = new Map();
  }

  // ---- Shapes ----

  function box(g, x, y, bw, bh, r, fill, line, thick) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + bw, y, x + bw, y + bh, r); g.arcTo(x + bw, y + bh, x, y + bh, r); g.arcTo(x, y + bh, x, y, r); g.arcTo(x, y, x + bw, y, r);
    g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (line) { g.strokeStyle = line; g.lineWidth = thick; g.stroke(); }
  }
  function star(g, x, y, r, fill, line) {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, d = i % 2 ? r * 0.48 : r; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    g.closePath();
    g.lineJoin = 'round';
    if (line) { g.strokeStyle = line; g.lineWidth = r * 0.34; g.stroke(); }
    g.fillStyle = fill;
    g.fill();
  }
  function text(g, words, x, y, tall, font, color, align, most) {
    g.font = `${font === LOUD ? 400 : 600} ${tall}px ${font}`;
    g.textAlign = align || 'left';
    g.textBaseline = 'alphabetic';
    g.fillStyle = color;
    if (most) { const wide = g.measureText(words).width; if (wide > most) g.font = `${font === LOUD ? 400 : 600} ${(tall * most) / wide}px ${font}`; }
    g.fillText(words, x, y);
  }
  // As many lines as it takes, at most two.
  function wrap(g, words, wide) {
    const lines = [''];
    for (const word of words.split(' ')) {
      const longer = `${lines[lines.length - 1]} ${word}`.trim();
      if (g.measureText(longer).width > wide && lines[lines.length - 1]) lines.push(word); else lines[lines.length - 1] = longer;
    }
    return lines.length > 2 ? [lines[0], lines.slice(1).join(' ')] : lines;
  }

  // ---- The kitchen, drawn once ----

  const floorLine = () => h * 0.7;
  function drawRoom() {
    room = document.createElement('canvas');
    room.width = w;
    room.height = h;
    const g = room.getContext('2d'), u = h / 100, line = floorLine();
    // Wallpaper with sprigs, and green boards below.
    g.fillStyle = '#f3b63f';
    g.fillRect(0, 0, w, line);
    for (let y = 0; y < 12; y++) for (let x = 0; x < 24; x++) {
      const px = (x + (y % 2) / 2) * 8.4 * u, py = y * 6 * u + 3 * u;
      g.fillStyle = '#e59f2b';
      for (const a of [-0.7, 0, 0.7]) { g.beginPath(); g.ellipse(px + Math.sin(a) * 1.1 * u, py - Math.cos(a) * 1.1 * u, 0.42 * u, 1.1 * u, a, 0, 7); g.fill(); }
    }
    g.fillStyle = '#2f7f72';
    g.fillRect(0, line - 22 * u, w, 22 * u);
    g.fillStyle = '#276c61';
    for (let x = 0; x < w; x += 5 * u) g.fillRect(x, line - 22 * u, 0.5 * u, 22 * u);
    g.fillStyle = '#fff1d2';
    g.fillRect(0, line - 23.4 * u, w, 2 * u);
    g.fillRect(0, line - 3 * u, w, 3 * u);
    // A window on the harbour at night, behind the dancer.
    const wx = w * 0.345, wy = 13 * u, ww = 50 * u, wh = 31 * u;
    box(g, wx - 2 * u, wy - 2 * u, ww + 4 * u, wh + 4 * u, u, '#fff1d2');
    const sky = g.createLinearGradient(0, wy, 0, wy + wh);
    sky.addColorStop(0, '#22315f'); sky.addColorStop(1, '#53659d');
    g.fillStyle = sky;
    g.fillRect(wx, wy, ww, wh);
    g.fillStyle = '#fff1d2';
    for (const [x, y] of [[8, 5], [17, 9], [30, 4], [41, 8], [36, 13], [5, 14]]) { g.beginPath(); g.arc(wx + x * u, wy + y * u, 0.3 * u, 0, 7); g.fill(); }
    g.fillStyle = '#1a2750';
    g.fillRect(wx, wy + 23 * u, ww, 8 * u);
    g.beginPath(); g.moveTo(wx, wy + 23 * u); g.quadraticCurveTo(wx + 8 * u, wy + 17 * u, wx + 19 * u, wy + 23.2 * u); g.fill();
    g.fillStyle = '#e8402f'; g.fillRect(wx + 4.7 * u, wy + 10 * u, 3 * u, 10 * u);
    g.fillStyle = '#ffd45c'; g.fillRect(wx + 5 * u, wy + 8 * u, 2.4 * u, 2 * u);
    for (const x of [38, 43]) { g.fillStyle = '#ffd45c'; g.fillRect(wx + x * u, wy + 24 * u, 1 * u, 0.8 * u); }
    box(g, wx + ww / 2 - 0.7 * u, wy, 1.4 * u, wh, 0, '#fff1d2');
    // Curtains.
    g.fillStyle = '#d94a38';
    for (const side of [0, 1]) {
      const at = (x) => (side ? wx + ww + 3 * u - x * u : wx - 3 * u + x * u);
      g.beginPath(); g.moveTo(at(0), wy - 3 * u); g.lineTo(at(17), wy - 3 * u); g.quadraticCurveTo(at(13), wy + 17 * u, at(1), wy + 24 * u); g.lineTo(at(0), wy + 24 * u); g.fill();
    }
    g.fillStyle = INK; g.fillRect(wx - 5 * u, wy - 4 * u, ww + 10 * u, 1.1 * u);
    // Checked floor, getting wider towards us.
    g.fillStyle = '#fbe9c6';
    g.fillRect(0, line, w, h - line);
    g.fillStyle = '#b8493a';
    const middle = w * 0.46, rows = [0, 3.4, 8, 14, 22, 32];
    for (let r = 0; r < 5; r++) {
      const y0 = line + rows[r] * u, y1 = line + rows[r + 1] * u, s0 = (9 + rows[r] * 0.42) * u, s1 = (9 + rows[r + 1] * 0.42) * u;
      for (let i = -16; i < 18; i++) if ((i + r) % 2 === 0) { g.beginPath(); g.moveTo(middle + i * s0, y0); g.lineTo(middle + (i + 1) * s0, y0); g.lineTo(middle + (i + 1) * s1, y1); g.lineTo(middle + i * s1, y1); g.fill(); }
    }
    // A rag rug to dance on.
    for (const [r, color] of [[1, '#1d5a66'], [0.84, '#f3b63f'], [0.68, '#d94a38'], [0.5, '#fff1d2'], [0.32, '#1d5a66']]) { g.fillStyle = color; g.beginPath(); g.ellipse(middle, h * 0.875, 42 * u * r, 7.6 * u * r, 0, 0, 7); g.fill(); }
    // The fridge.
    const fx = w * FRIDGE;
    g.fillStyle = 'rgba(51,33,29,.25)'; g.fillRect(fx - 2.4 * u, 6 * u, 4 * u, h);
    box(g, fx, 3 * u, w - fx + 6 * u, h + 6 * u, 5 * u, '#d7efe4', INK, 0.8 * u);
    g.fillStyle = INK; g.fillRect(fx, 20.5 * u, w - fx, 0.9 * u);
    box(g, fx + 1.8 * u, 11 * u, 1.6 * u, 7 * u, 0.8 * u, '#8aa79c');
    box(g, fx + 1.8 * u, 24 * u, 1.6 * u, 13 * u, 0.8 * u, '#8aa79c');
  }

  function lights(beat, party) {
    const u = h / 100, end = w * FRIDGE;
    c.strokeStyle = INK;
    c.lineWidth = 0.4 * u;
    const y = (x) => 2 * u + Math.abs(Math.sin((x / end) * Math.PI * 4)) * 4.4 * u;
    c.beginPath();
    for (let x = 0; x <= end; x += 2 * u) c.lineTo(x, y(x));
    c.stroke();
    const on = Math.floor(beat);
    for (let i = 0; i < 22; i++) {
      const x = ((i + 0.5) / 22) * end, lit = !party || (i + on) % 2 === 0;
      c.fillStyle = BULBS[i % BULBS.length];
      c.globalAlpha = lit ? 0.28 : 0;
      c.beginPath(); c.arc(x, y(x) + 1.4 * u, 2.6 * u, 0, 7); c.fill();
      c.globalAlpha = lit ? 1 : 0.55;
      c.beginPath(); c.ellipse(x, y(x) + 1.4 * u, 0.9 * u, 1.3 * u, 0, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
  }

  // ---- The dancer ----

  // Dot: red curls in a yellow kerchief, a striped sweater, a checked skirt and big rubber boots.
  function drawDot(p, x0, y0, s, beat) {
    const b = bodyOf(p), at = (q) => ({ x: x0 + q.x * s, y: y0 - (q.y - FLOOR) * s }), P = {};
    for (const k of Object.keys(b)) P[k] = at(b[k]);
    const limb = (points, thick, color) => { c.strokeStyle = color; c.lineWidth = thick * s; c.beginPath(); points.forEach((q, i) => { if (i) c.lineTo(q.x, q.y); else c.moveTo(q.x, q.y); }); c.stroke(); };
    const part = (a, q, t) => ({ x: a.x + (q.x - a.x) * t, y: a.y + (q.y - a.y) * t });
    const EDGE = 0.07;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.fillStyle = 'rgba(51,33,29,.28)';
    c.beginPath(); c.ellipse((P.ankleL.x + P.ankleR.x) / 2, y0 + 0.08 * s, 0.75 * s, 0.13 * s, 0, 0, 7); c.fill();
    // Legs: tights, then boots.
    for (const k of ['L', 'R']) {
      const out = k === 'R' ? 1 : -1, hip = P[`hip${k}`], kn = P[`knee${k}`], an = P[`ankle${k}`], top = part(kn, an, 0.32), toe = { x: an.x + out * 0.17 * s, y: an.y + 0.03 * s };
      limb([hip, kn, an], 0.24 + EDGE, INK); limb([hip, kn, an], 0.24, '#574a86');
      limb([top, an, toe], 0.33 + EDGE, INK); limb([top, an, toe], 0.33, '#ffd45c');
      limb([part(kn, an, 0.3), part(kn, an, 0.36)], 0.36, '#fff1d2');
      limb([{ x: an.x - out * 0.09 * s, y: an.y + 0.15 * s }, { x: toe.x + out * 0.05 * s, y: an.y + 0.15 * s }], 0.09, '#d94a38');
    }
    const hips = part(P.hipL, P.hipR, 0.5), chest = part(P.shoulderL, P.shoulderR, 0.5), head = P.nose;
    // Skirt, swinging behind the hips.
    const swing = Math.sin(beat * Math.PI) * 0.07 * s, hem = hips.y + 0.52 * s;
    const skirt = () => { c.beginPath(); c.moveTo(hips.x - 0.27 * s, hips.y - 0.2 * s); c.lineTo(hips.x + 0.27 * s, hips.y - 0.2 * s); c.quadraticCurveTo(hips.x + 0.36 * s, hips.y + 0.1 * s, hips.x + 0.58 * s + swing, hem - 0.03 * s); c.quadraticCurveTo(hips.x + swing, hem + 0.12 * s, hips.x - 0.58 * s + swing, hem - 0.03 * s); c.quadraticCurveTo(hips.x - 0.36 * s, hips.y + 0.1 * s, hips.x - 0.27 * s, hips.y - 0.2 * s); c.closePath(); };
    skirt(); c.strokeStyle = INK; c.lineWidth = EDGE * s; c.stroke(); c.fillStyle = '#d94a38'; c.fill();
    c.save(); skirt(); c.clip();
    c.strokeStyle = '#fff1d2'; c.lineWidth = 0.035 * s;
    for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(hips.x + i * 0.08 * s, hips.y - 0.2 * s); c.lineTo(hips.x + i * 0.19 * s + swing, hem + 0.1 * s); c.stroke(); }
    for (const y of [0.05, 0.3]) { c.beginPath(); c.moveTo(hips.x - s, hips.y + y * s); c.lineTo(hips.x + s, hips.y + y * s); c.stroke(); }
    c.restore();
    // Hair behind the head.
    const curls = (list, r) => { for (const fill of [INK, '#b8371f']) for (const [x, y] of list) { c.fillStyle = fill; c.beginPath(); c.arc(head.x + x * s + swing * 0.4, head.y + y * s, (r + (fill === INK ? EDGE / 2 : 0)) * s, 0, 7); c.fill(); } };
    curls([[-0.33, 0.02], [0.33, 0.02], [-0.36, 0.2], [0.36, 0.2], [-0.27, 0.33], [0.27, 0.33]], 0.15);
    // Sweater.
    const trunk = () => { c.beginPath(); c.moveTo(P.shoulderL.x, P.shoulderL.y); c.lineTo(P.shoulderR.x, P.shoulderR.y); c.lineTo(hips.x + 0.17 * s, hips.y - 0.18 * s); c.lineTo(hips.x - 0.17 * s, hips.y - 0.18 * s); c.closePath(); };
    trunk(); c.strokeStyle = INK; c.lineWidth = (0.24 + EDGE) * s; c.stroke(); c.strokeStyle = '#fff1d2'; c.lineWidth = 0.24 * s; c.stroke(); c.fillStyle = '#fff1d2'; c.fill();
    c.strokeStyle = '#1d5a66'; c.lineWidth = 0.085 * s; c.lineCap = 'butt';
    for (const t of [0.06, 0.28, 0.5, 0.72]) { const l = part(P.shoulderL, { x: hips.x - 0.17 * s, y: hips.y - 0.18 * s }, t), r = part(P.shoulderR, { x: hips.x + 0.17 * s, y: hips.y - 0.18 * s }, t), o = 0.115 * s; c.beginPath(); c.moveTo(l.x - o, l.y); c.lineTo(r.x + o, r.y); c.stroke(); }
    c.lineCap = 'round';
    // Neck, head, face and kerchief.
    limb([chest, head], 0.17, '#eeb08a');
    c.fillStyle = '#f7c5a0'; c.strokeStyle = INK; c.lineWidth = EDGE * 0.6 * s;
    c.beginPath(); c.ellipse(head.x, head.y, 0.29 * s, 0.32 * s, 0, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#ee8f73'; for (const o of [-1, 1]) { c.beginPath(); c.arc(head.x + o * 0.17 * s, head.y + 0.09 * s, 0.06 * s, 0, 7); c.fill(); }
    c.fillStyle = INK; const blink = beat % 12 < 0.25 ? 0.15 : 1;
    for (const o of [-1, 1]) { c.beginPath(); c.ellipse(head.x + o * 0.11 * s, head.y - 0.01 * s, 0.03 * s, 0.045 * s * blink, 0, 0, 7); c.fill(); }
    c.fillStyle = '#8c1f1a'; c.beginPath(); c.arc(head.x, head.y + 0.1 * s, 0.1 * s, 0, Math.PI); c.closePath(); c.fill();
    c.fillStyle = '#ffd45c'; c.lineWidth = EDGE * 0.7 * s;
    c.beginPath(); c.arc(head.x, head.y - 0.05 * s, 0.33 * s, Math.PI * 1.04, Math.PI * 1.96); c.quadraticCurveTo(head.x, head.y - 0.27 * s, head.x - 0.33 * s, head.y - 0.09 * s); c.closePath(); c.fill(); c.stroke();
for (const o of [-1, 1]) { c.beginPath(); c.ellipse(head.x + o * 0.12 * s, head.y - 0.41 * s, 0.13 * s, 0.065 * s, o * 0.35, 0, 7); c.fill(); c.stroke(); }
    c.fillStyle = '#d94a38'; for (const [x, y] of [[-0.17, -0.22], [0, -0.3], [0.17, -0.22]]) { c.beginPath(); c.arc(head.x + x * s, head.y + y * s, 0.028 * s, 0, 7); c.fill(); }
    // Arms last, in front of everything.
    for (const k of ['L', 'R']) {
      const sh = P[`shoulder${k}`], el = P[`elbow${k}`], wr = P[`wrist${k}`], hand = part(el, wr, 1.12), cuff = part(el, wr, 0.8);
      limb([sh, el, wr], 0.2 + EDGE, INK);
      c.fillStyle = INK; c.beginPath(); c.arc(hand.x, hand.y, 0.165 * s, 0, 7); c.fill();
      c.fillStyle = '#f7c5a0'; c.beginPath(); c.arc(hand.x, hand.y, 0.13 * s, 0, 7); c.fill();
      limb([sh, el, cuff], 0.2, '#fff1d2');
      c.lineCap = 'butt';
      for (const t of [0.35, 0.8]) limb([part(sh, el, t - 0.07), part(sh, el, t + 0.07)], 0.2, '#1d5a66');
      limb([part(el, wr, 0.32), part(el, wr, 0.46)], 0.2, '#1d5a66');
      limb([part(el, wr, 0.74), part(el, wr, 0.88)], 0.21, '#d94a38');
      c.lineCap = 'round';
    }
  }

  // A plain figure, for the cards and the players' frames.
  function figure(g, b, x0, y0, s, color, thick) {
    const at = (k) => [x0 + b[k].x * s, y0 - b[k].y * s];
    g.strokeStyle = g.fillStyle = color;
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = thick * s;
    g.beginPath();
    for (const chain of [['wristL', 'elbowL', 'shoulderL', 'shoulderR', 'elbowR', 'wristR'], ['ankleL', 'kneeL', 'hipL', 'hipR', 'kneeR', 'ankleR'], ['shoulderL', 'hipL'], ['shoulderR', 'hipR'], ['shoulderL', 'hipR'], ['shoulderR', 'hipL']]) chain.forEach((k, i) => { if (i) g.lineTo(...at(k)); else g.moveTo(...at(k)); });
    g.stroke();
    g.beginPath(); g.arc(...at('nose'), 0.27 * s, 0, 7); g.fill();
  }

  // ---- Recipe cards ----

  function cardPicture(move, cw, ch) {
    const key = `${move} ${cw} ${ch}`;
    if (small.has(key)) return small.get(key);
    const made = document.createElement('canvas'), g = made.getContext('2d'), u = ch / 20, info = MOVES[move];
    made.width = cw + 8;
    made.height = ch + 8;
    g.translate(4, 4);
    box(g, 0, 0, cw, ch, 0.8 * u, '#fffaf0', INK, 0.45 * u);
    g.strokeStyle = '#a9d3de'; g.lineWidth = 0.14 * u;
    for (let y = 8; y < 19; y += 2.6) { g.beginPath(); g.moveTo(0.6 * u, y * u); g.lineTo(cw - 0.6 * u, y * u); g.stroke(); }
    g.fillStyle = '#e8402f'; g.fillRect(0.4 * u, 5.1 * u, cw - 0.8 * u, 0.25 * u);
    const s = 4.9 * u, wide = cw * 0.24;
    info.show.forEach((i, n) => figure(g, bodyOf(poseOn(move, i)), cw * 0.5 + (n ? wide : -wide), 13.2 * u, s * 0.74, n ? '#d94a38' : '#1d5a66', 0.25));
    g.fillStyle = INK; g.beginPath(); g.moveTo(cw * 0.5 - 0.8 * u, 11.2 * u); g.lineTo(cw * 0.5 + 1 * u, 12.4 * u); g.lineTo(cw * 0.5 - 0.8 * u, 13.6 * u); g.fill();
    text(g, info.name, cw / 2, 3.9 * u, 3.5 * u, LOUD, INK, 'center', cw - 3 * u);
    small.set(key, made);
    return made;
  }

  function drawCards(routine, beat) {
    const u = h / 100, fx = w * FRIDGE, cw = Math.round(w - fx - 9 * u), ch = Math.round(23 * u), top = 25 * u, gap = 25.4 * u;
    // How far along the list we are. Cards slide up in the last beat before a change.
    let now = 0;
    routine.cards.forEach((card, i) => { if (beat >= card.beat + CARD) now = i + 1; });
    const card = routine.cards[now], left = card ? card.beat + CARD - beat : 9, slide = left < 1 ? Math.pow(1 - left, 2) : 0;
    c.save();
    c.beginPath(); c.rect(fx, 21.6 * u, w - fx, h); c.clip();
    for (let i = Math.min(routine.cards.length - 1, now + 3); i >= now; i--) {
      const y = top + (i - now - slide) * gap, on = i === now && beat >= routine.cards[i].beat, x = fx + 5.6 * u, tilt = on ? 0 : (i % 2 ? 0.012 : -0.014);
      c.save();
      c.translate(x + cw / 2, y + ch / 2);
      c.rotate(tilt);
      c.globalAlpha = i === now ? 1 : 0.92;
      if (on) box(c, -cw / 2 - 1.1 * u, -ch / 2 - 1.1 * u, cw + 2.2 * u, ch + 2.2 * u, 1.8 * u, '#ff9436');
      c.drawImage(cardPicture(routine.cards[i].move, cw, ch), -cw / 2 - 4, -ch / 2 - 4);
      if (on) { // how much of it is left
        box(c, -cw / 2, ch / 2 - 1.5 * u, cw * Math.max(0.02, 1 - left / CARD), 1.5 * u, 0, '#ff9436');
      }
      c.fillStyle = INK; c.beginPath(); c.arc(0, -ch / 2, 1.5 * u, 0, 7); c.fill();
      c.fillStyle = BULBS[i % BULBS.length]; c.beginPath(); c.arc(0, -ch / 2, 1.1 * u, 0, 7); c.fill();
      c.restore();
    }
    c.restore();
  }

  // ---- Players ----

  function drawPlayer(p, n) {
    const u = h / 100, x = 2.4 * u, y = (n ? 54 : 10) * u, fw = 32 * u, fh = 41 * u, inner = 25 * u;
    box(c, x, y, fw, fh, 2 * u, p.look.color, INK, 0.8 * u);
    box(c, x + 1.6 * u, y + 1.6 * u, fw - 3.2 * u, inner, 1 * u, p.body ? '#fff1d2' : '#cdbb9c');
    c.save();
    c.beginPath(); c.rect(x + 1.6 * u, y + 1.6 * u, fw - 3.2 * u, inner); c.clip();
    if (p.body) {
      const centered = {}, mid = (p.body.hipL.x + p.body.hipR.x) / 2, sway = Math.max(-0.6, Math.min(0.6, mid - p.home));
      for (const k of Object.keys(p.body)) centered[k] = { x: p.body[k].x - mid + sway, y: p.body[k].y };
      figure(c, centered, x + fw / 2, y + 16.2 * u, 6 * u, INK, 0.36);
      figure(c, centered, x + fw / 2, y + 16.2 * u, 6 * u, p.look.color, 0.24);
    } else text(c, 'Can’t see you', x + fw / 2, y + 15 * u, 3.6 * u, PLAIN, INK, 'center');
    c.restore();
    text(c, p.look.name, x + 2 * u, y + 31 * u, 4 * u, LOUD, p.look.ink, 'left', 14 * u);
    text(c, p.total.toLocaleString('en'), x + fw - 2 * u, y + 31.2 * u, 5 * u, LOUD, p.look.ink, 'right');
    // Stars fill along the way.
    for (let i = 0; i < 5; i++) star(c, x + (4.6 + i * 5.7) * u, y + 36.4 * u, 2.3 * u, i < p.stars ? '#ffd45c' : 'rgba(255,241,210,.45)', INK);
    if (p.rating && p.since < 1.5) {
      const pop = Math.min(1, p.since / 0.12), size = (1.25 - 0.25 * pop) * (p.rating.key === 'sizzling' ? 7.4 : 6.4) * u, fade = Math.min(1, (1.5 - p.since) / 0.3);
      c.save();
      c.globalAlpha = fade;
      c.translate(x + fw / 2, y + inner - 1 * u);
      c.rotate(-0.06);
      c.font = `400 ${size}px ${LOUD}`;
      const wide = c.measureText(p.rating.name).width + 4 * u;
      box(c, -wide / 2, -size * 0.8, wide, size * 1.16, 1.4 * u, RATING_COLORS[p.rating.key], INK, 0.7 * u);
      text(c, p.rating.name, 0, size * 0.08, size, LOUD, p.rating.key === 'sizzling' ? '#fff1d2' : INK, 'center');
      c.restore();
    }
  }

  // Steam off the rug when somebody's cooking.
  function steam(heat) {
    if (heat <= 0) return;
    const u = h / 100;
    for (let i = 0; i < 14; i++) {
      const t = (clock * 0.55 + i * 0.37) % 1, x = w * 0.46 + (((i * 0.618) % 1) - 0.5) * 80 * u + Math.sin(clock * 2 + i) * 2 * u;
      c.globalAlpha = heat * 0.22 * Math.sin(t * Math.PI);
      c.fillStyle = '#fff8e8';
      c.beginPath(); c.arc(x, h * 0.88 - t * 46 * u, (2 + t * 4.4) * u, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
  }

  // view: { pose, beat, routine, players, song, progress (0 to 1), beside, up }
  return {
    draw(view, dt) {
      clock += dt;
      size();
      if (!room) drawRoom();
      const u = h / 100;
      c.drawImage(room, 0, 0);
      lights(view.beat, !!view.routine);
      const bounce = Math.pow(1 - (((view.beat % 1) + 1) % 1), 2) * 0.05, pose = Object.assign({}, view.pose, { dip: view.pose.dip + bounce });
      steam(view.heat || 0);
      drawDot(pose, w * (view.beside ? 0.6 : 0.46), h * 0.875, h * 0.225, view.beat);
      if (view.routine) {
        const fx = w * FRIDGE;
        text(c, view.song, fx + 5.6 * u, 12.4 * u, 4.6 * u, LOUD, INK, 'left', w - fx - 9 * u);
        box(c, fx + 5.6 * u, 15 * u, w - fx - 9 * u, 1.6 * u, 0.8 * u, '#b3d3c5');
        box(c, fx + 5.6 * u, 15 * u, Math.max(1.6 * u, (w - fx - 9 * u) * Math.min(1, view.progress)), 1.6 * u, 0.8 * u, '#d94a38');
        drawCards(view.routine, view.beat);
        view.players.forEach(drawPlayer);
      } else {
        // Between dances the fridge has the name of the game and a few moves to look at.
        const fx = w * FRIDGE;
        text(c, 'Kitchen Party', fx + 5.6 * u, 15 * u, 7 * u, LOUD, '#d94a38', 'left', w - fx - 9 * u);
        drawCards(SAMPLE, 0);
      }
    },
  };
}
