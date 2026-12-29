// The moves, how they're put together into a routine, and how well somebody danced one.
// No display, sound or network code. Runs on the TV, so no ?. or ??.
//
// The dancer is a mirror: R is the side on the right of the screen, which is also the player's own right.
// Distances are in torsos (shoulders to hips), x to the right and y up, from the middle of the hips at rest.

export const CARD = 8; // beats to a card
const SIZE = { shoulder: 0.37, hip: 0.2, upper: 0.56, fore: 0.54, head: 0.5, thigh: 0.86, shin: 0.86 };
export const FLOOR = -1.66;
const turn = (deg) => (deg * Math.PI) / 180;

// A pose. Arms are [upper arm, forearm] in degrees: 0 hangs down, 90 points out to that side, 180 is
// straight up, and below 0 crosses the body. Feet are [out from under the hip, off the floor].
const REST = { x: 0, lean: 0, dip: 0.06, R: [16, 6], L: [16, 6], footR: [0.08, 0], footL: [0.08, 0] };
const pose = (more) => Object.assign({}, REST, more);
export const mirrorPose = (p) => Object.assign({}, p, { x: -p.x, lean: -p.lean, R: p.L, L: p.R, footR: p.footL, footL: p.footR });

const UP = [176, 178], HIP = [48, -46], IN = [8, -128]; // arm shapes used a lot: straight up, hand on hip, hand at chest
// Each move is one bar: where to be on each of four beats. `flip` does the second bar the other way round.
// `show` picks the two poses drawn on its card. `big` moves are kept for the loud parts.
export const MOVES = {
  shelf: { name: 'Top Shelf', show: [0, 2], poses: [
    { x: 0.16, lean: 5, R: UP, L: HIP }, { dip: 0.16, R: [70, 150], L: HIP }, { x: -0.16, lean: -5, R: HIP, L: UP }, { dip: 0.16, R: HIP, L: [70, 150] }] },
  dishes: { name: 'Dry the Dishes', show: [0, 2], poses: [
    { x: 0.2, lean: 6, R: [78, 84], L: [-20, -82] }, { dip: 0.14, R: [30, -40], L: [30, -40] }, { x: -0.2, lean: -6, R: [-20, -82], L: [78, 84] }, { dip: 0.14, R: [30, -40], L: [30, -40] }] },
  door: { name: 'Side Door', flip: true, show: [1, 2], poses: [
    { x: 0.3, footR: [0.5, 0], R: [90, 92], L: [90, 92] }, { x: 0.5, footL: [-0.12, 0], dip: 0.12, R: IN, L: IN }, { x: 0.3, footL: [0.5, 0], R: [90, 92], L: [90, 92] }, { dip: 0.12, R: IN, L: IN }] },
  tablecloth: { name: 'Shake the Tablecloth', show: [0, 1], poses: [
    { R: [138, 150], L: [138, 150], dip: 0 }, { R: [34, 20], L: [34, 20], dip: 0.26 }, { R: [138, 150], L: [138, 150], dip: 0 }, { R: [34, 20], L: [34, 20], dip: 0.26 }] },
  fly: { name: 'Swat the Fly', flip: true, show: [0, 1], poses: [
    { x: -0.12, lean: -6, R: [-28, -100], L: HIP }, { x: 0.16, lean: 6, R: [112, 128], L: HIP }, { x: -0.12, lean: -6, R: [-28, -100], L: HIP }, { x: 0.16, lean: 6, R: [60, 48], L: HIP }] },
  cupboards: { name: 'Open the Cupboards', show: [0, 1], poses: [
    { R: [10, -150], L: [10, -150], dip: 0.18 }, { R: [98, 170], L: [98, 170], dip: 0.02 }, { R: [10, -150], L: [10, -150], dip: 0.18 }, { R: [92, 94], L: [92, 94], dip: 0.02 }] },
  boat: { name: 'Wave the Boat In', big: true, show: [0, 2], poses: [
    { x: 0.2, lean: 9, R: [140, 134], L: [196, 214] }, { R: [172, 176], L: [172, 176], dip: 0.12 }, { x: -0.2, lean: -9, R: [196, 214], L: [140, 134] }, { R: [172, 176], L: [172, 176], dip: 0.12 }] },
  boots: { name: 'Rubber Boots', big: true, show: [0, 2], poses: [
    { footR: [0.18, 0.62], R: [30, 0], L: [120, 160], lean: -3 }, { dip: 0.14, R: [50, 40], L: [50, 40] }, { footL: [0.18, 0.62], R: [120, 160], L: [30, 0], lean: 3 }, { dip: 0.14, R: [50, 40], L: [50, 40] }] },
  rope: { name: 'Haul the Rope', big: true, flip: true, show: [0, 1], poses: [
    { x: 0.24, lean: 8, footR: [0.4, 0], R: [140, 142], L: [-60, -128] }, { x: -0.16, lean: -8, footR: [0.4, 0], dip: 0.24, R: [20, -60], L: [44, 20] }, { x: 0.24, lean: 8, footR: [0.4, 0], R: [140, 142], L: [-60, -128] }, { x: -0.16, lean: -8, footR: [0.4, 0], dip: 0.24, R: [20, -60], L: [44, 20] }] },
  lamp: { name: 'Swing the Lantern', big: true, flip: true, show: [0, 2], poses: [
    { x: -0.16, R: [40, 34], L: HIP }, { R: [92, 92], L: HIP, dip: 0.12 }, { x: 0.18, lean: -4, R: [168, 172], L: HIP }, { R: [92, 92], L: HIP, dip: 0.12 }] },
  elbows: { name: 'Mind Your Elbows', big: true, show: [0, 1], poses: [
    { x: 0.1, R: [90, 176], L: [90, 4] }, { x: -0.1, R: [90, 4], L: [90, 176] }, { x: 0.1, R: [90, 176], L: [90, 4] }, { x: -0.1, R: [90, 4], L: [90, 176] }] },
  dory: { name: 'Row the Dory', big: true, show: [0, 2], poses: [
    { x: 0.26, lean: 10, footR: [0.36, 0], footL: [0.36, 0], R: [64, 40], L: [-44, -70] }, { dip: 0.2, footR: [0.36, 0], footL: [0.36, 0], R: [40, -96], L: [40, -96] }, { x: -0.26, lean: -10, footR: [0.36, 0], footL: [0.36, 0], R: [-44, -70], L: [64, 40] }, { dip: 0.2, footR: [0.36, 0], footL: [0.36, 0], R: [40, -96], L: [40, -96] }] },
  ready: { name: 'Warm Up', extra: true, show: [0, 1], poses: [
    { x: 0.1, R: [30, -70], L: [30, -70] }, { dip: 0.18, R: [30, -50], L: [30, -50] }, { x: -0.1, R: [30, -70], L: [30, -70] }, { dip: 0.18, R: [30, -50], L: [30, -50] }] },
  bow: { name: 'Big Finish', extra: true, show: [1, 3], poses: [
    { R: [10, -150], L: [10, -150], dip: 0.24 }, { R: [142, 146], L: [142, 146], dip: 0 }, { R: [10, -150], L: [10, -150], dip: 0.24 }, { R: [142, 146], L: [142, 146], dip: 0 }] },
};
for (const key of Object.keys(MOVES)) MOVES[key].poses = MOVES[key].poses.map(pose);

