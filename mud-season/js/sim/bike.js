// One bike: throttle, heat, wheelies, jumps, landings and crashes. No display code.
//
// `angle` is nose-up in radians. On the ground it's the slope plus `lift`, the wheelie.
// Leaning back raises the front wheel; past the balance point it keeps going over by itself.
import { LANES } from './track.js?v=1';

export const TUNING = {
  gravity: 17,
  gasSpeed: 22, turboSpeed: 29, kickSpeed: 28, // m/s
  pull: 0.8,           // how quickly it reaches those
  mudSpeed: 9,
  coast: 0.35,
  liftRate: 1.6,       // wheelie, radians a second at full lean
  liftFall: 0.8,       // the front wheel's own weight
  balance: 0.9,        // radians: past this it falls backwards
  loopOut: 1.35,       // radians: over you go
  spin: 5.4,           // radians a second in the air at full lean
  tuck: 1.4,           // extra right at full lean, which is what makes a flip possible
  noseDrop: 0.6,       // and what the nose does by itself
  clean: 0.24,         // radians out that still counts as a clean landing
  noseHigh: 1.0, noseLow: 0.72, // further out than this is a crash
  heatUp: 0.21, heatDown: 0.06, heatCoast: 0.2, heatMelt: 1.6, // per second; 1 is too hot
  stall: 2.8,          // seconds with no engine
  crash: 2.8,          // seconds on the ground
  tap: 0.17,           // seconds each tap of the gas takes off that
  laneRate: 5, laneRateAir: 2.2, // lanes a second
};
export const WHEELBASE = 1.8;
const HALF = WHEELBASE / 2, TURN = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrap = (a) => a - TURN * Math.round(a / TURN);

export function createBike(slot, z, track) {
  return {
    slot, x: -3, y: track.height(-3), v: 0, vy: 0, z, lane: Math.round(z), started: false,
    angle: 0, lift: 0, spin: 0, turned: 0, lean: 0, air: false, airTime: 0,
    gas: false, turbo: false, heat: 0, stalled: 0, kick: 0, down: 0, downFor: 0, safe: 0,
    ground: null, wheel: 0, finishTime: null, topAir: 0, crashes: 0, flips: 0, events: [],
  };
}

export const slopeAt = (track, x) => Math.atan2(track.height(x + HALF) - track.height(x - HALF), WHEELBASE);

export function steer(b, move) {
  if (!move || b.down > 0) return;
  b.lane = clamp(b.lane + clamp(move, -LANES, LANES), 0, LANES - 1);
  b.started = true;
}

export function crash(b, why) {
  if (b.down > 0) return;
  Object.assign(b, { down: TUNING.crash, downFor: 0, lift: 0, spin: 0, kick: 0, air: false, why });
  b.crashes++;
  b.events.push({ type: 'crash', why });
}

// `power` lets computer riders be a little slower. Input: { lean, gas, turbo, taps }.
export function stepBike(b, track, input, dt, power = 1) {
  const T = TUNING;
  b.safe = Math.max(0, b.safe - dt);
  b.kick = Math.max(0, b.kick - dt);

  if (b.down > 0) {
    b.v *= Math.exp(-2.6 * dt);
    b.down -= dt;
    b.downFor += dt;
    b.x = Math.min(b.x + b.v * dt, track.end - 5);
    b.y = track.height(b.x);
    b.angle = slopeAt(track, b.x);
    b.gas = b.turbo = false;
    b.heat = Math.max(0, b.heat - T.heatCoast * dt);
    if (b.down <= 0) {
      Object.assign(b, { down: 0, v: 5, safe: 2, lift: 0, vy: 0, stalled: 0, ground: null });
      b.events.push({ type: 'up' });
    }
    return;
  }

  b.lean += (clamp(input.lean || 0, -1, 1) - b.lean) * Math.min(1, dt * 18);
  b.stalled = Math.max(0, b.stalled - dt);
  b.turbo = !!input.turbo && !b.stalled;
  b.gas = (!!input.gas || b.turbo) && !b.stalled;

  // Until someone picks a lane, they keep the line they started on; soon after, everyone settles into one.
  const zTo = b.started || b.x > 30 ? b.lane : b.z;
  const zStep = (b.air ? T.laneRateAir : T.laneRate) * dt;
  b.z += clamp(zTo - b.z, -zStep, zStep);

  const on = b.air ? null : track.hazards.find((h) => Math.abs(h.lane - b.z) < 0.5 && b.x > h.x && b.x < h.x + h.length);
  if (on !== b.on) {
    if (on && on.kind === 'log') {
      if (b.lift < 0.14 && b.v > 5 && !b.safe) { b.v *= 0.35; b.kick = 0; b.events.push({ type: 'log' }); } else b.events.push({ type: 'over' });
    } else if (on) b.events.push({ type: on.kind });
    b.on = on;
  }

  // Heat
  let heat = b.turbo ? T.heatUp : b.gas ? -T.heatDown : -T.heatCoast;
  if (on && on.kind === 'melt') heat = -T.heatMelt;
  b.heat = Math.max(0, b.heat + heat * dt);
  if (b.heat >= 1) {
    b.heat = 0.99;
    b.stalled = T.stall;
    b.turbo = b.gas = false;
    b.events.push({ type: 'hot' });
  }
  if (b.stalled) b.heat = Math.max(0.25, b.heat - 0.26 * dt);

  if (b.air) fly(b, track, dt); else roll(b, track, on, dt, power);
  b.wheel += (b.v * dt) / 0.42;
}

