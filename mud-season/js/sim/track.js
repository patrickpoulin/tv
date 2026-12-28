// The tracks. Each is a list of parts laid end to end, and the whole list is ridden twice; heights and lengths are in metres.
//
//   ['flat', length, ...hazards]   level ground, the only place hazards go
//   ['kicker', height]             a ramp with nothing behind it
//   ['table', height, top]         a ramp, a level top, and a slope down
//   ['double', height, gap]        two mounds: clear the gap or meet the second one
//   ['whoops', count, height, length]   a row of bumps, `length` metres each
//   ['hill', length, height]       up and over, smoothly
//   ['up', height] / ['down', height]   onto higher ground, or off it
//
// A hazard is 'kind at length lane': metres into the flat, how long, and lane 0 (nearest),
// 1, 2 or * for the whole width. Mud slows you, melt (meltwater) cools the engine, and a log
// has to be crossed with the front wheel up.

export const LANES = 3;
export const LAPS = 2;
const APRON = 80;   // ground behind the start line
const RUNOFF = 220; // ground after the finish

export const TRACKS = [
  {
    name: 'Sugar Shack', hint: 'Easy hills',
    parts: [
      ['flat', 45], ['hill', 26, 1.6], ['flat', 34, 'mud 8 9 0', 'melt 20 8 2'], ['kicker', 1.6], ['flat', 44, 'mud 32 8 1'],
      ['table', 2, 12], ['flat', 40, 'melt 14 8 0', 'mud 24 10 2'], ['whoops', 4, 0.8, 9], ['flat', 46, 'log 26 1 *'],
      ['up', 2], ['flat', 30, 'mud 14 9 1', 'melt 14 9 2'], ['hill', 24, 1.5], ['down', 3], ['flat', 44, 'mud 24 10 0', 'mud 24 10 1'],
      ['table', 2.4, 16], ['flat', 38, 'melt 16 9 1'], ['kicker', 1.8], ['flat', 50, 'mud 34 8 2'], ['whoops', 3, 1.1, 12],
      ['flat', 44, 'log 24 1 0', 'log 24 1 1', 'melt 34 8 0'], ['hill', 40, 3], ['flat', 24], ['double', 2, 12], ['flat', 42, 'melt 18 9 2', 'mud 22 9 0'],
      ['table', 2.6, 18], ['flat', 46, 'mud 26 10 1'], ['kicker', 2], ['flat', 60],
    ],
  },
  {
    name: 'Frost Heaves', hint: 'Bumps and logs',
    parts: [
      ['flat', 50, 'mud 34 8 1'], ['whoops', 5, 0.9, 9], ['flat', 36, 'log 20 1 *'], ['kicker', 1.6], ['flat', 46, 'melt 30 9 0', 'mud 30 9 2'],
      ['whoops', 3, 1.4, 14], ['flat', 44, 'log 16 1 0', 'log 16 1 2', 'mud 26 10 1'], ['up', 1.6], ['flat', 14], ['up', 1.6], ['flat', 32, 'melt 14 9 1'],
      ['down', 3.4], ['flat', 38, 'log 24 1 *'], ['whoops', 7, 0.7, 7], ['flat', 40, 'mud 14 10 0', 'melt 14 10 2'], ['table', 2.2, 9],
      ['flat', 48, 'log 22 1 *', 'log 36 1 1'], ['hill', 22, 1.8], ['whoops', 4, 1.2, 11], ['flat', 44, 'mud 18 12 1', 'mud 18 12 2', 'melt 34 8 0'],
      ['double', 1.8, 9], ['flat', 38, 'log 22 1 0', 'log 22 1 1'], ['kicker', 2], ['flat', 44, 'melt 28 9 1'], ['whoops', 6, 1, 9],
      ['flat', 46, 'log 18 1 *', 'log 34 1 *'], ['table', 2.6, 14], ['flat', 60],
    ],
  },
  {
    name: 'Ice Out', hint: 'Huge air',
    parts: [
      ['flat', 46, 'melt 32 8 1'], ['table', 2.4, 14], ['flat', 36, 'mud 14 9 0', 'mud 14 9 1'], ['double', 2.2, 14], ['flat', 44, 'melt 20 10 0'],
      ['kicker', 2.6], ['flat', 56, 'mud 40 9 1', 'melt 40 9 2'], ['up', 2.4], ['flat', 26, 'log 14 1 1'], ['double', 2, 12], ['flat', 30, 'melt 14 8 1'], ['down', 5],
      ['flat', 44, 'mud 20 10 2', 'mud 28 8 0'], ['whoops', 3, 1.6, 15], ['flat', 38, 'melt 16 9 2'], ['table', 3.2, 22], ['flat', 44, 'log 26 1 *'],
      ['double', 2.4, 16], ['flat', 50, 'melt 24 10 0', 'mud 24 10 1'], ['hill', 44, 3.4], ['flat', 26], ['kicker', 2.8], ['flat', 58, 'mud 42 9 0', 'melt 42 9 1'],
      ['double', 2.6, 18], ['flat', 44, 'melt 20 9 1'], ['table', 3.4, 24], ['flat', 64],
    ],
  },
];

