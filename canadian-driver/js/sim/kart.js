// One kart: gas, brake, steering and drift. No display code in here.
//
// Yaw 0 faces +z and x = sin(yaw), z = cos(yaw). With x to the right on a map
// and z down it, turning right makes yaw smaller, hence the minus signs below.

import { RAMP } from './track.js?v=2';

export const TUNING = {
  topSpeed: 32,
  reverseSpeed: 9,
  accel: 22,
  brake: 48,
  coast: 7,
  grassTopSpeed: 15,
  grassDrag: 30,
  turnRate: 1.25,       // radians per second at full lock
  driftMinSpeed: 14,
  driftMinSteer: 0.18,
  driftTurnBase: 0.9,   // turn rate mid-drift with the wheel straight
  driftTurnSteer: 0.62, // how much steering tightens or widens a drift
  driftSlip: 0.5,       // how far the kart visibly swings out
  driftSpeed: 0.95,
  chargeTimes: [0.9, 2.0],
  boostTimes: [0.6, 1.3],
  boostSpeed: 1.28,
  radius: 1.5,
  gravity: 22,
  airSteer: 0.35,       // how much steering still works in the air
  splashTime: 2.2,      // seconds in the water
  runUp: 34,            // metres before the ramp to restart from
  ghostTime: 2,         // seconds after a restart when nobody can hit you
};

export const NO_INPUT = Object.freeze({ steer: 0, gas: false, brake: false, drift: false });

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createKart(slot, spot) {
  return {
    slot,
    x: spot.x,
    z: spot.z,
    yaw: spot.yaw,    // direction of travel
    slip: 0,          // extra rotation of the body while drifting
    speed: 0,
    steer: 0,
    index: spot.index,
    distance: 0,      // metres raced; negative until the start line
    lap: 0,
    y: 0,             // height above the road
    vy: 0,
    airborne: false,
    landed: 0,        // speed of the last touchdown this step
    sunk: 0,          // seconds left in the water
    ghost: 0,         // seconds left of not being hit
    restarts: 0,      // how many times it has been fished out
    driftDir: 0,      // -1 left, 1 right, 0 not drifting
    driftCharge: 0,
    driftLevel: 0,
    boost: 0,         // seconds of boost left
    offRoad: false,
    wrongWay: 0,      // seconds spent going backwards
    bump: 0,          // strength of the last hit this step
    hit: 0,           // strongest hit since the display last looked
    touchdown: 0,     // hardest landing since the display last looked
    finishTime: null,
  };
}

export function stepKart(kart, input, track, dt, tuning = TUNING) {
  const T = tuning;
  const target = clamp(input.steer, -1, 1);
  kart.steer += (target - kart.steer) * Math.min(1, dt * 14);
  kart.bump = 0;
  kart.landed = 0;
  kart.ghost = Math.max(0, kart.ghost - dt);

  if (kart.sunk > 0) {
    kart.sunk -= dt;
    kart.y = Math.max(-1.9, kart.y - 3 * dt);
    if (kart.sunk <= 0) restart(kart, track, T);
    return;
  }

  if (!kart.airborne) updateDrift(kart, input, dt, T);

  // Speed
  const boosting = kart.boost > 0;
  kart.boost = Math.max(0, kart.boost - dt);
  let top = T.topSpeed;
  if (kart.driftDir) top *= T.driftSpeed;
  if (kart.offRoad) top = T.grassTopSpeed;
  if (boosting) top = T.topSpeed * T.boostSpeed; // a boost carries you over grass

  if (kart.airborne) {
    // Nothing to push against.
  } else if (input.brake) {
    if (kart.speed > 0) kart.speed = Math.max(0, kart.speed - T.brake * dt);
    else kart.speed = Math.max(-T.reverseSpeed, kart.speed - T.accel * 0.5 * dt);
  } else if (boosting) {
    kart.speed = Math.min(top, kart.speed + T.accel * 2.2 * dt);
  } else if (input.gas && kart.speed < top) {
    // Pull fades with speed, but never so much that top speed is out of reach.
    const pull = kart.speed < 0 ? 2 : Math.max(0.12, 1 - kart.speed / T.topSpeed);
    kart.speed = Math.min(top, kart.speed + T.accel * pull * dt);
  } else if (!input.gas) {
    const slow = T.coast * dt;
    kart.speed = Math.abs(kart.speed) <= slow ? 0 : kart.speed - Math.sign(kart.speed) * slow;
  }
  if (kart.speed > top && !kart.airborne) {
    kart.speed = Math.max(top, kart.speed - (kart.offRoad ? T.grassDrag : T.accel) * dt);
  }

  // Turning
  let rate;
  if (kart.driftDir) {
    rate = kart.driftDir * T.driftTurnBase + kart.steer * T.driftTurnSteer;
  } else {
    const grip = clamp(kart.speed / 9, -1, 1); // no turning on the spot, reversed in reverse
    rate = kart.steer * T.turnRate * grip;
  }
  if (kart.airborne) rate *= T.airSteer;
  kart.yaw -= rate * dt;
  const slipTarget = -kart.driftDir * T.driftSlip * (0.75 + 0.25 * kart.steer * kart.driftDir);
  kart.slip += (slipTarget - kart.slip) * Math.min(1, dt * 7);

  kart.x += Math.sin(kart.yaw) * kart.speed * dt;
  kart.z += Math.cos(kart.yaw) * kart.speed * dt;

  followTrack(kart, track, dt, T);
}