export function poseOn(move, beat) { // whole beats
  const at = ((beat % CARD) + CARD) % CARD, p = MOVES[move].poses[at % 4];
  return MOVES[move].flip && at >= 4 ? mirrorPose(p) : p;
}
const mix = (a, b, t) => a + (b - a) * t;
export function mixPose(a, b, t) {
  const two = (k) => [mix(a[k][0], b[k][0], t), mix(a[k][1], b[k][1], t)];
  return { x: mix(a.x, b.x, t), lean: mix(a.lean, b.lean, t), dip: mix(a.dip, b.dip, t), R: two('R'), L: two('L'), footR: two('footR'), footL: two('footL') };
}

// ---- The routine ----

// `song` is what findBeat gives: beats in seconds, and phrases of 16 beats that sound alike or don't.
// Parts that sound alike get the same moves, so a chorus is easier the second time.
// `limit` ends it at the end of a phrase after that many seconds.
export function makeRoutine(song, limit) {
  const { beats } = song, cards = [], decks = new Map(), used = { true: 0, false: 0 };
  const phrases = song.phrases.filter((p) => !limit || beats[p.beat] < limit - 4);
  const calm = phrases.map((p) => p.energy).sort((a, b) => a - b)[Math.floor(phrases.length * 0.4)] || 0;
  const pools = { true: Object.keys(MOVES).filter((k) => MOVES[k].big), false: Object.keys(MOVES).filter((k) => !MOVES[k].big && !MOVES[k].extra) };
  const deal = (big) => pools[big][used[big]++ % pools[big].length];
  let run = 0;
  phrases.forEach((p, i) => {
    run = i && phrases[i - 1].kind === p.kind ? run + 1 : 0;
    if (!decks.has(p.kind)) decks.set(p.kind, []);
    const deck = decks.get(p.kind), from = (run % 2) * 2, big = p.energy > calm;
    while (deck.length < from + 2) deck.push(deal(deck.length % 4 === 1 ? false : big)); // something easy among the big ones
    for (let n = 0; n < 2; n++) cards.push({ move: deck[from + n], beat: p.beat + n * CARD, scored: true });
  });
  // Nobody can start on the very first beat.
  for (const card of cards) if (beats[card.beat] < 5) Object.assign(card, { move: 'ready', scored: false });
  if (cards.length > 2) cards[cards.length - 1].move = 'bow';
  const last = cards[cards.length - 1], endBeat = last ? last.beat + CARD : 0;
  return { beats, cards, end: Math.min(song.length, endBeat < beats.length ? beats[endBeat] : song.length) };
}