const SHAPES = {
  line: (t) => t,
  ease: (t) => (1 - Math.cos(Math.PI * t)) / 2,
  lip: (t) => t * t,                // steeper all the way to a sharp edge
  run: (t) => 1 - (1 - t) ** 1.5,   // steep, then levelling out
};

export function createTrack(index) {
  const spec = TRACKS[index] || TRACKS[0];
  const points = [{ x: -APRON, y: 0 }], hazards = [], ramps = [];
  let x = 0, y = 0;
  points.push({ x, y });

  function rise(length, height, shape) {
    const from = x, base = y, steps = shape === 'line' ? 1 : Math.max(4, Math.ceil(length / 0.8));
    for (let i = 1; i <= steps; i++) points.push({ x: from + (length * i) / steps, y: base + height * SHAPES[shape](i / steps) });
    x = from + length;
    y = base + height;
  }
  const lip = (h) => { ramps.push(x); rise(h * 3.5, h, 'lip'); };
  const build = {
    flat(length, ...list) {
      for (const text of list) {
        const [kind, at, long, lane] = text.split(' ');
        for (let l = 0; l < LANES; l++) if (lane === '*' || Number(lane) === l) hazards.push({ kind, x: x + Number(at), length: Number(long), lane: l });
      }
      rise(length, 0, 'line');
    },
    kicker(h) { lip(h); rise(0.7, -h, 'line'); },
    table(h, top) { lip(h); rise(top, 0, 'line'); rise(h * 4.5, -h, 'run'); },
    double(h, gap) { lip(h); rise(0.7, -h, 'line'); rise(gap, 0, 'line'); rise(h * 2.4, h, 'ease'); rise(h * 4.5, -h, 'run'); },
    whoops(count, h, length) { for (let i = 0; i < count; i++) { rise(length / 2, h, 'ease'); rise(length / 2, -h, 'ease'); } },
    hill(length, h) { rise(length / 2, h, 'ease'); rise(length / 2, -h, 'ease'); },
    up(h) { lip(h); },
    down(h) { rise(h * 4.5, -h, 'run'); },
  };
  const laps = [];
  for (let lap = 0; lap < LAPS; lap++) {
    laps.push(x);
    for (const [name, ...args] of spec.parts) build[name](...args);
    if (y) rise(20, -y, 'ease'); // back to the height we started at
  }
  const length = x;
  rise(RUNOFF, 0, 'line');

  // Which segment each metre starts in, so lookups are quick.
  const start = -APRON, index1 = [];
  for (let m = 0, i = 0; m <= length + RUNOFF + APRON; m++) {
    while (i < points.length - 2 && points[i + 1].x <= start + m) i++;
    index1.push(i);
  }
  function segment(at) {
    let i = index1[Math.max(0, Math.min(index1.length - 1, Math.floor(at - start)))];
    while (i < points.length - 2 && points[i + 1].x <= at) i++;
    return i;
  }
  function height(at) {
    const i = segment(at), a = points[i], b = points[i + 1];
    return a.y + ((b.y - a.y) * (at - a.x)) / (b.x - a.x);
  }
  return { index: spec === TRACKS[index] ? index : 0, name: spec.name, points, hazards, ramps, laps, length, end: length + RUNOFF, start, segment, height };
}
