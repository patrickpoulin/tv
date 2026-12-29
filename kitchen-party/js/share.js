// Sends a song file from the phone to the TV in small pieces, over the connection they already have.
// It goes nowhere else, and the TV keeps it only while the game is open. Runs on the TV too, so no ?. or ??.

const PIECE = 9000, WINDOW = 24; // bytes in a piece (a third more as text), and pieces on their way at once
export const LARGEST = 40e6;

const toText = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); };
const toBytes = (text) => { const s = atob(text), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };

// `about` is { name, type, beats, phrases, length }. Give every 'got' message to got().
export function sendSong(send, bytes, about, { progress, done }) {
  const id = Math.floor(Math.random() * 1e9), pieces = Math.ceil(bytes.length / PIECE), waiting = new Map();
  let next = 0, arrived = 0, over = false, started = false;
  const head = Object.assign({ t: 'song', id, size: bytes.length, pieces }, about);
  function post(i) {
    waiting.set(i, performance.now());
    send({ t: 'piece', id, i, d: toText(bytes.subarray(i * PIECE, (i + 1) * PIECE)) });
  }
  const fill = () => { while (started && waiting.size < WINDOW && next < pieces) post(next++); };
  // Anything not answered for went missing, such as when the phone dropped out for a moment.
  const timer = setInterval(() => {
    const now = performance.now();
    if (!started) { send(head); return; }
    for (const [i, at] of Array.from(waiting)) if (now - at > 2500) post(i);
  }, 1000);
  function stop() { over = true; clearInterval(timer); }
  send(head);
  return {
    got(msg) {
      if (over || msg.id !== id) return;
      if (msg.i === -1) started = true;
      else if (waiting.delete(msg.i)) { arrived++; progress(arrived / pieces); }
      if (arrived === pieces) { stop(); done(); return; }
      fill();
    },
    stop,
  };
}

const numbers = (list, least, most) => Array.isArray(list) && list.length >= least && list.length <= most && list.every(Number.isFinite);
// Check what a phone says about its song before using it.
export function readAbout(msg) {
  const { beats, phrases, length } = msg;
  if (!numbers(beats, 24, 4000) || !beats.every((b, i) => !i || b > beats[i - 1]) || !(length > 0 && length < 3600)) return null;
  if (!Array.isArray(phrases) || !phrases.length || phrases.length > 300 || !phrases.every((p) => numbers(p, 3, 3) && Number.isInteger(p[0]) && p[0] >= 0 && p[0] + 8 < beats.length)) return null;
  return { name: String(msg.name || 'Your song').slice(0, 60), length, beats, phrases: phrases.map(([beat, kind, energy]) => ({ beat, kind, energy })) };
}
export const writeAbout = (name, type, found) => ({ name, type, length: found.length, beats: found.beats, phrases: found.phrases.map((p) => [p.beat, p.kind, Math.round(p.energy * 100) / 100]) });

// The TV's end. receive(msg) returns true if the message was about a song.
export function receiveSong(reply, { progress, done }) {
  let song = null;
  return {
    receive(msg) {
      if (msg.t === 'song') {
        if (!song || song.id !== msg.id) {
          const about = readAbout(msg);
          if (!about || !Number.isInteger(msg.pieces) || msg.pieces < 1 || !(msg.size <= LARGEST) || msg.pieces !== Math.ceil(msg.size / PIECE)) return true;
          song = { id: msg.id, about, type: String(msg.type || ''), pieces: new Array(msg.pieces), left: msg.pieces };
          progress(0, about.name);
        }
        reply({ t: 'got', id: msg.id, i: -1 });
        return true;
      }
      if (msg.t !== 'piece') return false;
      if (!song || msg.id !== song.id || !Number.isInteger(msg.i) || msg.i < 0 || msg.i >= song.pieces.length) return true;
      if (song.pieces[msg.i] === undefined) {
        song.pieces[msg.i] = toBytes(String(msg.d));
        song.left--;
        progress(1 - song.left / song.pieces.length, song.about.name);
        if (!song.left) { done(song.about, new Blob(song.pieces, { type: song.type })); song.pieces = song.pieces.map(() => null); }
      }
      reply({ t: 'got', id: msg.id, i: msg.i });
      return true;
    },
  };
}
