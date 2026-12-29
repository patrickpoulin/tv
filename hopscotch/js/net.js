// Rooms. The phones talk straight to the big screen over WebRTC. PeerJS's free
// public server introduces them using the 4-digit code; no game data passes through it.

const PREFIX = 'patrickpoulin-hopscotch-v1-';
export const NAME_LENGTH = 10;
export const QUIET = 8000; // ms of silence before a phone counts as away

// For local testing: ?broker=9000 uses a PeerServer on this computer.
function peerOptions() {
  const port = new URLSearchParams(location.search).get('broker');
  if (port && ['localhost', '127.0.0.1'].includes(location.hostname)) {
    return { host: 'localhost', port: Number(port), path: '/', secure: false };
  }
  return {};
}
const newPeer = (id) => (id ? new window.Peer(id, peerOptions()) : new window.Peer(peerOptions()));

// Only used when the game is opened on its own. In a party, the party has the code.
const randomCode = () => String(Math.floor(Math.random() * 10000)).padStart(4, '0');

export function cleanName(raw) {
  const text = String(raw == null ? '' : raw).replace(/[\p{C}\s]+/gu, ' ').trim();
  return Array.from(text).slice(0, NAME_LENGTH).join('').trim();
}

// ---- Big screen ----

// Events: code(code), trouble(isTrouble), join(player, isReturning), message(player, msg)
export function hostRoom(maxPlayers, events) {
  const players = new Map(); // id -> { id, token, name, conn, seen }
  let peer = null, retry = 1000, nextId = 1;

  function open(code) {
    peer = newPeer(PREFIX + code);
    peer.on('open', () => { retry = 1000; events.trouble(false); events.code(window.party ? window.party.code : code); });
    peer.on('connection', welcome);
    peer.on('error', (err) => {
      if (err.type === 'unavailable-id') { peer.destroy(); open(randomCode()); return; }
      console.warn('Room error:', err.type, err.message);
      if (peer.destroyed) { events.trouble(true); later(() => open(code)); }
    });
    // Losing the introduction server does not affect phones already connected.
    peer.on('disconnected', () => {
      if (peer.destroyed) return;
      events.trouble(true);
      later(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); });
    });
  }
  function later(fn) {
    setTimeout(fn, retry);
    retry = Math.min(retry * 2, 15000);
  }

  function welcome(conn) {
    let player = null;
    const receive = (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.t === 'hello' && !player) {
        // In older Chrome the first message can beat the 'open' event, and anything sent
        // before then is lost. So answer once the connection can carry it.
        if (!conn.open) { conn.on('open', () => receive(msg)); return; }
        player = seat(msg, conn);
        if (!player) {
          conn.send({ t: 'full' });
          setTimeout(() => conn.close(), 500);
        }
        return;
      }
      if (!player || player.conn !== conn) return;
      player.seen = performance.now();
      if (msg.t !== 'ping') events.message(player, msg);
    };
    conn.on('data', receive);
    conn.on('close', () => { if (player && player.conn === conn) player.conn = null; });
    conn.on('error', () => {});
  }

  function freeName(wanted, id) {
    const base = cleanName(wanted) || `Player ${id}`;
    const taken = [...players.values()].map((p) => p.name.toLowerCase());
    let name = base;
    for (let n = 2; taken.includes(name.toLowerCase()); n++) name = `${base} ${n}`;
    return name;
  }

  function seat(msg, conn) {
    const token = String(msg.token);
    // A phone that dropped out gets its own words back.
    let player = [...players.values()].find((p) => p.token === token);
    const returning = !!player;
    if (returning) {
      const old = player.conn;
      Object.assign(player, { conn, seen: performance.now() });
      if (old) old.close();
    } else {
      if (players.size >= maxPlayers) return null;
      const id = nextId++;
      player = { id, token, name: freeName(msg.name, id), conn, seen: performance.now() };
      players.set(id, player);
    }
    conn.send({ t: 'welcome', id: player.id, name: player.name });
    events.join(player, returning);
    return player;
  }

  open(randomCode());

  const isAway = (p) => !p.conn || performance.now() - p.seen > QUIET;
  return {
    players,
    isAway,
    // Whoever leads the party leads here too, however quickly each phone loaded.
    leader() {
      const here = [...players.values()].filter((p) => !isAway(p));
      return here.find((p) => window.party && window.party.leads(p.conn)) || here[0] || null;
    },
    send(player, msg) { if (player.conn && player.conn.open) player.conn.send(msg); },
    remove(player) {
      players.delete(player.id);
      const { conn } = player;
      if (conn) setTimeout(() => conn.close(), 500);
    },
  };
}

// ---- Phone ----

// Events: status('joined' | 'lost' | 'full' | 'no-room' | 'blocked' | 'offline'), message(msg)
export function joinRoom(code, name, events) {
  const token = myToken();
  let peer = null, conn = null, joined = false, over = false, heard = 0, timer = null, attempt = 0, drops = 0;

  function connect() {
    if (over) return;
    const mine = ++attempt;
    const current = () => mine === attempt && !over;
    clearTimeout(timer);
    if (peer) peer.destroy();
    let introduced = false;
    peer = newPeer();
    peer.on('open', () => {
      if (!current()) return;
      introduced = true;
      conn = peer.connect(PREFIX + code, { serialization: 'json', reliable: true });
      conn.on('open', () => { if (current()) conn.send({ t: 'hello', token, name }); });
      conn.on('data', (msg) => {
        if (!current()) return;
        heard = performance.now();
        if (msg.t === 'full') { stop(); events.status('full'); return; }
        if (msg.t === 'welcome') {
          joined = true;
          drops = 0;
          clearTimeout(timer);
          events.status('joined');
        }
        events.message(msg);
      });
      conn.on('close', () => { if (current()) lost(); });
      conn.on('error', () => {});
    });
    peer.on('error', (err) => {
      if (!current()) return;
      if (joined) { lost(); return; }
      stop();
      events.status(err.type === 'peer-unavailable' ? 'no-room' : 'offline');
    });
    timer = setTimeout(() => {
      if (!current()) return;
      if (joined) { lost(); return; }
      stop();
      events.status(introduced ? 'blocked' : 'offline');
    }, 15000);
  }

  function lost() {
    attempt++; // ignore anything still arriving from the old connection
    if (++drops > 40) { stop(); events.status('no-room'); return; } // the big screen has gone
    events.status('lost');
    clearTimeout(timer);
    timer = setTimeout(connect, drops === 1 ? 200 : 1500);
    heard = 0;
  }

  // The big screen talks every second, so silence means trouble.
  const beat = setInterval(() => {
    if (!joined || !heard) return;
    if (performance.now() - heard > 5000) lost();
    else if (conn && conn.open) conn.send({ t: 'ping' });
  }, 1000);

  function stop() {
    over = true;
    clearTimeout(timer);
    clearInterval(beat);
    if (peer) peer.destroy();
  }

  addEventListener('pagehide', () => { if (peer) peer.destroy(); });
  addEventListener('pageshow', (e) => { if (e.persisted && joined && !over) lost(); });

  connect();
  return { send(msg) { if (!over && conn && conn.open) conn.send(msg); }, stop };
}

// Kept for good on this phone, so scanning the code again picks up the same place.
function myToken() {
  const make = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    return localStorage.hopscotchToken || (localStorage.hopscotchToken = make());
  } catch {
    return make(); // storage blocked, e.g. private browsing
  }
}
