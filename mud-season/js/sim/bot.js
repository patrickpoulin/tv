// Computer riders. They work the same controls as everyone else.
import { LANES } from './track.js?v=2';
import { TUNING, slopeAt, wrap } from './bike.js?v=2';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function ride(b, race) {
  const { track } = race, skill = b.bot === undefined ? 1 : b.bot;
  const out = { lean: 0, gas: true, turbo: false, move: 0 };
  if (b.air) {
    out.lean = clamp(wrap(landing(b, track) - b.angle) * (1.2 + skill * 1.6), -1, 1);
    return out;
  }
  const reach = 6 + b.v * (0.6 + skill * 0.7);
  const ahead = track.hazards.filter((h) => h.x + h.length > b.x + 1 && h.x < b.x + reach);
  const cost = (lane) => {
    let c = Math.abs(lane - b.lane) * 0.6;
    for (const h of ahead) if (h.lane === lane) c += h.kind === 'mud' ? 6 : h.kind === 'log' ? 3 : -1 - b.heat * 4;
    for (const o of race.bikes) if (o !== b && Math.abs(o.z - lane) < 0.6 && o.x > b.x && o.x < b.x + 9 && o.v < b.v + 1) c += 2.5;
    return c;
  };
  let best = b.lane;
  for (let l = 0; l < LANES; l++) if (cost(l) < cost(best) - 0.5) best = l;
  // Think again only now and then, so they don't twitch.
  if (best !== b.lane && race.time > (b.think || 0)) { out.move = Math.sign(best - b.lane); b.think = race.time + 0.35; }

  // Front wheel up for a log
  const log = ahead.find((h) => h.kind === 'log' && h.lane === b.lane && h.x > b.x - 1);
  const want = log && (log.x - b.x) / Math.max(4, b.v) < 0.75 ? 0.2 + skill * 0.2 : 0;
  if (want || b.lift > 0.3) out.lean = clamp((TUNING.liftFall / TUNING.liftRate) * (1 - b.lift / TUNING.balance) + (want - b.lift) * 3, -1, 1);

  if (b.heat > 0.2 + skill * 0.4) b.rest = true;
  if (b.heat < 0.08) b.rest = false;
  out.turbo = !b.rest;
  return out;
}

// The slope this jump will come down on.
export function landing(b, track) {
  let { x, y, vy } = b;
  for (let t = 0; t < 3; t += 0.04) {
    x += b.v * 0.04;
    vy -= TUNING.gravity * 0.04;
    y += vy * 0.04;
    if (y <= track.height(x)) break;
  }
  return slopeAt(track, x);
}
