// Where the player is standing, where shots go, and what counts as a save.
// No display or network code. Distances are in meters on the goal line: x is 0 in the middle, y is 0 on the road.
import { middle } from './body.js?v=2';

export const GOAL = { half: 1.3, height: 1.95 };
export const LEVELS = [
  { name: 'Slow', flight: 2.3 }, { name: 'Medium', flight: 1.5 }, { name: 'Fast', flight: 1 }, { name: 'Slap shots', flight: 0.65 },
];
export const SHOTS = 5; // at each speed
export const BALL = 0.11;
export const TUNING = {
  torso: 0.5,        // everyone is scaled to this from shoulders to hips, so kids fill as much of the net
  windup: 0.7, between: 1.1, carTime: 3.2, countdown: 3,
  spare: 0.05,       // how near a miss still counts
  early: 90, late: 90, // ms either side of the ball arriving in which being there counts
  patience: 400,     // ms to wait for the phone to say where you were
  handsUp: 0.7,      // seconds to hold both hands up to start
};

// ---- From the phone's picture to the goal line ----

export const torsoOf = (b) => { const s = middle(b.shoulderL, b.shoulderR), h = middle(b.hipL, b.hipR); return Math.hypot(h.x - s.x, h.y - s.y); };

export function floorOf(b) {
  const ankles = [b.ankleL, b.ankleR].filter((p) => p.v > 0.5 && p.y < 1.02);
  const perM = torsoOf(b) / TUNING.torso;
  // Feet out of the picture? Work down from the hips.
  return ankles.length ? Math.max(...ankles.map((p) => p.y)) + 0.09 * perM : middle(b.hipL, b.hipR).y + 0.95 * perM;
}

// `fit` is how big the player is in the picture and where the floor is. It follows them slowly
// while they get into place, and is left alone during the game.
export function follow(fit, body, amount) {
  const torso = torsoOf(body), floor = floorOf(body);
  if (!fit) return { torso, floor };
  return { torso: fit.torso + (torso - fit.torso) * amount, floor: fit.floor + (floor - fit.floor) * amount };
}

export function toGoal(body, aspect, fit) {
  const m = TUNING.torso / fit.torso, out = {};
  for (const name of Object.keys(body)) out[name] = { x: (body[name].x - aspect / 2) * m, y: (fit.floor - body[name].y) * m, v: body[name].v };
  // Points out of the picture are guesses. Hang the shins straight down instead.
  for (const s of ['L', 'R']) if (out[`ankle${s}`].v < 0.3) out[`ankle${s}`] = { x: out[`knee${s}`].x, y: Math.max(0.09, out[`knee${s}`].y - 0.42), v: 1 };
  return out;
}

// How far either side of the middle the camera can see, in meters.
export const roomOf = (aspect, fit) => (aspect / 2) * (TUNING.torso / fit.torso);

// Is the player somewhere they can play from? Returns 'ok' or what they should do.
export function placeOf(body, aspect, fit) {
  if (!body) return 'none';
  const x = (middle(body.hipL, body.hipR).x - aspect / 2) * (TUNING.torso / fit.torso);
  if (body.nose.y < 0.03 || torsoOf(body) > 0.36 || Math.min(body.kneeL.v, body.kneeR.v) < 0.4 || Math.max(body.kneeL.y, body.kneeR.y) > 0.98) return 'back';
  if (torsoOf(body) < 0.1) return 'closer';
  if (roomOf(aspect, fit) < 0.84) return 'narrow';
  if (x > 0.45) return 'left';
  if (x < -0.45) return 'right';
  return 'ok';
}
export const handsUp = (body) => !!body && Math.max(body.wristL.y, body.wristR.y) < body.nose.y && Math.min(body.wristL.v, body.wristR.v) > 0.3;

// ---- Saves ----

const LIMBS = [ // from, to, how thick
  ['shoulderL', 'elbowL', 0.09], ['shoulderR', 'elbowR', 0.09], ['elbowL', 'wristL', 0.09], ['elbowR', 'wristR', 0.09],
  ['shoulderL', 'hipR', 0.15], ['shoulderR', 'hipL', 0.15], ['shoulderL', 'hipL', 0.12], ['shoulderR', 'hipR', 0.12],
  ['hipL', 'kneeL', 0.12], ['hipR', 'kneeR', 0.12], ['kneeL', 'ankleL', 0.14], ['kneeR', 'ankleR', 0.14],
];
export const GLOVE = 0.17, HEAD = 0.15;
// The wrist is tracked, but the hand reaches past it.
export function handOf(body, side) {
  const e = body[`elbow${side}`], w = body[`wrist${side}`], long = Math.hypot(w.x - e.x, w.y - e.y) || 1;
  return { x: w.x + ((w.x - e.x) / long) * 0.1, y: w.y + ((w.y - e.y) / long) * 0.1 };
}
function toLimb(p, a, b) {
  const x = b.x - a.x, y = b.y - a.y, along = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1)));
  return Math.hypot(p.x - a.x - x * along, p.y - a.y - y * along);
}
export function touches(body, ball) {
  const near = BALL + TUNING.spare;
  if (Math.hypot(ball.x - body.nose.x, ball.y - body.nose.y) < HEAD + near) return true;
  for (const s of ['L', 'R']) { const h = handOf(body, s); if (Math.hypot(ball.x - h.x, ball.y - h.y) < GLOVE + near) return true; }
  return LIMBS.some(([a, b, thick]) => toLimb(ball, body[a], body[b]) < thick + near);
}

