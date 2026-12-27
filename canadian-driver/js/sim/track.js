// The track is a closed centreline sampled at even spacing. Everything here is
// plain maths with no display code, so the race can be drawn anywhere.

const SPACING = 1.5;

// Hand-placed corners, joined by a smooth curve. Units are metres-ish.
const CORNERS = [
  [-60, -92], [0, -94], [62, -92], [112, -76], [128, -36], [102, -4],
  [58, 2], [36, 26], [52, 54], [98, 58], [122, 88], [96, 118],
  [42, 116], [-8, 92], [-22, 50], [-32, 8], [-64, -10], [-92, 14],
  [-90, 58], [-118, 86], [-152, 62], [-154, 8], [-146, -48], [-112, -84],
];

// Jumps. Water crosses the whole track; a ramp covers one half of the road.
// `at` is metres past the start line, `side` is -1 for the left half, 1 for the right.
const JUMPS = [{ at: 72, side: 1 }, { at: 936, side: -1 }];
export const RAMP = { length: 9, height: 2.1, gap: 12 };

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
}

export function createTrack({ corners = CORNERS, jumps = corners === CORNERS ? JUMPS : [], roadHalf = 8, verge = 5 } = {}) {
  const n = corners.length;
  const at = (i) => corners[((i % n) + n) % n];

  let dense = [];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 60; k++) {
      const t = k / 60;
      dense.push([0, 1].map((a) => catmullRom(at(i - 1)[a], at(i)[a], at(i + 1)[a], at(i + 2)[a], t)));
    }
  }

  // Round off the tightest corners by averaging each point with its neighbours.
  for (let pass = 0; pass < 2; pass++) {
    dense = dense.map((_, i) => {
      const sum = [0, 0];
      for (let k = -18; k <= 18; k++) {
        const q = dense[(i + k + dense.length) % dense.length];
        sum[0] += q[0]; sum[1] += q[1];
      }
      return [sum[0] / 37, sum[1] / 37];
    });
  }

  // Re-sample so that every point is the same distance from the next.
  const cum = [0];
  for (let i = 0; i < dense.length; i++) {
    const a = dense[i], b = dense[(i + 1) % dense.length];
    cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[dense.length];
  const count = Math.round(length / SPACING);
  const step = length / count;
  const points = [];
  for (let i = 0, j = 0; i < count; i++) {
    const d = i * step;
    while (cum[j + 1] < d) j++;
    const t = (d - cum[j]) / (cum[j + 1] - cum[j]);
    const a = dense[j], b = dense[(j + 1) % dense.length];
    points.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t });
  }
  for (let i = 0; i < count; i++) {
    const a = points[(i - 1 + count) % count], b = points[(i + 1) % count];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    points[i].tx = (b.x - a.x) / l;
    points[i].tz = (b.z - a.z) / l;
  }

  const wrap = (i) => ((i % count) + count) % count;

  // Where is (x, z) relative to the track? `hint` is the last known index: we
  // only look near it, so a kart can never be matched to a different stretch.
  function locate(x, z, hint = null) {
    const from = hint === null ? 0 : hint - 12;
    const to = hint === null ? count - 1 : hint + 12;
    let best = 0, bestD = Infinity;
    for (let i = from; i <= to; i++) {
      const p = points[wrap(i)];
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bestD) { bestD = d; best = wrap(i); }
    }
    const p = points[best];
    const dx = x - p.x, dz = z - p.z;
    return {
      index: best,
      along: best * step + dx * p.tx + dz * p.tz,
      side: dz * p.tx - dx * p.tz, // positive is to the driver's right
      tx: p.tx,
      tz: p.tz,
    };
  }

  // A spot on the track: `along` metres past the line, `side` metres right of centre.
  // Normally it snaps to the nearest sample; `exact` slides to the precise distance.
  function place(along, side = 0, exact = false) {
    const nearest = Math.round(along / step), p = points[wrap(nearest)];
    if (exact) {
      const rest = along - nearest * step;
      return { x: p.x + p.tx * rest - p.tz * side, z: p.z + p.tz * rest + p.tx * side };
    }
    return { x: p.x - p.tz * side, z: p.z + p.tx * side, yaw: Math.atan2(p.tx, p.tz), index: points.indexOf(p) };
  }

  const mod = (d) => ((d % length) + length) % length;

  // What is under a spot: { height, water, jump }. Height is above the road.
  function ground(along, side) {
    for (const jump of jumps) {
      const d = mod(along - jump.at);
      if (d < RAMP.length) {
        const onRamp = side * jump.side >= 0 && Math.abs(side) <= roadHalf;
        return { height: onRamp ? (d / RAMP.length) * RAMP.height : 0, water: false, jump: onRamp ? jump : null };
      }
      if (d < RAMP.length + RAMP.gap) return { height: 0, water: true, jump };
    }
    return { height: 0, water: false, jump: null };
  }

  // The next jump within `reach` metres, if any.
  const jumpAhead = (along, reach) => jumps.find((j) => mod(j.at + RAMP.length - along) < reach) || null;

  return { jumps, ground, jumpAhead, points, count, step, length, roadHalf, verge, wallHalf: roadHalf + verge, locate, place, wrap };
}