function roll(b, track, on, dt, power) {
  const T = TUNING, slope = slopeAt(track, b.x);
  let top = b.gas ? (b.turbo ? T.turboSpeed : T.gasSpeed) * power : 0;
  if (b.kick && b.gas) top = Math.max(top + 1.5, T.kickSpeed);
  if (on && on.kind === 'mud') b.v += (Math.min(top, T.mudSpeed) - b.v) * 2.6 * dt;
  else if (top) b.v += (top - b.v) * T.pull * (b.kick ? 2 : 1) * dt;
  else b.v -= b.v * T.coast * dt;
  b.v = Math.max(0, b.v - T.gravity * Math.sin(slope) * 0.3 * dt * (b.v > 1 ? 1 : 0));
  if (!top && b.v < 0.4) b.v = 0;

  // The wheelie
  const push = b.lean > 0 ? b.lean * (b.turbo ? 1.15 : b.gas ? 1 : 0.6) : b.lean * 1.3;
  b.lift = Math.max(0, b.lift + (T.liftRate * push - T.liftFall * (1 - b.lift / T.balance)) * dt);
  if (b.lift > T.loopOut && !b.safe) { crash(b, 'loop'); return; }
  b.lift = Math.min(b.lift, T.loopOut);

  // Follow the ground, unless it falls away faster than the bike does.
  const under = () => (track.height(b.x + HALF) + track.height(b.x - HALF)) / 2;
  const before = b.ground === null ? under() : b.ground;
  b.x = Math.min(b.x + b.v * dt, track.end - 5);
  const ground = under();
  const free = before + b.vy * dt - (T.gravity * dt * dt) / 2;
  if (free > ground + 0.004 && b.v > 4) {
    Object.assign(b, { air: true, airTime: 0, spin: 0, turned: 0, topAir: 0 });
    b.y += b.vy * dt;
    return;
  }
  b.vy = (ground - before) / dt;
  b.ground = ground;
  b.angle = slopeAt(track, b.x) + b.lift;
  b.y = track.height(b.x - HALF) + Math.sin(b.angle) * HALF;
}

function fly(b, track, dt) {
  const T = TUNING;
  b.airTime += dt;
  b.x = Math.min(b.x + b.v * dt, track.end - 5);
  b.vy -= T.gravity * dt;
  b.y += b.vy * dt;
  b.spin += (b.lean * (T.spin + T.tuck * b.lean ** 6) - T.noseDrop - b.spin) * Math.min(1, dt * 9);
  b.angle += b.spin * dt;
  b.turned += b.spin * dt;
  b.topAir = Math.max(b.topAir, b.y - track.height(b.x));

  const dy = Math.sin(b.angle) * HALF, dx = Math.cos(b.angle) * HALF;
  const rear = b.y - dy - track.height(b.x - dx), front = b.y + dy - track.height(b.x + dx);
  const head = Math.cos(b.angle) < 0 ? b.y + Math.cos(b.angle) * 1.7 - track.height(b.x) : 1;
  if (rear > 0 && front > 0 && head > 0) return;

  const slope = slopeAt(track, b.x), off = wrap(b.angle - slope);
  const impact = Math.max(0, b.v * Math.tan(slope) - b.vy), hop = b.airTime < 0.22;
  Object.assign(b, { air: false, ground: null, vy: b.v * Math.tan(slope), spin: 0 });
  const flips = Math.floor((Math.abs(b.turned) + 0.9) / TURN);
  if (!hop && !b.safe && (off > T.noseHigh || off < -T.noseLow || head <= 0)) { crash(b, off > 0 ? 'high' : 'low'); return; }
  b.lift = clamp(off, 0, T.balance * 0.9);
  b.angle = slope + b.lift;
  b.y = track.height(b.x - HALF) + Math.sin(b.angle) * HALF;
  if (hop) return;
  const clean = Math.abs(off) < T.clean;
  if (flips) { b.flips += flips; b.kick = 2.2; b.heat = Math.max(0, b.heat - 0.4); } else if (clean && b.airTime > 0.45) b.kick = 0.9;
  if (!clean) b.v *= 1 - clamp((Math.abs(off) - T.clean) * 0.5 + impact * 0.004, 0, 0.45);
  b.events.push({ type: 'land', clean: clean && b.airTime > 0.45, impact, flips, back: b.turned > 0 });
}