function updateDrift(kart, input, dt, T) {
  if (kart.driftDir) {
    if (!input.drift || kart.speed < T.driftMinSpeed * 0.7) {
      // Letting go pays out whatever the drift has charged. Losing speed does not.
      if (!input.drift && kart.driftLevel > 0) kart.boost = T.boostTimes[kart.driftLevel - 1];
      kart.driftDir = 0;
      kart.driftCharge = 0;
      kart.driftLevel = 0;
      return;
    }
    // Leaning into the corner charges faster than running wide.
    kart.driftCharge += dt * (0.8 + 0.4 * kart.steer * kart.driftDir);
    kart.driftLevel = T.chargeTimes.filter((t) => kart.driftCharge >= t).length;
  } else if (input.drift && !input.brake && !kart.offRoad
    && kart.speed > T.driftMinSpeed && Math.abs(kart.steer) > T.driftMinSteer) {
    kart.driftDir = Math.sign(kart.steer);
  }
}

function followTrack(kart, track, dt, T) {
  let here = track.locate(kart.x, kart.z, kart.index);
  here = blockRampSide(kart, track, here);

  // Barrier: stay inside it, lose speed for a head-on hit, and slide along it otherwise.
  const limit = track.wallHalf - T.radius;
  if (Math.abs(here.side) > limit) {
    const s = Math.sign(here.side);
    const over = Math.abs(here.side) - limit;
    const nx = -here.tz * s, nz = here.tx * s; // points out through the wall
    kart.x -= nx * over;
    kart.z -= nz * over;
    const vx = Math.sin(kart.yaw) * kart.speed, vz = Math.cos(kart.yaw) * kart.speed;
    const into = vx * nx + vz * nz;
    if (into > 0) {
      kart.bump = into;
      kart.speed -= Math.sign(kart.speed) * Math.min(Math.abs(kart.speed), into * 0.35);
      const forward = (vx * here.tx + vz * here.tz) * Math.sign(kart.speed || 1) >= 0 ? 1 : -1;
      const wallYaw = Math.atan2(here.tx * forward, here.tz * forward);
      kart.yaw += angleDelta(kart.yaw, wallYaw) * Math.min(1, dt * 9);
      if (into > 8) { kart.driftDir = 0; kart.driftCharge = 0; kart.driftLevel = 0; }
    }
    here = track.locate(kart.x, kart.z, kart.index);
  }

  updateHeight(kart, track, here, dt, T);
  kart.offRoad = !kart.airborne && kart.sunk <= 0 && Math.abs(here.side) > track.roadHalf + 0.4;

  const total = track.length;
  const before = ((kart.distance % total) + total) % total;
  let moved = here.along - before;
  moved -= Math.round(moved / total) * total;
  kart.distance += moved;
  kart.index = here.index;

  const heading = Math.sin(kart.yaw) * here.tx + Math.cos(kart.yaw) * here.tz;
  kart.wrongWay = heading < -0.3 && kart.speed > 4 ? kart.wrongWay + dt : 0;
}

// The raised side of a ramp is solid: slide along it rather than popping up on top.
function blockRampSide(kart, track, here) {
  const under = track.ground(here.along, here.side);
  if (!under.jump || under.water || under.height < kart.y + 0.7) return here;
  const outside = Math.abs(here.side) > track.roadHalf / 2;
  const edge = under.jump.side * (outside ? track.roadHalf + 0.05 : -0.05);
  const push = edge - here.side;
  kart.x -= here.tz * push;
  kart.z += here.tx * push;
  return track.locate(kart.x, kart.z, kart.index);
}