// Which beat a moment falls on, with the fraction. Before the first and after the last, keep the same time.
export function beatAt(beats, time) {
  const n = beats.length;
  if (time < beats[0]) return (time - beats[0]) / (beats[1] - beats[0]);
  if (time >= beats[n - 1]) return n - 1 + (time - beats[n - 1]) / (beats[n - 1] - beats[n - 2]);
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (beats[mid] <= time) lo = mid; else hi = mid; }
  return lo + (time - beats[lo]) / (beats[hi] - beats[lo]);
}

export function cardAt(routine, beat) {
  let found = -1;
  routine.cards.forEach((c, i) => { if (beat >= c.beat) found = i; });
  return found >= 0 && beat < routine.cards[found].beat + CARD ? found : -1;
}
const poseAtBeat = (routine, whole) => {
  const i = cardAt(routine, whole);
  return i < 0 ? poseOn('ready', whole) : poseOn(routine.cards[i].move, whole - routine.cards[i].beat);
};
// Where the dancer is at a moment: each pose is reached on its beat and held for a moment.
export function dancerAt(routine, beat) {
  const whole = Math.floor(beat), t = Math.max(0, Math.min(1, (beat - whole - 0.18) / 0.82));
  return mixPose(poseAtBeat(routine, whole), poseAtBeat(routine, whole + 1), t * t * (3 - 2 * t));
}

// ---- A pose as points ----

function knee(hip, ankle, out) { // two-bone reach, bending outwards
  const dx = ankle.x - hip.x, dy = ankle.y - hip.y, far = Math.hypot(dx, dy) || 0.001, d = Math.min(far, SIZE.thigh + SIZE.shin - 0.001);
  const along = d / 2, side = Math.sqrt(Math.max(0, SIZE.thigh * SIZE.thigh - along * along));
  // Mostly the knee bends towards the viewer, so only some of it shows.
  return { x: hip.x + (dx / far) * along + out * side * 0.45, y: hip.y + (dy / far) * along + side * 0.12 };
}
export function bodyOf(p) {
  const hips = { x: p.x, y: -p.dip }, a = turn(p.lean), body = {};
  const chest = { x: hips.x + Math.sin(a), y: hips.y + Math.cos(a) };
  body.nose = { x: chest.x + Math.sin(a) * SIZE.head, y: chest.y + Math.cos(a) * SIZE.head };
  for (const [s, out] of [['R', 1], ['L', -1]]) {
    const sh = { x: chest.x + out * SIZE.shoulder * Math.cos(a), y: chest.y - out * SIZE.shoulder * Math.sin(a) };
    const el = { x: sh.x + out * Math.sin(turn(p[s][0])) * SIZE.upper, y: sh.y - Math.cos(turn(p[s][0])) * SIZE.upper };
    const foot = p[`foot${s}`], hip = { x: hips.x + out * SIZE.hip, y: hips.y };
    // Feet stay where they were put while the hips sway over them, unless the step is a big one.
    const ankle = { x: (Math.abs(p.x) > 0.28 ? p.x : 0) + out * (SIZE.hip + foot[0]), y: FLOOR + foot[1] };
    body[`shoulder${s}`] = sh;
    body[`elbow${s}`] = el;
    body[`wrist${s}`] = { x: el.x + out * Math.sin(turn(p[s][1])) * SIZE.fore, y: el.y - Math.cos(turn(p[s][1])) * SIZE.fore };
    body[`hip${s}`] = hip;
    body[`knee${s}`] = foot[1] ? { x: hip.x + out * 0.3, y: hip.y - 0.3 } : knee(hip, ankle, out);
    body[`ankle${s}`] = ankle;
  }
  return body;
}

// ---- Scoring ----

