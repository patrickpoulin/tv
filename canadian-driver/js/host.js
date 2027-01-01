// The big screen: runs the race, draws it, and tells each phone how it's doing.
import qrcode from '../../vendor/qrcode.mjs';
import { hostRoom, MAX_PLAYERS } from './net.js?v=3';
import { ordinal } from './players.js?v=3';
import { createRenderer } from './render.js?v=3';
import { createSound } from './sound.js?v=3';
import { createMusic } from './music.js?v=3';
import { createTrack, RAMP } from './sim/track.js?v=3';
import { createRace, advanceRace, standings, formatTime } from './sim/race.js?v=3';

const $ = (id) => document.getElementById(id);
const RESULTS_DELAY = 2.5;
const refill = (el, ...children) => { el.textContent = ''; el.append(...children); };

export function startHost() {
  const track = createTrack();
  const renderer = createRenderer($('view'), track);
  let mode = 'lobby'; // lobby -> race -> results -> race ...
  let race = newRace([]);
  let ended = 0, sinceTell = 0, sinceTidy = 0, panes = [], pans = {}, last = performance.now();
  const bumps = {};
  const audio = createAudio();
  const drawMap = createMap($('map'), track);

  const room = hostRoom({
    code: showCode,
    trouble(on) { $('trouble').hidden = !on; },
    join(player, returning) {
      if (returning && race.looks[player.slot]) { race.looks[player.slot] = player.look; dressPanes(); }
      seatsChanged();
      if (!returning && audio) audio.sound.joined(player.slot);
    },
    leave: seatsChanged,
    command(player, name) {
      if (name === 'start' && mode !== 'race' && player === room.leader()) startRace();
    },
  });

  function seatsChanged() {
    if (mode === 'lobby') race = newRace(slots());
    showSeats();
  }
  // Looks are kept with the race, so results still make sense if someone leaves.
  function newRace(who) {
    const made = createRace(track, who);
    made.looks = {};
    for (const slot of who) made.looks[slot] = room.players.get(slot).look;
    return made;
  }
  const slots = () => [...room.players.keys()].sort();

  function startRace() {
    race = newRace(slots());
    renderer.resetCameras();
    mode = 'race';
    ended = 0;
    $('screen').dataset.mode = mode;
    layoutPanes();
  }

  function backToLobby() {
    mode = 'lobby';
    if (audio) audio.sound.quiet();
    $('screen').dataset.mode = mode;
    seatsChanged();
  }

  // ---- Lobby ----

  function showCode(code) {
    // In a party, new phones join at the front page. A game on its own has its own page and code.
    const url = new URL(window.party ? '../' : '.', location.href.split(/[?#]/)[0]);
    $('room-code').textContent = code;
    $('room-code-small').textContent = code;
    $('room-url').textContent = url.href.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const join = new URL(url);
    for (const [k, v] of new URLSearchParams(location.search)) join.searchParams.set(k, v);
    join.searchParams.set('code', code);
    const qr = qrcode(0, 'M');
    qr.addData(join.href);
    qr.make();
    $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }

  function showSeats() {
    refill($('seats'), ...Array.from({ length: MAX_PLAYERS }, (_, slot) => {
      const li = document.createElement('li');
      const look = room.players.has(slot) && room.players.get(slot).look;
      if (look) {
        li.style.setProperty('--c', look.color);
        li.style.setProperty('--ink', look.ink);
        li.className = 'in';
      }
      li.textContent = look ? look.name : 'Open';
      return li;
    }));
    const leader = room.leader();
    $('lobby-hint').textContent = leader
      ? `${leader.look.name}, press Start race on your phone. Tilt to see your wheels turn.`
      : `Up to ${MAX_PLAYERS} can play.`;
  }

  // ---- Race screen ----

  function layoutPanes() {
    const n = race.karts.length;
    const grid = n === 1 ? [[0, 0, 1, 1]]
      : n === 2 ? [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]]
        : [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]];
    panes = race.karts.map((k, i) => {
      const [x, y, w, h] = grid[i];
      const el = document.createElement('div');
      el.className = x > 0 ? 'pane on-right' : 'pane';
      el.style.cssText = `left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%`;
      el.innerHTML = '<div class="who"></div><div class="place"></div><div class="lap"></div><div class="charge"><i></i></div><div class="notice"></div>';
      const [who, place, lap, charge, notice] = el.children;
      return { slot: k.slot, x, y, w, h, el, who, place, lap, charge, notice };
    });
    // Each kart is heard from its own side of the screen.
    pans = {};
    for (const p of panes) pans[p.slot] = n === 1 ? 0 : p.x > 0 ? 0.6 : -0.6;
    refill($('panes'), ...panes.map((p) => p.el));
    $('screen').dataset.players = n;
    dressPanes();
  }

  function dressPanes() {
    for (const pane of panes) {
      if (!pane.el) continue; // the results view has no panel of its own
      pane.el.style.setProperty('--c', race.looks[pane.slot].color);
      pane.who.textContent = race.looks[pane.slot].name;
    }
  }

  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };

  function showRace() {
    const order = standings(race);
    for (const pane of panes) {
      const k = race.karts.find((kart) => kart.slot === pane.slot);
      const place = order.indexOf(k) + 1;
      setText(pane.place, race.karts.length > 1 ? ordinal(place) : formatTime(k.finishTime == null ? race.time : k.finishTime));
      setText(pane.lap, `Lap ${Math.min(Math.max(1, k.lap), race.laps)} of ${race.laps}`);
      pane.charge.dataset.level = k.driftLevel;
      pane.charge.classList.toggle('on', !!k.driftDir);
      pane.charge.firstChild.style.transform = `scaleX(${Math.min(1, k.driftCharge / 2)})`;
      let notice = '';
      const wet = k.sunk > 0;
      pane.notice.classList.toggle('oops', wet);
      if (wet) notice = 'OH SHIT!';
      else if (k.finishTime !== null) notice = 'Finished';
      else if (!(room.players.has(k.slot) && room.players.get(k.slot).conn)) notice = 'Phone disconnected';
      else if (k.wrongWay > 0.8) notice = 'Wrong way';
      setText(pane.notice, notice);
    }
    const count = race.phase === 'countdown'
      ? (race.countdown > 3 ? '' : String(Math.ceil(race.countdown)))
      : race.time < 0.9 ? 'Go' : '';
    setText($('count'), count);
    drawMap(race);
  }

  function showResults() {
    mode = 'results';
    $('screen').dataset.mode = mode;
    const order = standings(race);
    panes = [{ slot: order[0].slot, x: 0.42, y: 0, w: 0.58, h: 1 }]; // follow the winner's victory lap
    refill($('result-list'), ...order.map((k) => {
      const li = document.createElement('li');
      li.style.setProperty('--c', race.looks[k.slot].color);
      const name = document.createElement('b'), time = document.createElement('span');
      name.textContent = race.looks[k.slot].name;
      time.textContent = k.finishTime !== null ? formatTime(k.finishTime) : 'Didn’t finish';
      li.append(name, time);
      return li;
    }));
  }

  // Silence for the countdown and the finish tune; a faster beat once anyone is on the last lap.
  function playMusic() {
    if (!audio) return;
    if (mode !== 'race') audio.music.play('menu');
    else if (race.phase !== 'racing') audio.music.play(null);
    else audio.music.play('race', race.karts.some((k) => k.lap >= race.laps));
  }

  // ---- Phones ----

  function tellPhones() {
    const order = standings(race), leader = room.leader();
    for (const p of room.players.values()) {
      const k = race.karts.find((kart) => kart.slot === p.slot);
      const msg = { t: 's', leader: p === leader, leaderName: leader ? leader.look.name : '' };
      if (mode === 'lobby') msg.phase = 'lobby';
      else if (!k) msg.phase = mode === 'results' ? 'results' : 'waiting';
      else {
        const done = k.finishTime !== null;
        msg.phase = mode === 'results' ? 'results' : race.phase === 'countdown' ? 'countdown' : done ? 'done' : 'racing';
        Object.assign(msg, {
          place: order.indexOf(k) + 1,
          lap: Math.min(Math.max(1, k.lap), race.laps),
          laps: race.laps,
          time: done ? formatTime(k.finishTime) : '',
          drift: k.driftDir ? k.driftLevel + 1 : 0,
          boost: k.boost > 0,
          wet: k.sunk > 0,
          bump: Math.round(bumps[k.slot] || 0),
        });
        bumps[k.slot] = 0;
      }
      room.send(p.slot, msg);
    }
  }

  // ---- Loop ----

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const inputs = room.inputs();

    if (mode === 'lobby') {
      for (const k of race.karts) k.steer = inputs[k.slot] ? inputs[k.slot].steer : 0;
    } else {
      advanceRace(race, inputs, dt);
      for (const k of race.karts) if (k.hit > 6) bumps[k.slot] = Math.max(bumps[k.slot] || 0, k.hit);
      if (audio) audio.sound.follow(race, pans);
      if (mode === 'race') {
        showRace();
        if (race.phase === 'finished' && (ended += dt) > RESULTS_DELAY) showResults();
      }
    }
    playMusic();
    renderer.draw(race, mode, panes, dt);

    if ((sinceTell += dt) > 0.12) { sinceTell = 0; tellPhones(); }
    if ((sinceTidy += dt) > 1) {
      sinceTidy = 0;
      if (mode === 'race') {
        const anyone = [...room.players.values()].some((p) => p.conn && now - p.seen < 12000);
        if (!anyone) backToLobby();
      } else {
        room.dropAbsent();
        if (!room.players.size && mode === 'results') backToLobby();
      }
      showSeats();
    }
    requestAnimationFrame(frame);
  }

  $('screen').dataset.mode = mode;
  showSeats();
  requestAnimationFrame(frame);

  const stayAwake = () => { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); };
  stayAwake();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) stayAwake(); });
  const page = document.documentElement;
  const full = page.requestFullscreen && page.requestFullscreen(); // older browsers return no promise
  if (full) full.catch(() => {});
}

