// Computer goats. They pick a way at each junction, and look up now and then in between.
import { canGo, distances, neighbour, opposite } from './maze.js?v=3';
import { nearestCell } from './round.js?v=3';

const LOOK = 0.22; // seconds between glances while walking

// With dt it's a glance: turn back from trouble, or charge. Without, choose a way at a junction.
export function think(round, g, dt) {
  const skill = g.brain;
  if (dt !== undefined) {
    if (g.food >= 3 && !g.charge && round.rng() < chargeUrge(round, g) * (0.4 + skill) * dt) g.press = true;
    g.last -= dt;
    if (g.p > 0 && g.last <= 0) {
      g.last = LOOK * (1.8 - skill);
      const ahead = neighbour(g.cell, g.d), scares = threats(round, g);
      if (scares.length) {
        const far = distances(round.maze, scares.map(nearestCell));
        if (far[ahead] <= 2 && far[g.cell] > far[ahead]) g.want = opposite(g.d);
      }
    }
    return;
  }
  const { maze } = round, others = round.goats.filter((o) => o !== g && o.out === null);
  const scares = threats(round, g).map((t) => distances(maze, [nearestCell(t)]));
  const small = others.filter((o) => !o.hat).map(nearestCell);
  let goal = null;
  if (g.hat && small.length) goal = small;
  else if (round.hat) goal = [round.hat.cell];
  else if (g.food < 3 && round.cabbages.size) goal = Array.from(round.cabbages);
  else if (small.length) goal = small;
  const far = goal ? distances(maze, goal) : null;

  let best = -1, top = -Infinity;
  for (let d = 0; d < 4; d++) {
    if (!canGo(maze, g.cell, d)) continue;
    const n = neighbour(g.cell, d);
    let score = (far ? -far[n] : 0) + round.rng() * (1.2 - skill) * 3 - (d === opposite(g.d) ? 0.8 : 0);
    for (const scare of scares) score -= scare[n] <= 1 ? 60 : scare[n] === 2 ? 26 : scare[n] <= 4 ? 9 - scare[n] * 1.6 : 0;
    if (score > top) { top = score; best = d; }
  }
  g.want = best;
}

function threats(round, g) {
  if (g.hat) return [];
  return round.geese.filter((o) => !o.away).concat(round.goats.filter((o) => o !== g && o.out === null && o.hat));
}

// How keen to charge, in chances a second, going by what's straight ahead.
function chargeUrge(round, g) {
  let cell = nearestCell(g), hedges = 0;
  for (let i = 0; i < 4; i++) {
    if (!canGo(round.maze, cell, g.d)) { if (hedges++) return 0; }
    cell = neighbour(cell, g.d);
    if (cell < 0) return 0;
    const goat = round.goats.find((o) => o !== g && o.out === null && nearestCell(o) === cell);
    if (goat) return goat.safe || goat.dizzy ? 0 : goat.hat ? 9 : g.hat ? 0 : 2.5;
    if (!g.hat && round.geese.some((o) => !o.away && !o.land && nearestCell(o) === cell)) return i < 2 ? 7 : 1;
  }
  return 0;
}
