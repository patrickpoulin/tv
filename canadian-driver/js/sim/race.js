// Runs a whole race: grid, countdown, laps, positions, finish.
import { createKart, stepKart, collideKarts, autopilot, NO_INPUT } from './kart.js?v=3';

export const LAPS = 3;
export const COUNTDOWN = 3.5;
const STEP = 1 / 120;
const STRAGGLER_TIME = 30; // seconds the rest get once the winner is home

export function createRace(track, slots, { laps = LAPS } = {}) {
  const karts = slots.map((slot, i) => {
    const back = 6 + i * 4.5;
    const kart = createKart(slot, track.place(track.length - back, i % 2 ? 3.2 : -3.2));
    kart.distance = -back;
    return kart;
  });
  return { track, karts, laps, phase: 'countdown', countdown: COUNTDOWN, time: 0, firstFinish: null, leftover: 0 };
}

// `inputs` maps a slot to { steer, gas, brake, drift }.
export function advanceRace(race, inputs, seconds) {
  for (const kart of race.karts) { kart.hit = 0; kart.touchdown = 0; }
  race.leftover += Math.min(seconds, 0.1); // after a stall, slow down rather than jump
  while (race.leftover >= STEP) {
    race.leftover -= STEP;
    stepRace(race, inputs);
  }
}

function stepRace(race, inputs) {
  if (race.phase === 'countdown') {
    race.countdown -= STEP;
    if (race.countdown <= 0) race.phase = 'racing';
    return;
  }
  if (race.phase === 'racing') race.time += STEP;

  for (const kart of race.karts) {
    const input = kart.finishTime !== null
      ? autopilot(kart, race.track, { pace: 0.6 })
      : race.phase === 'racing' ? inputs[kart.slot] || NO_INPUT : NO_INPUT;
    stepKart(kart, input, race.track, STEP);
    // Backing over the line must not count twice, so laps only ever go up.
    kart.lap = Math.max(kart.lap, Math.floor(kart.distance / race.track.length) + 1);
    if (race.phase === 'racing' && kart.finishTime === null && kart.lap > race.laps) {
      kart.finishTime = race.time;
      if (race.firstFinish == null) race.firstFinish = race.time;
    }
  }
  for (let i = 0; i < race.karts.length; i++) {
    for (let j = i + 1; j < race.karts.length; j++) {
      // Karts on their victory lap must not get in the way.
      const a = race.karts[i], b = race.karts[j];
      if (a.finishTime === null && b.finishTime === null) collideKarts(a, b);
    }
  }
  for (const kart of race.karts) {
    kart.hit = Math.max(kart.hit, kart.bump);
    kart.touchdown = Math.max(kart.touchdown, kart.landed);
  }

  if (race.phase === 'racing') {
    const allHome = race.karts.every((k) => k.finishTime !== null);
    const timeUp = race.firstFinish !== null && race.time - race.firstFinish > STRAGGLER_TIME;
    if (allHome || timeUp) race.phase = 'finished';
  }
}

// Karts in finishing order, best first.
export function standings(race) {
  const finish = (k) => (k.finishTime === null ? Infinity : k.finishTime);
  return [...race.karts].sort((a, b) => {
    if (a.finishTime !== null || b.finishTime !== null) {
      return finish(a) - finish(b) || b.distance - a.distance;
    }
    return b.distance - a.distance;
  });
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  return `${m}:${(seconds % 60).toFixed(2).padStart(5, '0')}`;
}