// Sound, its on/off button, and the browser's rules about when it may play.
function createAudio() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) { $('sound').hidden = true; return null; }
  const ctx = new Context();
  const sound = createSound(ctx);
  const music = createMusic(ctx, sound.output);
  const wake = () => { if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {}); };
  wake();
  // If the browser held sound back, the next click or key press lets it through.
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, wake);
  document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else wake(); });

  const button = $('sound');
  const settings = ['Sound on', 'Music off', 'Sound off'];
  let setting = 0;
  const toggle = () => {
    setting = (setting + 1) % settings.length;
    music.mute(setting > 0);
    sound.mute(setting === 2);
    button.textContent = settings[setting];
  };
  button.addEventListener('click', toggle);
  addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'm' && !e.repeat) toggle(); });
  return { sound, music };
}

function createMap(canvas, track) {
  const ctx = canvas.getContext('2d');
  const xs = track.points.map((p) => p.x), zs = track.points.map((p) => p.z);
  const minX = Math.min(...xs), minZ = Math.min(...zs);
  const pad = 26, scale = (canvas.width - pad * 2) / (Math.max(...xs) - minX);
  canvas.height = Math.ceil((Math.max(...zs) - minZ) * scale + pad * 2);
  const at = (p) => [pad + (p.x - minX) * scale, pad + (p.z - minZ) * scale];
  const path = new Path2D();
  track.points.forEach((p, i) => path[i ? 'lineTo' : 'moveTo'](...at(p)));
  path.closePath();
  const gaps = track.jumps.map((j) => [
    at(track.place(j.at + RAMP.length - 2)), at(track.place(j.at + RAMP.length + RAMP.gap + 2)),
  ]);
  return (race) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 22; ctx.strokeStyle = '#2a2433'; ctx.stroke(path);
    ctx.lineWidth = 12; ctx.strokeStyle = '#fff3dc'; ctx.stroke(path);
    for (const [from, to] of gaps) {
      ctx.beginPath(); ctx.moveTo(...from); ctx.lineTo(...to);
      ctx.lineWidth = 12; ctx.strokeStyle = '#2d9fc4'; ctx.stroke();
    }
    for (const k of race.karts) {
      ctx.beginPath();
      ctx.arc(...at(k), 13, 0, Math.PI * 2);
      ctx.fillStyle = race.looks[k.slot].color; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = '#2a2433'; ctx.stroke();
    }
  };
}
