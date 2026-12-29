// One round: goats, geese, cabbages and the hat. No display or network code.
import { CENTRE, COLS, CORNERS, DIRS, ROWS, canGo, clear, distances, growMaze, neighbour, opposite, random } from './maze.js?v=2';
import { think } from './bot.js?v=2';

export const TUNING = {
  speed: 3.6,          // cells a second
  hatSpeed: 4.1,
  chargeSpeed: 9,
  chargeLength: 5,     // cells
  shoveSpeed: 6,
  shoveTime: 0.24,
  dizzyTime: 1.6,
  safeTime: 1,         // after being dizzy
  cabbages: 24,
  regrow: 0.9,         // seconds between new cabbages
  hatFirst: 6,
  hatAgain: [6, 10],   // seconds after the last one came off
  hatTime: 8,
  gooseSpeed: 2.5,
  geeseArrive: [3, 11, 34, 56],
  landTime: 1.6,       // a goose's shadow gives this much warning
  shooTime: 6,
  wildAt: 70,          // every goose gets fast
  wildSpeed: 3.75,
  endAt: 110,          // nobody wins
  countdown: 3,
};
export const FULL = 3; // cabbages for one charge

const T = TUNING;

// runners: [{ slot, bot }], where bot is a skill from 0 to 1, or undefined for a person.
export function createRound(runners, seed) {
  const rng = random(seed), maze = growMaze(rng);
  const round = {
    maze, rng, phase: 'countdown', countdown: T.countdown, time: 0, winner: null, events: [],
    geese: [], arrived: 0, wild: false, cabbages: new Set(), regrow: T.regrow, hat: null, hatDue: T.hatFirst,
    goats: runners.map((r, i) => ({
      slot: r.slot, bot: r.bot, cell: CORNERS[i], d: CORNERS[i] % COLS ? 3 : 1, p: 0, moving: false, want: -1,
      food: 0, charge: 0, smashed: false, hat: 0, dizzy: 0, safe: 0, shove: 0, out: null, butts: 0, last: 0,
    })),
  };
  while (round.cabbages.size < T.cabbages) plant(round, 0);
  return round;
}

export function position(m) {
  return { x: (m.cell % COLS) + DIRS[m.d][0] * m.p, y: Math.floor(m.cell / COLS) + DIRS[m.d][1] * m.p };
}
export const nearestCell = (m) => (m.p > 0.5 ? neighbour(m.cell, m.d) : m.cell);
const standing = (round) => round.goats.filter((g) => g.out === null);
const alive = (g) => g.out === null;

function plant(round, clearance) {
  const cell = Math.floor(round.rng() * COLS * ROWS);
  if (round.cabbages.has(cell) || (round.hat && round.hat.cell === cell) || (!clearance && CORNERS.includes(cell))) return;
  if (round.goats.some((g) => alive(g) && nearestCell(g) === cell)) return;
  round.cabbages.add(cell);
}

// A random cell, chosen to be a fair way from everyone.
function quietCell(round) {
  const far = distances(round.maze, standing(round).map(nearestCell));
  let best = CENTRE;
  for (let i = 0; i < 6; i++) {
    const cell = Math.floor(round.rng() * COLS * ROWS);
    if (far[cell] > far[best]) best = cell;
  }
  return best;
}

// ---- Walking ----

// Move along the paths. At the middle of each cell, choose() says which way next, or -1 to stop.
function walk(m, distance, choose, arrive) {
  let left = distance;
  while (left > 1e-9) {
    if (m.p === 0) {
      const d = choose();
      m.moving = d >= 0;
      if (d < 0) return;
      m.d = d;
    }
    const step = Math.min(left, 1 - m.p);
    m.p += step;
    left -= step;
    if (m.p > 1 - 1e-9) {
      m.cell = neighbour(m.cell, m.d);
      m.p = 0;
      if (arrive) arrive();
    }
  }
}
function turnBack(m) {
  if (m.p > 0) { m.cell = neighbour(m.cell, m.d); m.p = 1 - m.p; }
  m.d = opposite(m.d);
}

