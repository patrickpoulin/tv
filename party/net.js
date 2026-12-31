// The party's room. Phones talk straight to the TV over WebRTC. PeerJS's free public server
// introduces them using the 4-digit code; nothing about the party or its games passes through it.
// The TV loads this, so no ?. or ??.

const PREFIX = 'patrickpoulin-party-v1-';
export const NAME_LENGTH = 10;
const QUIET = 8000; // ms of silence before a phone counts as away

// For local testing: ?broker=9000 uses a PeerServer on this computer.
// ?relay=9001 does the same for the relay helper.
const params = new URLSearchParams(location.search);
const local = (name) => (['localhost', '127.0.0.1'].includes(location.hostname) ? Number(params.get(name)) : 0);
function peerOptions() {
  const port = local('broker'), options = { config: ice };
  return port ? Object.assign(options, { host: 'localhost', port, path: '/', secure: false }) : options;
}

// Where to get a login for the relay, which passes messages along when a phone and the TV can't
// connect directly. See relay/ and the README. Empty means there's no relay.
const RELAY = local('relay') ? `http://localhost:${local('relay')}/` : 'https://annie-games-relay.loucheproductions.workers.dev/';
// Every new connection reads this, so changing it is enough.
const ice = Object.assign({}, window.peerjs && window.peerjs.util.defaultConfig);
let relayAt = -Infinity;

// Resolves once the login is in place, or after a few seconds without one. Never fails.
function getRelay() {
  if (!RELAY || performance.now() - relayAt < 6 * 3600000) return Promise.resolve();
  const answer = fetch(RELAY).then((res) => {
    if (!res.ok) throw new Error(`status ${res.status}`);
    return res.json();
  }).then((got) => {
    ice.iceServers = got.iceServers;
    relayAt = performance.now();
  }).catch((err) => console.warn('No relay:', err.message));
  return Promise.race([answer, new Promise((resolve) => setTimeout(resolve, 4000))]);
}
const newPeer = (id) => (id ? new window.Peer(id, peerOptions()) : new window.Peer(peerOptions()));
const randomCode = () => String(Math.floor(Math.random() * 10000)).padStart(4, '0');

export function cleanName(raw) {
  const text = String(raw == null ? '' : raw).replace(/[\p{C}\s]+/gu, ' ').trim();
  return Array.from(text).slice(0, NAME_LENGTH).join('').trim();
}

// A second lane on the same connection for the racing games, where a late message shouldn't
// hold up the ones behind it. Both ends must make it before they connect.
function fastLane(conn, receive) {
  try {
    const lane = conn.peerConnection.createDataChannel('fast', { negotiated: true, id: 500, ordered: false });
    lane.onmessage = (event) => receive(JSON.parse(event.data));
    conn.fast = lane;
  } catch (err) { console.warn('No fast lane:', err); }
}
function post(conn, msg, fast) {
  if (!conn || !conn.open) return;
  if (fast && conn.fast && conn.fast.readyState === 'open') conn.fast.send(JSON.stringify(msg));
  else conn.send(msg);
}

// ---- TV ----

