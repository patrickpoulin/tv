// Rooms. GitHub Pages can only serve files, so the phones talk straight to the
// big screen over WebRTC. PeerJS's free public server introduces them to each
// other using the 4-digit code; no game data passes through it.

import { pickColor, makeLook } from './players.js?v=3';

const PREFIX = 'patrickpoulin-tilt-kart-v1-';
export const MAX_PLAYERS = 4;
const PLAYER_GONE = 12000; // ms of silence before a lobby seat is freed

// For local testing: ?broker=9000 uses a PeerServer on this computer.
function peerOptions() {
  const port = new URLSearchParams(location.search).get('broker');
  if (port && ['localhost', '127.0.0.1'].includes(location.hostname)) {
    return { host: 'localhost', port: Number(port), path: '/', secure: false };
  }
  return {};
}

const newPeer = (id) => (id ? new window.Peer(id, peerOptions()) : new window.Peer(peerOptions()));
// 1000 to 4999. The front page sends phones to a game by the code's first digit; see landing.js.
const randomCode = () => String(1000 + Math.floor(Math.random() * 4000));

// ---- Big screen ----

// Events: code(code), trouble(isTrouble), join(player, isReturning), leave(player), command(player, name)
export function hostRoom(events) {
  const players = new Map(); // slot -> player
  let peer = null, retry = 1000;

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
          return;
        }
        conn.send({ t: 'welcome', slot: player.slot, color: player.color, name: player.look.name });
        return;
      }
      if (!player || player.conn !== conn) return;
      player.seen = performance.now();
      if (msg.t === 'i' && msg.n > player.n) {
        player.n = msg.n;
        const steer = Number(msg.s);
        player.input = {
          steer: Number.isFinite(steer) ? Math.max(-1, Math.min(1, steer)) : 0,
          gas: !!msg.g, brake: !!msg.b, drift: !!msg.d,
        };
      } else if (msg.t === 'start') {
        events.command(player, 'start');
      }
    };
    conn.on('data', receive);
    conn.on('close', () => { if (player && player.conn === conn) player.conn = null; });
    conn.on('error', () => {});
  }

  function dress(player, msg) {
    const taken = [...players.values()].filter((p) => p !== player).map((p) => p.color);
    player.color = pickColor(msg.color, taken);
    player.look = makeLook(msg.name, player.color);
  }

  function seat(msg, conn) {
    const token = String(msg.token);
    // A phone that dropped out gets its own kart back.
    const known = [...players.values()].find((p) => p.token === token);
    if (known) {
      if (known.conn) known.conn.close();
      Object.assign(known, { conn, n: 0, seen: performance.now() });
      dress(known, msg);
      events.join(known, true);
      return known;
    }
    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      if (players.has(slot)) continue;
      const player = { slot, token, conn, n: 0, seen: performance.now(), input: null };
      dress(player, msg);
      players.set(slot, player);
      events.join(player, false);
      return player;
    }
    return null;
  }

  open(randomCode());

  return {
    players,
    // Whoever leads the party leads here too, however quickly each phone loaded.
    leader() {
      const here = [...players.values()].filter((p) => p.conn).sort((a, b) => a.slot - b.slot);
      return here.find((p) => window.party && window.party.leads(p.conn)) || here[0] || null;
    },
    // Controls go neutral if a phone has gone quiet, so a kart never drives off by itself.
    inputs() {
      const now = performance.now(), out = {};
      for (const p of players.values()) if (p.conn && p.input && now - p.seen < 700) out[p.slot] = p.input;
      return out;
    },
    send(slot, msg) {
      const player = players.get(slot);
      if (player && player.conn && player.conn.open) player.conn.send(msg);
    },
    dropAbsent() {
      const now = performance.now();
      for (const p of [...players.values()]) {
        if (now - p.seen < PLAYER_GONE) continue;
        if (p.conn) p.conn.close();
        players.delete(p.slot);
        events.leave(p);
      }
    },
  };
}

// ---- Phone ----

// Events: status('connecting' | 'joined' | 'lost' | 'full' | 'no-room' | 'blocked' | 'offline'), message(msg)
// `me` is { name, color }, as chosen on the join screen.
export function joinRoom(code, me, events) {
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
      conn = peer.connect(PREFIX + code, { serialization: 'json', reliable: false });
      conn.on('open', () => { if (current()) conn.send({ t: 'hello', token, ...me }); });
      conn.on('data', (msg) => {
        if (!current()) return;
        heard = performance.now();
        if (msg.t === 'full') { stop(); events.status('full'); return; }
        if (msg.t === 'welcome') {
          joined = true;
          drops = 0;
          if (Number.isInteger(msg.color)) me = { ...me, color: msg.color }; // keep it if we reconnect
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
    if (++drops > 12) { stop(); events.status('no-room'); return; } // the big screen has gone
    events.status('lost');
    clearTimeout(timer);
    timer = setTimeout(connect, 1500);
    heard = 0;
  }

  // The big screen talks several times a second, so silence means trouble.
  const watch = setInterval(() => {
    if (joined && heard && performance.now() - heard > 4000) lost();
  }, 1000);

  function stop() {
    over = true;
    clearTimeout(timer);
    clearInterval(watch);
    if (peer) peer.destroy();
  }

  addEventListener('pagehide', () => { if (peer) peer.destroy(); });
  addEventListener('pageshow', (e) => { if (e.persisted && joined && !over) lost(); });

  events.status('connecting');
  connect();
  return { send(msg) { if (!over && conn && conn.open) conn.send(msg); }, stop };
}

function myToken() {
  const make = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    return sessionStorage.token || (sessionStorage.token = make());
  } catch {
    return make(); // storage blocked, e.g. private browsing
  }
}
