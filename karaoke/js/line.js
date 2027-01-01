// Who sings next. The TV holds this. No screen or network code, so it can be tested in Node.
// The TV loads this, so no ?. or ??.
export const MOST_EACH = 10; // songs one person can have waiting
export const MOST_TAKES = 5;

// phase: 'idle' nobody waiting, 'call' the next singer is called up, 'play' a song is on, 'clap' it just ended.
export const createLine = () => ({ phase: 'idle', now: null, waiting: [], turns: {}, count: 0, nextId: 1, claps: 0, paused: false });

const clean = (text, most) => String(text == null ? '' : text).replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, most);

// Phones are people's own, so check what they send. Returns what happened: 'added', 'many' or null.
export function add(line, singer, asked) {
  const takes = (Array.isArray(asked.takes) ? asked.takes : []).filter((id) => /^[\w-]{11}$/.test(id)).slice(0, MOST_TAKES);
  const song = clean(asked.song, 90), artist = clean(asked.artist, 60);
  if (!takes.length || !song) return null;
  if (line.waiting.filter((e) => e.singer === singer).length >= MOST_EACH) return 'many';
  line.waiting.push({ id: line.nextId++, singer, song, artist, takes, take: 0 });
  if (line.phase === 'idle') callNext(line);
  return 'added';
}

// Everyone gets a turn before anyone gets another: first whoever sang longest ago (or never), then
// whoever asked first. Each person's own songs stay in the order they added them.
export function upcoming(line) {
  const left = line.waiting.slice(), turns = Object.assign({}, line.turns), order = [];
  let count = line.count;
  while (left.length) {
    let best = left[0];
    for (const e of left) if ((turns[e.singer] || 0) < (turns[best.singer] || 0)) best = e;
    order.push(best);
    left.splice(left.indexOf(best), 1);
    turns[best.singer] = ++count;
  }
  return order;
}

export function callNext(line) {
  const next = upcoming(line)[0] || null;
  line.now = next;
  line.paused = false;
  line.phase = next ? 'call' : 'idle';
  if (!next) return;
  line.waiting.splice(line.waiting.indexOf(next), 1);
  line.before = line.turns[next.singer] || 0;
  line.turns[next.singer] = ++line.count;
}
// Their song couldn't play at all, so it doesn't count as their turn.
export function passOver(line) {
  line.turns[line.now.singer] = line.before;
  callNext(line);
}

export function start(line) {
  if (line.phase !== 'call') return false;
  line.phase = 'play';
  return true;
}
export function ended(line) {
  if (line.phase !== 'play') return false;
  line.phase = 'clap';
  line.claps = 0;
  line.paused = false;
  return true;
}
// This video can't play here. Moves to another version of the song, or says there isn't one.
export function refused(line) {
  if (!line.now) return false;
  if (line.now.take + 1 >= line.now.takes.length) return false;
  line.now.take++;
  return true;
}
export const video = (line) => line.now.takes[line.now.take];

export function remove(line, entryId) {
  line.waiting = line.waiting.filter((e) => e.id !== entryId);
}
// They've left for good.
export function dropSinger(line, singer) {
  line.waiting = line.waiting.filter((e) => e.singer !== singer);
  delete line.turns[singer];
  if (line.phase === 'call' && line.now.singer === singer) callNext(line);
}