// Events: code(code), trouble(isTrouble), join(player, isReturning), gone(player), message(player, msg)
// `oldCode` is the code this TV had before a refresh, so the phones find it again.
export function hostParty(maxPlayers, oldCode, events) {
  const players = new Map(); // id -> { id, token, name, wanted, conn, seen }
  let peer = null, retry = 1000, nextId = 1, patience = oldCode ? 6 : 0;

  function open(code) {
    peer = newPeer(PREFIX + code);
    peer.on('open', () => { retry = 1000; patience = 0; events.trouble(false); events.code(code); });
    peer.on('connection', welcome);
    peer.on('error', (err) => {
      if (err.type === 'unavailable-id') {
        peer.destroy();
        // After a refresh the old code can take a few seconds to come free.
        if (patience > 0) { patience--; setTimeout(() => open(code), 1500); } else open(randomCode());
        return;
      }
      console.warn('Party error:', err.type, err.message);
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
    fastLane(conn, receive);
    conn.on('data', receive);
    conn.on('close', () => { if (player && player.conn === conn) { player.conn = null; events.gone(player); } });
    conn.on('error', () => {});
  }

  function freeName(wanted, player) {
    const base = cleanName(wanted) || `Player ${player.id}`;
    const taken = Array.from(players.values()).filter((p) => p !== player).map((p) => p.name.toLowerCase());
    let name = base;
    for (let n = 2; taken.includes(name.toLowerCase()); n++) name = `${Array.from(base).slice(0, NAME_LENGTH - 2).join('').trim()} ${n}`;
    return name;
  }

  function seat(msg, conn) {
    const token = String(msg.token);
    let player = Array.from(players.values()).find((p) => p.token === token);
    const returning = !!player;
    if (!returning) {
      if (players.size >= maxPlayers) return null;
      player = { id: nextId++, token, name: '', conn: null, seen: 0 };
    }
    const old = player.conn;
    Object.assign(player, { conn, seen: performance.now(), name: freeName(msg.name, player), wanted: msg.color });
    players.set(player.id, player);
    if (old) { events.gone(player); old.close(); }
    conn.send({ t: 'welcome', id: player.id });
    events.join(player, returning);
    return player;
  }

  getRelay(); // the code needn't wait for it
  setInterval(getRelay, 600000); // the login runs out after a day; this only asks when it's getting old
  open(oldCode || randomCode());
  addEventListener('pagehide', () => peer.destroy()); // frees the code straight away
  // Coming back with the browser's Back button would show a party that no longer exists.
  addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

  const isAway = (p) => !p.conn || performance.now() - p.seen > QUIET;
  return {
    players,
    isAway,
    leader: () => Array.from(players.values()).find((p) => !isAway(p)) || null,
    send(player, msg, fast) { post(player.conn, msg, fast); },
    remove(player) {
      players.delete(player.id);
      const { conn } = player;
      if (conn) setTimeout(() => conn.close(), 500);
    },
  };
}

// ---- Phone ----

const TRIES = [15000, 20000]; // ms allowed for each go at joining; a slow TV can miss the first

// Events: status('joined' | 'lost' | 'full' | 'no-room' | 'silent' | 'blocked' | 'offline'), message(msg)
// 'silent': the TV never answered. 'blocked': it answered, but no direct connection could be made.
export function joinParty(code, me, events) {
  const token = myToken();
  let peer = null, conn = null, joined = false, over = false, heard = 0, timer = null, attempt = 0, drops = 0, tries = 0, answered = false;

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
      const link = conn = peer.connect(PREFIX + code, { serialization: 'json', reliable: true });
      const receive = (msg) => {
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
      };
      fastLane(conn, receive);
      const pc = link.peerConnection;
      if (pc) pc.addEventListener('signalingstatechange', () => { if (current() && pc.remoteDescription) answered = true; });
      conn.on('open', () => { if (current()) conn.send(Object.assign({ t: 'hello', token }, me)); });
      conn.on('data', receive);
      conn.on('close', () => { if (current()) failed(true); });
      conn.on('error', () => {});
    });
    peer.on('error', (err) => {
      if (!current()) return;
      if (joined) { lost(); return; }
      stop();
      events.status(err.type === 'peer-unavailable' ? 'no-room' : 'offline');
    });
    timer = setTimeout(() => { if (current()) failed(introduced); }, TRIES[Math.min(tries, TRIES.length - 1)]);
  }

  // This go didn't get through. Before the first welcome there are only a few; after it, lost() keeps trying.
  function failed(introduced) {
    if (joined) { lost(); return; }
    if (introduced && ++tries < TRIES.length) { connect(); return; }
    stop();
    events.status(!introduced ? 'offline' : answered ? 'blocked' : 'silent');
  }

  function lost() {
    attempt++; // ignore anything still arriving from the old connection
    if (++drops > 40) { stop(); events.status('no-room'); return; } // the TV has gone
    events.status('lost');
    clearTimeout(timer);
    timer = setTimeout(connect, drops === 1 ? 200 : 1500);
    heard = 0;
  }

  // The TV talks every second, so silence means trouble.
  const beat = setInterval(() => {
    if (!joined || !heard) return;
    if (performance.now() - heard > 5000) lost();
    else post(conn, { t: 'ping' });
  }, 1000);

  function stop() {
    over = true;
    clearTimeout(timer);
    clearInterval(beat);
    if (peer) peer.destroy();
  }

  addEventListener('pagehide', () => { if (peer) peer.destroy(); });
  addEventListener('pageshow', (e) => { if (e.persisted && joined && !over) lost(); });

  getRelay().then(connect);
  return { send(msg, fast) { if (!over) post(conn, msg, fast); }, stop };
}

// Kept for good on this phone, so scanning the code again gets the same place back.
function myToken() {
  const make = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    return localStorage.partyToken || (localStorage.partyToken = make());
  } catch (err) {
    return make(); // storage blocked, e.g. private browsing
  }
}
