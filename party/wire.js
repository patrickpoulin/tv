// Games run in a frame inside the party page. Each game still thinks it opens its own PeerJS
// room, but the `Peer` it gets here sends everything over the connection the party already has.
// So nobody joins twice, and switching games needs no new connections.
// Runs on old TVs too: no ?. or ??.

function emitter() {
  const all = {};
  return {
    on(type, fn) { (all[type] = all[type] || []).push(fn); return this; },
    emit(type, arg) { (all[type] || []).slice().forEach((fn) => fn(arg)); },
  };
}

function channel(post, id, fast) {
  return Object.assign(emitter(), {
    open: false,
    send(m) { if (this.open) post({ p: 'data', c: id, m }, fast); },
    close() { if (this.shut(true)) post({ p: 'close', c: id }); },
    // Marks it closed without telling the other end, which already knows or has gone.
    shut(quiet) {
      if (this.over) return false;
      this.over = true;
      this.open = false;
      if (!quiet) this.emit('close');
      return true;
    },
  });
}

// The TV's side. post(player, msg, fast) sends to one phone.
export function tvWire(post, onReady) {
  let game = null, peer = null, conns = new Map(); // `${player.id}:${c}` -> channel

  // Called with `new`, but hands back its own object.
  function Peer(id) {
    const p = Object.assign(emitter(), { destroyed: false, disconnected: false, reconnect() {}, destroy() { this.destroyed = true; if (peer === this) peer = null; } });
    setTimeout(() => {
      if (p.destroyed) return;
      peer = p;
      p.emit('open', id);
      onReady();
    });
    return p;
  }

  return {
    Peer,
    start(n) { this.stop(); game = n; },
    stop() { game = peer = null; conns = new Map(); },
    drop(player) {
      for (const [key, conn] of Array.from(conns)) if (key.startsWith(`${player.id}:`)) { conns.delete(key); conn.shut(); }
    },
    receive(player, msg) {
      if (msg.g !== game || !peer) { if (msg.p === 'open') post(player, { p: 'close', g: msg.g, c: msg.c }); return; }
      const key = `${player.id}:${msg.c}`, conn = conns.get(key);
      if (msg.p === 'open' && !conn) {
        const g = game, made = channel((m, fast) => post(player, Object.assign({ g }, m), fast), msg.c, !!msg.fast);
        made.player = player;
        conns.set(key, made);
        peer.emit('connection', made);
        made.open = true;
        post(player, { p: 'opened', g, c: msg.c });
        made.emit('open');
      } else if (msg.p === 'data' && conn) conn.emit('data', msg.m);
      else if (msg.p === 'close' && conn) { conns.delete(key); conn.shut(); }
    },
  };
}

// The phone's side. post(msg, fast) sends to the TV.
export function phoneWire(post) {
  let game = null, linked = true, count = Date.now(), conns = new Map(), waiting = [];

  function Peer() {
    const mine = [];
    const p = Object.assign(emitter(), {
      destroyed: false, disconnected: false, reconnect() {},
      connect(id, options) {
        const c = ++count, g = game, fast = !!options && options.reliable === false;
        const conn = channel((m, quick) => post(Object.assign({ g }, m), quick), c, fast);
        conns.set(c, conn);
        mine.push(conn);
        post({ p: 'open', g, c, fast });
        return conn;
      },
      destroy() {
        this.destroyed = true;
        mine.forEach((conn) => conn.close());
      },
    });
    setTimeout(() => { if (linked) p.emit('open'); else waiting.push(p); });
    return p;
  }

  return {
    Peer,
    start(n) { this.stop(); game = n; },
    stop() { game = null; conns = new Map(); waiting = []; },
    // The party's own connection came or went.
    link(on) {
      linked = on;
      if (on) waiting.splice(0).forEach((p) => { if (!p.destroyed) p.emit('open'); });
      else { const old = conns; conns = new Map(); old.forEach((conn) => conn.shut()); }
    },
    receive(msg) {
      const conn = msg.g === game && conns.get(msg.c);
      if (!conn) return;
      if (msg.p === 'opened') { conn.open = true; conn.emit('open'); }
      if (msg.p === 'data') conn.emit('data', msg.m);
      if (msg.p === 'close') { conns.delete(msg.c); conn.shut(); }
    },
  };
}
