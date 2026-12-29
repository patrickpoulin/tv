// The hedge maze. Cells sit on a grid and hedges stand on the lines between them, so a hedge
// can be knocked down without moving anything else. Each round grows a new maze, mirrored
// both ways so all four corners are equally good, with no dead ends to be trapped in.

export const COLS = 17, ROWS = 9;
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // up, right, down, left
export const opposite = (d) => (d + 2) % 4;
export const cellAt = (c, r) => r * COLS + c;
export const CENTRE = cellAt(8, 4);
export const CORNERS = [cellAt(0, 0), cellAt(16, 8), cellAt(16, 0), cellAt(0, 8)]; // two players start far apart

export function neighbour(cell, d) {
  const c = (cell % COLS) + DIRS[d][0], r = Math.floor(cell / COLS) + DIRS[d][1];
  return c < 0 || r < 0 || c >= COLS || r >= ROWS ? -1 : cellAt(c, r);
}

// maze.open[cell] has bit d set when you can walk out of the cell in direction d.
export const canGo = (maze, cell, d) => (maze.open[cell] & (1 << d)) !== 0;

export function clear(maze, cell, d) {
  const next = neighbour(cell, d);
  if (next < 0) return;
  maze.open[cell] |= 1 << d;
  maze.open[next] |= 1 << opposite(d);
  maze.version++;
}

export function random(seed) { // mulberry32: small, and the same seed always gives the same garden
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ways = (maze, cell) => [0, 1, 2, 3].filter((d) => canGo(maze, cell, d));

export function growMaze(rng) {
  const maze = { open: new Uint8Array(COLS * ROWS), version: 0 };
  const midC = (COLS - 1) / 2, midR = (ROWS - 1) / 2;
  // Open a gap and its three reflections.
  const mirrored = (cell, d) => {
    const c = cell % COLS, r = Math.floor(cell / COLS), across = d % 2 ? opposite(d) : d, down = d % 2 ? d : opposite(d);
    clear(maze, cell, d);
    clear(maze, cellAt(COLS - 1 - c, r), across);
    clear(maze, cellAt(c, ROWS - 1 - r), down);
    clear(maze, cellAt(COLS - 1 - c, ROWS - 1 - r), opposite(d));
  };
  const inQuarter = (cell) => cell >= 0 && cell % COLS <= midC && Math.floor(cell / COLS) <= midR;
  const pick = (list) => list[Math.floor(rng() * list.length)];

  const path = [CENTRE], seen = new Set(path);
  while (path.length) {
    const cell = path[path.length - 1];
    const next = [0, 1, 2, 3].filter((d) => { const n = neighbour(cell, d); return inQuarter(n) && !seen.has(n); });
    if (!next.length) { path.pop(); continue; }
    const d = pick(next);
    mirrored(cell, d);
    seen.add(neighbour(cell, d));
    path.push(neighbour(cell, d));
  }
  const quarter = Array.from(seen).sort((a, b) => a - b);
  for (const cell of quarter) {
    while (ways(maze, cell).length < 2) mirrored(cell, pick([0, 1, 2, 3].filter((d) => neighbour(cell, d) >= 0 && !canGo(maze, cell, d))));
  }
  for (let i = 0; i < 5; i++) { // a few more ways round
    const cell = pick(quarter), shut = [0, 1, 2, 3].filter((d) => neighbour(cell, d) >= 0 && !canGo(maze, cell, d));
    if (shut.length > 1) mirrored(cell, pick(shut));
  }
  for (let d = 0; d < 4; d++) mirrored(CENTRE, d);
  return maze;
}

// Steps from the nearest of `sources` to every cell.
export function distances(maze, sources) {
  const far = new Int16Array(COLS * ROWS).fill(999), queue = [];
  for (const cell of sources) { far[cell] = 0; queue.push(cell); }
  for (let i = 0; i < queue.length; i++) {
    for (let d = 0; d < 4; d++) {
      if (!canGo(maze, queue[i], d)) continue;
      const n = neighbour(queue[i], d);
      if (far[n] === 999) { far[n] = far[queue[i]] + 1; queue.push(n); }
    }
  }
  return far;
}
