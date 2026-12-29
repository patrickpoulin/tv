// The race: countdown, riders meeting each other, places and times.
import { LANES } from './track.js?v=2';
import { TUNING, createBike, crash, steer, stepBike } from './bike.js?v=2';
import { ride } from './bot.js?v=2';

export const STEP = 1 / 120;
const COUNTDOWN = 3.6;
const LAST_CALL = 45; // seconds after the first person finishes before the race is called
const TOO_LONG = 240; // and nobody races for longer than this

// riders: [{ slot, bot }], where bot is how good a computer rider is, 0 to 1, or undefined for a person.
export function createRace(track, riders) {
  const n = riders.length;
  return {
    track, phase: 'countdown', countdown: COUNTDOWN, time: 0, over: 0, spare: 0, firstDone: null,
    bikes: riders.map((r, i) => Object.assign(createBike(r.slot, n > 1 ? ((LANES - 1) * i) / (n - 1) : 1, track), { bot: r.bot })),
  };
}

// Inputs by slot: { lean, gas, turbo, move, taps }. `move` and `taps` count presses since last time.
export function advanceRace(race, inputs, dt) {
  for (const b of race.bikes) {
    b.events = [];
    const input = inputs[b.slot];
    if (b.bot !== undefined || !input) continue;
    if (race.phase !== 'countdown' && b.finishTime === null) steer(b, input.move);
    if (b.down > 0 && b.downFor > 0.7) b.down = Math.max(0.01, b.down - (input.taps || 0) * TUNING.tap);
  }
  race.spare = Math.min(race.spare + dt, 0.25);
  while (race.spare >= STEP) { race.spare -= STEP; step(race, inputs); }
}

const IDLE = { lean: 0, gas: false, turbo: false };

function step(race, inputs) {
  if (race.phase === 'countdown') {
    race.countdown -= STEP;
    if (race.countdown > 0) {
      // On the line: revving and lifting the front wheel do no harm.
      for (const b of race.bikes) warmUp(b, race.track, inputs[b.slot] || IDLE, STEP);
      return;
    }
    race.phase = 'racing';
    for (const b of race.bikes) b.lift *= 0.4;
  }
  race.time += STEP;
  for (const b of race.bikes) {
    let input = inputs[b.slot] || IDLE;
    if (b.finishTime !== null) input = { lean: b.lift > 0.5 ? -0.2 : 0.75, gas: b.x < race.track.length + 15 }; // a wheelie to celebrate
    else if (b.bot !== undefined) { input = ride(b, race); steer(b, input.move); }
    stepBike(b, race.track, input, STEP, b.bot !== undefined && b.finishTime === null ? 0.84 + 0.08 * b.bot : 1);
    if (b.finishTime === null && b.x >= race.track.length) {
      b.finishTime = race.time - (b.x - race.track.length) / Math.max(1, b.v);
      b.events.push({ type: 'finish' });
      if (b.bot === undefined && race.firstDone === null) race.firstDone = race.time;
    }
  }
  if (race.time > 3) meet(race);

  if (race.phase === 'racing') {
    const people = race.bikes.filter((b) => b.bot === undefined);
    const called = race.time > TOO_LONG || (race.firstDone !== null && race.time > race.firstDone + LAST_CALL);
    if (called || people.every((b) => b.finishTime !== null)) race.phase = 'finished';
  } else race.over += STEP;
}

// Used on the start line and in the lobby.
export function warmUp(b, track, input, dt) {
  b.lean += ((input.lean || 0) - b.lean) * Math.min(1, dt * 14);
  b.gas = !!input.gas || !!input.turbo;
  b.turbo = !!input.turbo;
  b.lift += (Math.max(0, b.lean) * 0.75 - b.lift) * Math.min(1, dt * 8);
  b.angle = b.lift;
  b.y = track.height(b.x) + Math.sin(b.lift) * 0.9;
}

// Run into the back of someone and you come off worse.
function meet(race) {
  const free = (b) => !b.air && !b.down && !b.safe && b.finishTime === null;
  for (const a of race.bikes) {
    if (!free(a)) continue;
    for (const b of race.bikes) {
      const gap = b.x - a.x;
      if (a === b || gap < 0 || gap > 2.3 || Math.abs(a.z - b.z) > 0.5 || !free(b)) continue;
      if (gap === 0 && a.slot > b.slot) continue;
      const closing = a.v - b.v;
      if (closing < 0) continue;
      if (closing > 9) crash(a, 'hit');
      else { a.v = Math.max(3, b.v - 1.5); b.v += 0.8; a.events.push({ type: 'bump' }); }
    }
  }
}

export function standings(race) {
  return race.bikes.slice().sort((a, b) => {
    if (a.finishTime !== null && b.finishTime !== null) return a.finishTime - b.finishTime;
    if (a.finishTime !== null) return -1;
    if (b.finishTime !== null) return 1;
    return b.x - a.x || a.slot - b.slot;
  });
}

export function formatTime(seconds) {
  const tenths = Math.floor(seconds * 100) / 100, m = Math.floor(tenths / 60);
  return `${m}:${(tenths - m * 60).toFixed(2).padStart(5, '0')}`;
}