export const RATINGS = [
  { key: 'cold', name: 'Cold', from: -Infinity, points: 0 },
  { key: 'warm', name: 'Warm', from: 0.22, points: 40 },
  { key: 'hot', name: 'Hot', from: 0.4, points: 75 },
  { key: 'sizzling', name: 'Sizzling', from: 0.6, points: 100 },
];
export const TOP = 10000;
const STARS = [0.15, 0.32, 0.5, 0.66, 0.82]; // share of the top score for each star
const EARLY = -0.12, LATE = 0.56; // seconds a player may run ahead of the dancer, or behind: people follow, and TVs lag

// What counts, and how much. Hands say most.
const WEIGHTS = { wristR: 1, wristL: 1, elbowR: 0.5, elbowL: 0.5, kneeR: 0.35, kneeL: 0.35, nose: 0.4, hips: 0.4 };
const SLACK = 0.06;
const PARTS = Object.keys(WEIGHTS), CAP = 1.1;
const midHips = (b) => ({ x: (b.hipL.x + b.hipR.x) / 2, y: (b.hipL.y + b.hipR.y) / 2 });
// The points that count, measured from the hips; the hips themselves by where they are on the floor.
export function shapeOf(body) {
  const mid = midHips(body), out = { hips: { x: mid.x, y: 0 } };
  for (const part of PARTS) if (part !== 'hips') out[part] = { x: body[part].x - mid.x, y: body[part].y - mid.y };
  return out;
}
function apart(a, b) {
  let sum = 0;
  for (const part of PARTS) sum += WEIGHTS[part] * Math.min(CAP, Math.pow(a[part].x - b[part].x, 2) + Math.pow(a[part].y - b[part].y, 2));
  return sum;
}
const meanShape = (shapes) => {
  const out = {};
  for (const part of PARTS) out[part] = { x: shapes.reduce((s, q) => s + q[part].x, 0) / shapes.length, y: shapes.reduce((s, q) => s + q[part].y, 0) / shapes.length };
  return out;
};
const STILL = shapeOf(bodyOf(REST));

// How well somebody danced a card: 1 is the dancer exactly, and 0 is no better than standing still.
// `past` is [{ time, body }], with `time` the moment in the song the camera saw them and `body` in torsos.
// Tries each delay in turn and keeps the kindest, so neither lag nor following along costs anything.
// Returns null if the camera didn't see enough of it.
export function judge(routine, card, past) {
  const { beats } = routine, at = (b) => (b < beats.length ? beats[b] : beats[beats.length - 1]), from = at(card.beat), to = at(card.beat + CARD);
  const seen = past.filter((p) => p.time >= from + EARLY && p.time <= to + LATE);
  if (seen.length < 8 || seen[seen.length - 1].time - seen[0].time < (to - from) * 0.55) return null;
  const shapes = seen.map((p) => ({ time: p.time, shape: shapeOf(p.body) })), middle = meanShape(shapes.map((s) => s.shape)).hips.x;
  for (const s of shapes) s.shape.hips.x -= middle; // it doesn't matter where in the room they are
  let best = -1;
  for (let late = EARLY; late <= LATE; late += 0.04) {
    const pairs = shapes.filter((s) => s.time - late >= from && s.time - late < to)
      .map((s) => ({ mine: s.shape, theirs: shapeOf(bodyOf(dancerAt(routine, beatAt(beats, s.time - late)))) }));
    if (pairs.length < 6) continue;
    const mean = meanShape(pairs.map((p) => p.theirs));
    const mine = meanShape(pairs.map((p) => p.mine));
    let off = 0, still = 0, frozen = 0, moved = 0;
    for (const p of pairs) {
      const theirs = Object.assign({}, p.theirs, { hips: { x: p.theirs.hips.x - mean.hips.x, y: 0 } });
      off += apart(p.mine, theirs); still += apart(STILL, theirs); frozen += apart(Object.assign({}, mean, { hips: { x: 0, y: 0 } }), theirs); moved += apart(p.mine, mine);
    }
    if (moved < frozen * 0.12) { best = Math.max(best, 0); continue; } // holding a pose isn't dancing
    // Allow for shaky tracking.
    const spare = SLACK * pairs.length;
    best = Math.max(best, 1 - Math.max(0, off - spare) / Math.max(0.001, Math.min(still, frozen * 1.3 + spare)));
  }
  return best;
}
export const ratingOf = (score) => RATINGS.reduce((found, r) => (score !== null && score >= r.from ? r : found), RATINGS[0]);
export function totalOf(ratings, routine) {
  const all = routine.cards.filter((c) => c.scored).length || 1;
  return Math.round((ratings.reduce((sum, r) => sum + r.points, 0) / (100 * all)) * TOP);
}
export const starsOf = (total) => STARS.filter((s) => total / TOP >= s).length;