// ---- Shots ----

const between = (random, a, b) => a + (b - a) * random();
// Five of the six corners and sides, in any order. `room` is how far to each side the camera sees.
export function planShots(room, random) {
  const far = Math.max(0.72, Math.min(1.08, room - 0.12)), spots = [];
  for (const side of [-1, 1]) {
    spots.push({ x: side * between(random, 0.62, 0.9) * far, y: between(random, 1.5, 1.7) });
    spots.push({ x: side * between(random, 0.9, 1) * far, y: between(random, 0.9, 1.2) });
    spots.push({ x: side * between(random, 0.62, 0.85) * far, y: between(random, 0.15, 0.4) });
  }
  for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
  return spots.slice(0, SHOTS);
}

// ---- The game ----

// phase: countdown -> (car ->) windup -> flight -> judge -> after -> windup ... -> done
export function createGame(room, random) {
  return { room, random, phase: 'countdown', t: 0, level: 0, shot: 0, spots: planShots(room, random), ball: null, last: null, results: LEVELS.map(() => []), events: [] };
}
const go = (game, phase) => { game.phase = phase; game.t = 0; };
const say = (game, type, more) => game.events.push(Object.assign({ type }, more));

// `now` is the TV's clock in ms. `past` is the recent bodies on the goal line, oldest first, each { at, body }
// with `at` the moment the camera saw it. So a save goes by where you were when the ball got there,
// not by where the TV had got round to drawing you.
export function advance(game, dt, now, past) {
  game.events = [];
  game.t += dt;
  const level = LEVELS[game.level];
  if (game.phase === 'countdown' && game.t >= TUNING.countdown) go(game, 'windup');
  else if (game.phase === 'car' && game.t >= TUNING.carTime) go(game, 'windup');
  else if (game.phase === 'windup' && game.t >= TUNING.windup) {
    game.ball = game.spots[game.shot];
    say(game, 'shot', { level: game.level });
    go(game, 'flight');
  } else if (game.phase === 'flight' && game.t >= level.flight) {
    game.t = 0;
    game.arrived = now;
    game.phase = 'judge';
  }
  if (game.phase === 'judge') {
    const near = past.filter((p) => p.at >= game.arrived - TUNING.early && p.at <= game.arrived + TUNING.late);
    const newest = past.length ? past[past.length - 1].at : -Infinity;
    if (near.some((p) => touches(p.body, game.ball))) finish(game, true);
    else if (newest > game.arrived + TUNING.late || now > game.arrived + TUNING.patience) {
      // The phone lost sight of them, so take the shot again instead of calling it a goal.
      if (near.length) finish(game, false); else retake(game);
    }
  }
  if (game.phase === 'after' && game.t >= TUNING.between) next(game);
  return game;
}
function finish(game, saved) {
  game.results[game.level].push(saved);
  game.last = { saved, ball: game.ball };
  say(game, saved ? 'save' : 'goal');
  go(game, 'after');
}
export function retake(game) {
  if (!['windup', 'flight', 'judge'].includes(game.phase)) return;
  game.ball = null;
  go(game, 'windup');
}
function next(game) {
  game.ball = null;
  game.shot++;
  if (game.shot < SHOTS) { go(game, 'windup'); return; }
  game.shot = 0;
  if (game.level === LEVELS.length - 1) { say(game, 'done'); go(game, 'done'); return; }
  game.level++;
  game.spots = planShots(game.room, game.random);
  say(game, 'car');
  go(game, 'car');
}
export const savesIn = (list) => list.filter(Boolean).length;

// ---- Lag ----

// How old a body is when its message arrives: `age` is the phone's own work since the camera
// saw it. For the trip, the phone echoes the TV's clock, and half the quickest recent round trip is it.
export function createTiming() {
  let trips = [], arrivals = [], lags = [];
  return {
    arrive(now, msg) {
      if (Number.isFinite(msg.e) && Number.isFinite(msg.h)) trips.push({ now, trip: Math.max(0, now - msg.e - msg.h) });
      trips = trips.filter((t) => now - t.now < 2000);
      arrivals = arrivals.filter((t) => now - t < 1000);
      arrivals.push(now);
      const quickest = trips.length ? Math.min(...trips.map((t) => t.trip)) : 0;
      return now - quickest / 2 - Math.max(0, Math.min(1000, Number(msg.a) || 0));
    },
    drawn(now, at) { lags = lags.filter((l) => now - l.now < 1500); lags.push({ now, lag: now - at }); },
    rate(now) { return arrivals.filter((t) => now - t < 1000).length; },
    lag() { return lags.length ? lags.reduce((sum, l) => sum + l.lag, 0) / lags.length : null; },
  };
}
