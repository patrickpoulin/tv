// Draws the street, the net and the goalie, seen from above and behind the net.
// Reads the game and never changes it.
import { GLOVE, HEAD, handOf, LEVELS, TUNING, BALL, GOAL } from './rules.js?v=2';

const NET = 3, SHOOTER = 10.5; // meters from the eye to the goal line, and to the shooter
const EYE = 2.25; // high enough to see the shooter over the goalie's head
const mix = (a, b, t) => a + (b - a) * t;

export function createRenderer(canvas) {
  const c = canvas.getContext('2d');
  let w = 0, h = 0, street = null, clock = 0, middleX = 0;

  function size() {
    // 1080 lines at most: older TVs can't fill more in time.
    const scale = Math.min(window.devicePixelRatio || 1, 1080 / Math.max(1, canvas.clientHeight));
    const nw = Math.max(1, Math.round(canvas.clientWidth * scale)), nh = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (nw === w && nh === h) return;
    w = canvas.width = nw;
    h = canvas.height = nh;
    street = null;
  }
  const horizon = () => h * 0.12;
  const per = (depth) => (h * 1.08) / depth; // pixels to a meter at this depth
  const at = (x, y, depth) => ({ x: middleX + x * per(depth), y: horizon() + (EYE - y) * per(depth) });

  // ---- The street, drawn once ----

  function drawStreet(beside) {
    street = document.createElement('canvas');
    street.width = w;
    street.height = h;
    street.beside = beside;
    const g = street.getContext('2d'), poly = (color, points) => {
      g.fillStyle = color;
      g.beginPath();
      points.forEach(([x, y, d], i) => { const p = at(x, y, d); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); });
      g.fill();
    };
    const sky = g.createLinearGradient(0, 0, 0, horizon());
    sky.addColorStop(0, '#18224f'); sky.addColorStop(0.7, '#5061b5'); sky.addColorStop(1, '#f0a58f');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#dbe5ff';
    g.fillRect(0, horizon(), w, h);
    // Hills of snow, then the road, worn down to the asphalt.
    g.fillStyle = '#8fa3e0';
    g.beginPath(); g.moveTo(0, horizon());
    for (let i = 0; i <= 24; i++) g.lineTo((w * i) / 24, horizon() - h * (0.02 + 0.018 * Math.sin(i * 1.7) + 0.012 * Math.sin(i * 0.6)));
    g.lineTo(w, horizon()); g.fill();
    poly('#59659c', [[-3.6, 0, 70], [3.6, 0, 70], [3.6, 0, 1.6], [-3.6, 0, 1.6]]);
    poly('#4b568c', [[-2.1, 0, 70], [-1, 0, 70], [-1, 0, 1.6], [-2.1, 0, 1.6]]);
    poly('#4b568c', [[2.1, 0, 70], [1, 0, 70], [1, 0, 1.6], [2.1, 0, 1.6]]);
    // Houses, far ones first.
    const walls = ['#7c4a5c', '#3f5f8f', '#8a6a4a', '#4f7a78', '#6a4f8c'];
    for (let i = 6; i >= 0; i--) for (const side of [-1, 1]) {
      const d = 9 + i * 6.5, x = side * 9.6, wide = 2.7, tall = i % 2 ? 3 : 3.6, color = walls[(i * 2 + (side + 1) / 2) % walls.length];
      const box = (a, b, y0, y1, fill) => poly(fill, [[x + a, y0, d], [x + b, y0, d], [x + b, y1, d], [x + a, y1, d]]);
      box(-wide, wide, 0, tall, color);
      poly('#eef3ff', [[x - wide - 0.4, tall, d], [x, tall + 2, d], [x + wide + 0.4, tall, d], [x + wide + 0.4, tall - 0.25, d], [x, tall + 1.6, d], [x - wide - 0.4, tall - 0.25, d]]);
      poly(color, [[x - wide, tall - 0.2, d], [x, tall + 1.62, d], [x + wide, tall - 0.2, d]]);
      for (const [a, y] of [[-1.9, 1], [0.7, 1]]) {
        box(a, a + 1.3, y, y + 1.2, (i + side + (a > 0 ? 1 : 0)) % 3 ? '#ffd166' : '#2a3569');
        box(a + 0.6, a + 0.7, y, y + 1.2, color);
      }
      box(-0.35, 0.35, 0, 1.75, '#2a3569');
    }
    // Snowbanks along both curbs.
    for (const side of [-1, 1]) {
      poly('#eef3ff', [[side * 3.5, 0, 70], [side * 4.1, 0.55, 70], [side * 5.4, 0.3, 70], [side * 5.4, 0.3, 1.6], [side * 4.1, 0.55, 1.6], [side * 3.5, 0, 1.6]]);
      poly('#b9c8f5', [[side * 3.5, 0, 70], [side * 4.1, 0.55, 70], [side * 4.1, 0.55, 1.6], [side * 3.5, 0, 1.6]]);
    }
  }

  // ---- People ----

  function line(points, depth, thick, color, off) {
    c.strokeStyle = color;
    c.lineWidth = thick * per(depth);
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    points.forEach((q, i) => { const p = at(q.x + (off || 0), q.y, depth); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); });
    c.stroke();
  }
  function dot(q, depth, r, color) {
    const p = at(q.x, q.y, depth);
    c.fillStyle = color;
    c.beginPath(); c.arc(p.x, p.y, r * per(depth), 0, 7); c.fill();
  }
  const shadow = (x, wide, depth) => { const p = at(x, 0.01, depth); c.fillStyle = 'rgba(13,20,51,.35)'; c.beginPath(); c.ellipse(p.x, p.y, wide * per(depth), wide * 0.2 * per(depth), 0, 0, 7); c.fill(); };

  // The player, from behind: a stick figure in goalie gear.
  function drawGoalie(b, look) {
    const mid = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
    const neck = mid(b.shoulderL, b.shoulderR), seat = mid(b.hipL, b.hipR), color = look.color, ink = '#0d1433';
    shadow((b.ankleL.x + b.ankleR.x) / 2, 0.55, NET);
    const parts = [
      [[seat, b.kneeL, b.ankleL], 0.1, ink], [[seat, b.kneeR, b.ankleR], 0.1, ink],
      [[b.kneeL, b.ankleL], 0.25, '#ffffff'], [[b.kneeR, b.ankleR], 0.25, '#ffffff'],
      [[neck, seat], 0.13, color], [[b.shoulderL, b.shoulderR], 0.13, color], [[b.hipL, b.hipR], 0.13, color],
      [[b.shoulderL, b.elbowL, b.wristL], 0.12, color], [[b.shoulderR, b.elbowR, b.wristR], 0.12, color],
    ];
    // A dark edge first, so it stands out from the street whatever color it is.
    for (const [points, thick] of parts) line(points, NET, thick + 0.05, ink);
    for (const [points, thick, fill] of parts) line(points, NET, thick, fill);
    for (const s of ['L', 'R']) {
      const p = b[`knee${s}`], q = b[`ankle${s}`];
      for (const t of [0.25, 0.75]) dot({ x: mix(p.x, q.x, t), y: mix(p.y, q.y, t) }, NET, 0.05, color);
      const hand = handOf(b, s);
      dot(hand, NET, GLOVE, ink);
      dot(hand, NET, GLOVE - 0.03, s === 'L' ? '#ffd166' : '#ffffff');
    }
    line([neck, b.nose], NET, 0.12, ink);
    dot(b.nose, NET, HEAD, ink);
    dot(b.nose, NET, HEAD - 0.025, color);
    line([{ x: b.nose.x - 0.1, y: b.nose.y }, { x: b.nose.x + 0.1, y: b.nose.y }], NET, 0.03, ink);
  }

  // `swing` runs from -1 (stick back) to 1 (followed through).
  function drawShooter(swing) {
    const d = SHOOTER, coat = '#ffd166', ink = '#0d1433';
    shadow(0.45, 0.6, d);
    const hip = { x: 0.5, y: 0.75 }, neck = { x: 0.46 + swing * -0.08, y: 1.32 }, hands = { x: 0.2 + swing * -0.15, y: 0.85 + Math.abs(swing) * 0.1 };
    const blade = { x: hands.x - 0.3 - swing * 0.75, y: Math.max(0.05, Math.abs(swing) > 0.3 ? Math.abs(swing) * 0.9 : 0.05) };
    line([{ x: 0.25, y: 0.05 }, hip, { x: 0.8, y: 0.05 }], d, 0.16, ink);
    line([hip, neck], d, 0.36, coat);
    line([neck, hands], d, 0.14, coat);
    line([hands, blade], d, 0.06, '#e6b980');
    line([blade, { x: blade.x - 0.18, y: blade.y }], d, 0.09, ink);
    dot({ x: neck.x, y: 1.56 }, d, 0.17, '#f2c9a8');
    line([{ x: neck.x - 0.15, y: 1.64 }, { x: neck.x + 0.15, y: 1.64 }], d, 0.13, '#e8323c');
    dot({ x: neck.x, y: 1.82 }, d, 0.07, '#ffffff');
  }

  function drawCar(t) {
    const d = 6.6, x = mix(-9, 9, t), body = '#45b58a';
    shadow(x, 2.1, d);
    line([{ x: x - 1.6, y: 0.62 }, { x: x + 1.6, y: 0.62 }], d, 0.62, body);
    line([{ x: x - 0.9, y: 0.95 }, { x: x - 0.55, y: 1.3 }, { x: x + 0.45, y: 1.3 }, { x: x + 0.85, y: 0.95 }], d, 0.22, body);
    line([{ x: x - 0.45, y: 1.12 }, { x: x + 0.4, y: 1.12 }], d, 0.24, '#ffd166');
    line([{ x: x - 0.5, y: 1.46 }, { x: x + 0.4, y: 1.46 }], d, 0.12, '#eef3ff');
    for (const wheel of [-1.05, 1.05]) { dot({ x: x + wheel, y: 0.33 }, d, 0.34, '#0d1433'); dot({ x: x + wheel, y: 0.33 }, d, 0.14, '#a9c0ff'); }
    const lamp = at(x + 1.85, 0.68, d), far = at(x + 6, 0.2, d), beam = c.createLinearGradient(lamp.x, 0, far.x, 0);
    beam.addColorStop(0, 'rgba(255,235,170,.6)'); beam.addColorStop(1, 'rgba(255,235,170,0)');
    c.fillStyle = beam;
    c.beginPath(); c.moveTo(lamp.x, lamp.y - h * 0.01); c.lineTo(far.x, far.y - h * 0.12); c.lineTo(far.x, far.y + h * 0.04); c.lineTo(lamp.x, lamp.y + h * 0.01); c.fill();
  }

  function drawNet() {
    const x = GOAL.half + 0.06, y = GOAL.height + 0.06;
    line([{ x: -x, y: 0 }, { x: -x, y }, { x, y }, { x, y: 0 }], NET, 0.15, '#0d1433');
    line([{ x: -x, y: 0 }, { x: -x, y }, { x, y }, { x, y: 0 }], NET, 0.1, '#e8323c');
  }
  // The mesh hangs between the eye and the goalie, so keep it faint. `push` is where a goal bulges it.
  function drawMesh(push) {
    const x = GOAL.half, y = GOAL.height, give = (px, py) => {
      const bulge = push ? push.much * Math.exp(-((px - push.x) ** 2 + (py - push.y) ** 2) * 9) : 0;
      return at(px, py - bulge * 0.12, NET - bulge * 0.5);
    };
    c.strokeStyle = 'rgba(238,243,255,.2)';
    c.lineWidth = h * 0.0018;
    c.beginPath();
    for (let i = 0; i <= 14; i++) for (let j = 0; j <= 11; j++) {
      const px = mix(-x, x, i / 14), py = mix(0, y, j / 11), p = give(px, py);
      if (i < 14) { const q = give(mix(-x, x, (i + 1) / 14), py); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); }
      if (j < 11) { const q = give(px, mix(0, y, (j + 1) / 11)); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); }
    }
    c.stroke();
  }

  // ---- The ball ----

  function drawBall(q, depth) {
    if (depth < 1) return;
    shadow(q.x, BALL, depth);
    dot(q, depth, BALL, '#0d1433');
    dot(q, depth, BALL * 0.86, '#ff7a1a');
    dot({ x: q.x - BALL * 0.3, y: q.y + BALL * 0.3 }, depth, BALL * 0.26, '#ffd9b8');
  }
  function drawRing(q, t) {
    const p = at(q.x, q.y, NET), r = mix(0.42, BALL + 0.05, t) * per(NET);
    c.lineWidth = h * 0.011;
    c.strokeStyle = '#0d1433';
    c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.stroke();
    c.lineWidth = h * 0.006;
    c.strokeStyle = '#ffb27a';
    c.stroke();
    c.fillStyle = 'rgba(255,122,26,.28)';
    c.fill();
  }
  function flying(game) {
    const t = Math.min(1, game.t / LEVELS[game.level].flight), end = game.ball;
    return { t, ball: { x: mix(0.05, end.x, t), y: mix(0.1, end.y, t) + 0.5 * Math.sin(Math.PI * t) * (1 - t * 0.5) }, depth: mix(SHOOTER - 0.3, NET, t) };
  }

  function draw({ body, look, game, beside, up }, dt) {
    clock += dt;
    size();
    middleX = beside ? w * 0.695 : w / 2;
    if (!street || street.beside !== beside) drawStreet(beside);
    c.drawImage(street, 0, 0);

    const phase = game ? game.phase : '';
    if (phase === 'car') drawCar(game.t / TUNING.carTime);
    else drawShooter(phase === 'windup' ? -Math.min(1, game.t / (TUNING.windup * 0.8)) : phase === 'flight' && game.t < 0.35 ? 1 - game.t / 0.7 : 0);

    drawNet();
    let push = null;
    const front = []; // things nearer than the goalie
    if (phase === 'flight') { const f = flying(game); drawRing(game.ball, f.t); drawBall(f.ball, f.depth); }
    else if (phase === 'judge') front.push(() => drawBall(game.ball, NET));
    else if (phase === 'after') {
      const { saved, ball } = game.last, t = game.t;
      if (saved) {
        // Off the goalie and back up the road, bouncing.
        const q = { x: ball.x * (1 + t * 1.6), y: Math.max(BALL, Math.abs(ball.y + 1.2 * t - 5 * t * t)) };
        (t < 0.05 ? front : { push: (fn) => fn() }).push(() => drawBall(q, NET + t * 5));
      } else {
        push = { x: ball.x, y: ball.y, much: Math.min(1, t * 9) * Math.exp(-t * 1.5) };
        front.push(() => drawBall({ x: ball.x, y: Math.max(BALL, ball.y - 4 * Math.max(0, t - 0.12) ** 2) }, NET - 0.35 * Math.min(1, t * 9)));
      }
    }
    if (body && look) {
      drawGoalie(body, look);
      if (up > 0) { // how long both hands have been up
        const p = at(body.nose.x, body.nose.y + 0.5, NET);
        c.lineWidth = h * 0.018;
        c.strokeStyle = '#ff7a1a';
        c.beginPath(); c.arc(p.x, p.y, h * 0.04, -Math.PI / 2, -Math.PI / 2 + Math.min(1, up) * Math.PI * 2); c.stroke();
      }
    }
    front.forEach((fn) => fn());
    drawMesh(push);
  }

  return { draw };
}