function updateHeight(kart, track, here, dt, T) {
  const under = track.ground(here.along, here.side);

  if (!kart.airborne) {
    const leaving = under.water || under.height < kart.y - 0.3;
    if (!leaving) {
      kart.y = under.height;
      // Remember how fast the ramp is lifting the kart, ready for take-off.
      const forward = (Math.sin(kart.yaw) * here.tx + Math.cos(kart.yaw) * here.tz) * kart.speed;
      kart.vy = under.jump ? Math.max(0, (forward * RAMP.height) / RAMP.length) : 0;
      return;
    }
    kart.airborne = true;
  }

  kart.vy -= T.gravity * dt;
  kart.y += kart.vy * dt;
  if (under.water) {
    if (kart.y < -0.8) splash(kart, T);
  } else if (kart.y <= under.height) {
    // Too low when reaching the far bank counts as a miss.
    if (kart.y < under.height - 0.45) { splash(kart, T); return; }
    kart.landed = -kart.vy;
    kart.y = under.height;
    kart.vy = 0;
    kart.airborne = false;
  }
}

function splash(kart, T) {
  Object.assign(kart, {
    sunk: T.splashTime, speed: 0, vy: 0, airborne: false, boost: 0, driftDir: 0, driftCharge: 0, driftLevel: 0,
  });
}

// Back on dry land, lined up with the ramp it missed.
function restart(kart, track, T) {
  const near = track.locate(kart.x, kart.z, kart.index).along;
  const past = (jump) => (((near - jump.at) % track.length) + track.length * 1.5) % track.length - track.length / 2;
  const jump = track.jumps.reduce((a, b) => (Math.abs(past(b)) < Math.abs(past(a)) ? b : a));
  const spot = track.place(jump.at - T.runUp + track.length, (jump.side * track.roadHalf) / 2);
  Object.assign(kart, {
    x: spot.x, z: spot.z, yaw: spot.yaw, index: spot.index,
    distance: kart.distance - past(jump) - T.runUp,
    y: 0, sunk: 0, slip: 0, ghost: T.ghostTime, restarts: kart.restarts + 1,
  });
}

export function collideKarts(a, b, tuning = TUNING) {
  if (a.sunk > 0 || b.sunk > 0 || a.ghost > 0 || b.ghost > 0 || Math.abs(a.y - b.y) > 1.2) return;
  const dx = b.x - a.x, dz = b.z - a.z;
  const gap = Math.hypot(dx, dz);
  const min = tuning.radius * 2;
  if (gap >= min || gap === 0) return;
  const nx = dx / gap, nz = dz / gap, push = (min - gap) / 2;
  a.x -= nx * push; a.z -= nz * push;
  b.x += nx * push; b.z += nz * push;
  const closing = (Math.sin(a.yaw) * nx + Math.cos(a.yaw) * nz) * a.speed
    - (Math.sin(b.yaw) * nx + Math.cos(b.yaw) * nz) * b.speed;
  if (closing <= 0) return;
  // Trade a little speed along the line of the hit.
  const swap = closing * 0.35;
  a.speed -= swap * (Math.sin(a.yaw) * nx + Math.cos(a.yaw) * nz);
  b.speed += swap * (Math.sin(b.yaw) * nx + Math.cos(b.yaw) * nz);
  a.bump = Math.max(a.bump, closing);
  b.bump = Math.max(b.bump, closing);
}

export function angleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Drives round by itself. Used for the victory lap and by the tests.
export function autopilot(kart, track, { pace = 1, lane = 0 } = {}) {
  const along = kart.index * track.step;
  const jump = track.jumpAhead(along, 50); // line up with the ramp in good time
  if (jump) lane = (jump.side * track.roadHalf) / 2 + clamp(lane, -1.5, 1.5);

  const point = (metres) => track.points[track.wrap(kart.index + Math.round(metres / track.step))];
  const ahead = point(6 + kart.speed * 0.4);
  const off = -angleDelta(kart.yaw, Math.atan2(
    ahead.x - ahead.tz * lane - kart.x,
    ahead.z + ahead.tx * lane - kart.z,
  ));

  // Slow down for the sharpest bend within braking distance.
  let bend = 0;
  for (let m = 0; m < 6 + kart.speed * 0.6; m += 4) {
    const a = point(m), b = point(m + 8);
    bend = Math.max(bend, Math.abs(angleDelta(Math.atan2(a.tx, a.tz), Math.atan2(b.tx, b.tz))) / 8);
  }
  const speed = Math.min(TUNING.topSpeed, (TUNING.turnRate * 0.92) / Math.max(bend, 0.01)) * (jump ? Math.max(pace, 0.85) : pace);
  return {
    steer: clamp(off * 2.4, -1, 1),
    gas: kart.speed < speed,
    brake: kart.speed > speed + 3,
    drift: false,
  };
}