function moveGoat(round, g, dt) {
  const { maze } = round;
  const eat = () => {
    if (g.food < FULL && round.cabbages.has(g.cell)) {
      round.cabbages.delete(g.cell);
      g.food++;
      round.events.push({ type: 'eat', slot: g.slot, cell: g.cell, full: g.food === FULL });
    }
  };
  if (g.charge > 0) {
    const distance = Math.min(g.charge, T.chargeSpeed * dt);
    walk(g, distance, () => {
      if (g.charge <= 0) return -1;
      if (canGo(maze, g.cell, g.d)) return g.d;
      if (!g.smashed && neighbour(g.cell, g.d) >= 0) {
        g.smashed = true;
        round.events.push({ type: 'smash', slot: g.slot, cell: g.cell, d: g.d });
        clear(maze, g.cell, g.d);
        return g.d;
      }
      g.charge = 0;
      round.events.push({ type: 'thud', slot: g.slot, cell: g.cell, d: g.d });
      return -1;
    });
    g.charge -= distance;
    if (g.charge < 1e-6) g.charge = 0;
    return;
  }
  if (g.shove > 0) {
    g.shove = Math.max(0, g.shove - dt);
    walk(g, T.shoveSpeed * dt, () => (canGo(maze, g.cell, g.d) ? g.d : -1), eat);
    return;
  }
  if (g.p > 0 && g.want === opposite(g.d)) turnBack(g);
  // A turn that comes a touch late still counts.
  else if (g.p > 0 && g.p < 0.32 && g.want >= 0 && g.want !== g.d && canGo(maze, g.cell, g.want)) g.d = g.want;
  walk(g, (g.hat ? T.hatSpeed : T.speed) * dt, () => {
    if (g.brain !== undefined) think(round, g);
    if (g.want < 0) return -1;
    if (canGo(maze, g.cell, g.want)) return g.want;
    return canGo(maze, g.cell, g.d) ? g.d : -1;
  }, eat);
}

function startCharge(round, g) {
  if (g.food < FULL || g.dizzy || g.shove || g.charge) return;
  if (g.p === 0 && g.want >= 0) g.d = g.want; // so you can charge the hedge you're facing
  g.food = 0;
  g.charge = T.chargeLength;
  g.smashed = false;
  round.events.push({ type: 'charge', slot: g.slot });
}

// ---- Bumping into each other ----

function gap(a, b) {
  const p = position(a), q = position(b);
  return Math.hypot(p.x - q.x, p.y - q.y);
}

// Send a goat the way that takes it furthest from the other one.
function shove(round, g, other) {
  const q = position(other), here = position(g);
  let best = -1, score = -1;
  for (let d = 0; d < 4; d++) {
    const able = g.p > 0 ? d === g.d || d === opposite(g.d) : canGo(round.maze, g.cell, d);
    if (!able) continue;
    const away = Math.hypot(here.x + DIRS[d][0] * 0.3 - q.x, here.y + DIRS[d][1] * 0.3 - q.y);
    if (away > score) { score = away; best = d; }
  }
  if (g.p > 0 && best === opposite(g.d)) turnBack(g); else if (best >= 0) g.d = best;
  g.charge = 0;
  g.shove = T.shoveTime;
}

function bounce(round, a, b) {
  if (a.shove > 0 && b.shove > 0) return;
  if (!a.dizzy) shove(round, a, b);
  if (!b.dizzy) shove(round, b, a);
  round.events.push({ type: 'bounce', slots: [a.slot, b.slot], at: position(a) });
}

function knockOut(round, g, by) {
  g.out = round.time;
  g.charge = 0;
  if (by) by.butts++;
  round.events.push({ type: 'out', slot: g.slot, by: by ? by.slot : null, at: position(g) });
}

function daze(round, g) {
  g.dizzy = T.dizzyTime;
  g.food = 0;
  g.shove = 0;
  round.events.push({ type: 'dizzy', slot: g.slot, at: position(g) });
}

function dropHat(round, g) {
  g.hat = 0;
  const far = distances(round.maze, [nearestCell(g)]), near = [];
  far.forEach((n, cell) => { if (n >= 3 && n <= 5) near.push(cell); });
  round.hat = { cell: near[Math.floor(round.rng() * near.length)], since: round.time };
  round.events.push({ type: 'hatknock', slot: g.slot, at: position(g), cell: round.hat.cell });
}

function meet(round, a, b) {
  if (!alive(a) || !alive(b) || gap(a, b) > (a.hat || b.hat ? 0.68 : 0.56)) return;
  if (!a.hat === !b.hat) {
    if (!a.charge === !b.charge) { bounce(round, a, b); return; }
    const [charger, hit] = a.charge ? [a, b] : [b, a];
    if (hit.safe || hit.dizzy) return;
    if (hit.hat) { dropHat(round, hit); bounce(round, a, b); return; }
    shove(round, charger, hit);
    daze(round, hit);
    return;
  }
  const [big, small] = a.hat ? [a, b] : [b, a];
  if (small.charge) { dropHat(round, big); bounce(round, a, b); small.safe = big.safe = 0.5; } else if (!small.safe) knockOut(round, small, big);
}

// ---- Geese ----

function moveGoose(round, goose, dt) {
  if (goose.away > 0) {
    goose.away -= dt;
    if (goose.away <= 0) Object.assign(goose, { away: 0, land: T.landTime, cell: quietCell(round), p: 0 });
    return;
  }
  if (goose.land > 0) {
    goose.land -= dt;
    if (goose.land <= 0) { goose.land = 0; round.events.push({ type: 'landed', cell: goose.cell }); }
    return;
  }
  walk(goose, (round.wild ? T.wildSpeed : T.gooseSpeed) * dt, () => {
    const ways = [0, 1, 2, 3].filter((d) => canGo(round.maze, goose.cell, d));
    const onward = ways.filter((d) => d !== opposite(goose.d));
    const goats = standing(round), hats = goats.filter((g) => g.hat);
    const hatFar = hats.length ? distances(round.maze, hats.map(nearestCell)) : null;
    const to = (d) => neighbour(goose.cell, d);
    if (hatFar && hatFar[goose.cell] < 6) return ways.sort((a, b) => hatFar[to(b)] - hatFar[to(a)])[0];
    const prey = goats.filter((g) => !g.hat);
    const list = onward.length ? onward : ways;
    if (prey.length && round.rng() < (round.wild ? 0.85 : goose.nosy)) {
      const far = distances(round.maze, prey.map(nearestCell));
      return list.sort((a, b) => far[to(a)] - far[to(b)])[0];
    }
    return list[Math.floor(round.rng() * list.length)];
  });
  for (const g of round.goats) {
    if (!alive(g) || gap(g, goose) > (g.hat ? 0.68 : 0.52)) continue;
    if (g.charge || g.hat) {
      goose.away = T.shooTime;
      round.events.push({ type: 'shoo', slot: g.slot, at: position(goose) });
      return;
    }
    if (!g.safe) { knockOut(round, g, null); goose.proud = round.time; }
  }
}

// ---- The round ----

// inputs: slot -> { want: 0-3 or -1, press: true if Charge was just tapped }. A goat with nobody
// at the controls (its phone has gone) looks after itself.
export function advance(round, inputs, dt) {
  round.events = [];
  for (const g of round.goats) {
    const input = inputs[g.slot];
    g.brain = g.bot !== undefined ? g.bot : input ? undefined : 0.3;
    if (g.brain === undefined) g.want = input.want;
    g.press = !!(input && input.press);
  }
  if (round.phase === 'countdown') {
    round.countdown -= dt;
    if (round.countdown <= 0) round.phase = 'play';
    return;
  }
  if (round.phase !== 'play') return;
  round.time += dt;

  for (const g of round.goats) {
    if (!alive(g)) continue;
    g.safe = Math.max(0, g.safe - dt);
    if (g.hat) {
      g.hat = Math.max(0, g.hat - dt);
      if (!g.hat) { round.events.push({ type: 'hatoff', slot: g.slot }); round.hatDue = round.time + T.hatAgain[0] + round.rng() * (T.hatAgain[1] - T.hatAgain[0]); }
    }
    if (g.dizzy) {
      g.dizzy = Math.max(0, g.dizzy - dt);
      if (!g.dizzy) g.safe = T.safeTime;
      continue;
    }
    if (g.brain !== undefined) think(round, g, dt);
    if (g.press) startCharge(round, g);
    moveGoat(round, g, dt);
    if (round.hat && nearestCell(g) === round.hat.cell && Math.min(g.p, 1 - g.p) < 0.4) {
      round.hat = null;
      g.hat = T.hatTime;
      g.charge = 0;
      round.events.push({ type: 'hat', slot: g.slot, at: position(g) });
    }
  }
  for (let i = 0; i < round.goats.length; i++) for (let j = i + 1; j < round.goats.length; j++) meet(round, round.goats[i], round.goats[j]);

  while (round.arrived < T.geeseArrive.length && round.time >= T.geeseArrive[round.arrived]) {
    round.geese.push({ cell: round.arrived ? quietCell(round) : CENTRE, d: Math.floor(round.rng() * 4), p: 0, moving: false, land: T.landTime, away: 0, nosy: [0.55, 0.3, 0.7, 0.45][round.arrived], id: round.arrived });
    round.arrived++;
  }
  if (!round.wild && round.time >= T.wildAt) { round.wild = true; round.events.push({ type: 'wild' }); }
  for (const goose of round.geese) moveGoose(round, goose, dt);

  if (!round.hat && !round.goats.some((g) => alive(g) && g.hat) && round.time >= round.hatDue) {
    round.hat = { cell: quietCell(round), since: round.time };
    round.cabbages.delete(round.hat.cell);
    round.events.push({ type: 'hatdrop', cell: round.hat.cell });
    round.hatDue = Infinity;
  }
  round.regrow -= dt;
  if (round.regrow <= 0) { round.regrow = T.regrow; if (round.cabbages.size < T.cabbages) plant(round, 1); }

  const left = standing(round);
  if (left.length < 2 || round.time >= T.endAt) {
    round.phase = 'over';
    round.winner = left.length === 1 ? left[0] : null;
    round.events.push({ type: 'over', slot: round.winner ? round.winner.slot : null });
  }
}
