// The TV: runs the race, draws it, and tells each phone how it's doing.
import qrcode from '../../vendor/qrcode.mjs';
import { hostRoom, MAX_PLAYERS } from './net.js?v=3';
import { BOT_NAMES, COLORS, makeLook, ordinal } from './players.js?v=3';
import { createProfile, createRenderer } from './render.js?v=3';
import { createSound } from './sound.js?v=3';
import { createMusic } from './music.js?v=3';
import { TRACKS, createTrack } from './sim/track.js?v=3';
import { advanceRace, createRace, formatTime, standings, warmUp } from './sim/race.js?v=3';

const $ = (id) => document.getElementById(id);
const RESULTS_DELAY = 3;
const BOT_SKILL = [0.8, 0.45, 0.1];
const NAME = 'Mud Season';
const refill = (el, ...children) => { el.textContent = ''; el.append(...children); };
const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };

export function startHost() {
  const renderer = createRenderer($('view')), drawProfile = createProfile($('profile'));
  let mode = 'lobby'; // lobby -> race -> results -> race ...
  let track = createTrack(0), bots = true;
  let race = null, sinceTell = 0, sinceTidy = 0, panes = [], last = performance.now();
  const bumps = {};
  const audio = createAudio();

  const room = hostRoom({
    code: showCode,
    trouble(on) { $('trouble').hidden = !on; },
    join(player, returning) {
      if (returning && race.looks[player.slot]) { race.looks[player.slot] = player.look; dressPanes(); }
      seatsChanged();
      if (!returning && audio) audio.sound.joined(player.slot);
    },
    leave: seatsChanged,
    command(player, msg) {
      if (mode === 'race' || player !== room.leader()) return;
      if (msg.t === 'track' && TRACKS[msg.track]) track = createTrack(msg.track);
      else if (msg.t === 'bots') bots = !!msg.on;
      else if (msg.t === 'start') { startRace(); return; }
      seatsChanged();
    },
  });
  race = lineUp();

  function seatsChanged() {
    if (mode === 'lobby') race = lineUp();
    showSeats();
  }

  // Looks are kept with the race, so results still make sense if someone leaves.
  function lineUp() {
    const slots = Array.from(room.players.keys()).sort(), looks = {}, taken = [];
    for (const s of slots) { looks[s] = room.players.get(s).look; taken.push(room.players.get(s).color); }
    const riders = slots.map((slot) => ({ slot }));
    if (bots && slots.length) {
      for (let i = 0; riders.length < MAX_PLAYERS; i++) {
        const color = COLORS.findIndex((_, c) => !taken.includes((c + 3) % COLORS.length));
        const free = (color + 3) % COLORS.length;
        taken.push(free);
        looks[10 + i] = makeLook(BOT_NAMES[i], free);
        riders.push({ slot: 10 + i, bot: BOT_SKILL[i] });
      }
    }
    const made = createRace(track, riders);
    made.looks = looks;
    return made;
  }

  function setMode(next) { mode = next; $('screen').dataset.mode = mode; }

  function startRace() {
    if (!room.players.size) return;
    race = lineUp();
    renderer.resetCameras();
    setMode('race');
    layoutPanes();
  }

  function backToLobby() {
    if (audio) audio.sound.quiet();
    renderer.resetCameras();
    setMode('lobby');
    seatsChanged();
  }

  // ---- Lobby ----

  function showCode(code) {
    // In a party, new phones join at the front page. A game on its own has its own page and code.
    const here = new URL(window.party ? '../' : '.', location.href.split(/[?#]/)[0]);
    $('room-code').textContent = code;
    $('room-code-small').textContent = code;
    $('room-url').textContent = here.href.replace(/^https?:\/\//, '').replace(/\/$/, '');
    for (const [k, v] of new URLSearchParams(location.search)) here.searchParams.set(k, v);
    here.searchParams.set('code', code);
    const qr = qrcode(0, 'M');
    qr.addData(here.href);
    qr.make();
    $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }

  function showSeats() {
    refill($('seats'), ...Array.from({ length: MAX_PLAYERS }, (_, slot) => {
      const li = document.createElement('li');
      const look = room.players.has(slot) && room.players.get(slot).look;
      if (look) { li.style.setProperty('--c', look.color); li.style.setProperty('--on', look.ink); li.className = 'in'; }
      li.textContent = look ? look.name : 'Open';
      return li;
    }));
    const leader = room.leader();
    $('lobby-hint').textContent = leader
      ? `${leader.look.name} picks the track and starts. Lean back on your phone to lift your front wheel.`
      : `Up to ${MAX_PLAYERS} can ride.`;
    $('track-name').textContent = track.name;
    const now = leader ? `${leader.look.name} can start the next race.` : '';
    setText($('next-hint'), now);
  }

  // ---- Race screen ----

  function layoutPanes() {
    const people = race.bikes.filter((b) => b.bot === undefined), n = people.length;
    panes = people.map((b, i) => {
      const el = document.createElement('div');
      el.className = 'pane';
      el.style.cssText = `top:${(i * 100) / n}%;height:${100 / n}%`;
      el.innerHTML = '<div class="place"></div><div class="info"><div class="who"></div><div class="heat"><i></i><b>Heat</b></div><div class="lap"></div></div><div class="notice"></div>';
      const [place, info, notice] = el.children, [who, heat, lap] = info.children;
      return { slot: b.slot, x: 0, y: i / n, w: 1, h: 1 / n, el, place, who, heat, lap, notice, say: '', until: 0 };
    });
    refill($('panes'), ...panes.map((p) => p.el));
    $('screen').dataset.players = n;
    dressPanes();
  }

  function dressPanes() {
    for (const pane of panes) {
      if (!pane.el) continue; // the results view has no panel of its own
      pane.el.style.setProperty('--c', race.looks[pane.slot].color);
      pane.el.style.setProperty('--on', race.looks[pane.slot].ink);
      pane.who.textContent = race.looks[pane.slot].name;
    }
  }

  const lapOf = (b) => track.laps.filter((x) => b.x >= x).length || 1;

  function shout(pane, e) {
    const text = e.type === 'land' ? (e.flips ? `${e.flips > 1 ? 'Double ' : ''}${e.back ? 'Backflip!' : 'Front flip!'}` : e.clean ? 'Clean!' : '')
      : e.type === 'log' ? 'Front wheel up!' : e.type === 'bump' ? 'Bump!' : '';
    if (text) { pane.say = text; pane.until = race.time + (e.flips ? 1.8 : 0.9); }
  }

  function showRace() {
    const order = standings(race);
    for (const pane of panes) {
      const b = race.bikes.find((k) => k.slot === pane.slot);
      for (const e of b.events) shout(pane, e);
      setText(pane.place, race.bikes.length > 1 ? ordinal(order.indexOf(b) + 1) : formatTime(b.finishTime === null ? race.time : b.finishTime));
      setText(pane.lap, b.finishTime === null ? `Lap ${lapOf(b)} of ${track.laps.length}` : formatTime(b.finishTime));
      pane.heat.firstChild.style.transform = `scaleX(${b.heat})`;
      pane.heat.className = b.stalled ? 'heat stalled' : b.heat > 0.7 ? 'heat high' : 'heat';
      const player = room.players.get(pane.slot);
      let text = race.time < pane.until ? pane.say : '', big = false;
      if (b.finishTime !== null) text = 'Finished!';
      else if (!(player && player.conn)) text = 'Phone disconnected';
      else if (b.down) { text = b.downFor < 0.7 ? 'Wipeout!' : 'Tap Gas to get up!'; big = true; } else if (b.stalled) text = 'Too hot!';
      pane.notice.className = big ? 'notice big' : 'notice';
      setText(pane.notice, text);
    }
    setText($('count'), race.phase === 'countdown' ? (race.countdown > 3 ? '' : String(Math.ceil(race.countdown))) : race.time < 0.8 ? 'Go!' : '');
    drawProfile(race, race.looks);
  }

  function showResults() {
    setMode('results');
    renderer.resetCameras();
    panes = [{ slot: standings(race)[0].slot, x: 0.42, y: 0, w: 0.58, h: 1 }];
    listResults();
    showSeats();
  }
  // Stragglers' times fill in as they cross the line behind the results.
  function listResults() {
    const order = standings(race), key = JSON.stringify(order.map((b) => [b.slot, b.finishTime]));
    if ($('result-list').dataset.key === key) return;
    $('result-list').dataset.key = key;
    refill($('result-list'), ...order.map((b) => {
      const li = document.createElement('li'), name = document.createElement('b'), time = document.createElement('span');
      const look = race.looks[b.slot];
      name.style.background = look.color;
      name.style.color = look.ink;
      name.textContent = look.name;
      time.textContent = b.finishTime !== null ? formatTime(b.finishTime) : 'Still out there';
      li.append(name, time);
      return li;
    }));
  }

  // Quiet for the countdown and the finish tune; a faster beat once anyone is on the last lap.
  function playMusic() {
    if (!audio) return;
    if (mode !== 'race') audio.music.play('menu');
    else if (race.phase !== 'racing') audio.music.play(null);
    else audio.music.play('race', race.bikes.some((b) => lapOf(b) >= track.laps.length));
  }

  // ---- Phones ----

  function tellPhones() {
    const order = standings(race), leader = room.leader();
    for (const p of room.players.values()) {
      const b = race.bikes.find((k) => k.slot === p.slot);
      const msg = { t: 's', leader: p === leader, leaderName: leader ? leader.look.name : '', track: track.index, bots };
      if (mode === 'lobby') msg.phase = 'lobby';
      else if (!b) msg.phase = mode === 'results' ? 'results' : 'waiting';
      else {
        const done = b.finishTime !== null;
        msg.phase = mode === 'results' ? 'results' : race.phase === 'countdown' ? 'countdown' : done ? 'done' : 'racing';
        Object.assign(msg, {
          place: order.indexOf(b) + 1, lap: lapOf(b), laps: track.laps.length, time: done ? formatTime(b.finishTime) : '',
          heat: +b.heat.toFixed(2), hot: b.stalled > 0, down: b.down > 0, bump: Math.round(bumps[b.slot] || 0),
        });
        bumps[b.slot] = 0;
      }
      room.send(p.slot, msg);
    }
  }

  // ---- Loop ----

  const LOBBY = [{ slot: 0, x: 0.42, y: 0, w: 0.58, h: 1 }];
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const inputs = room.inputs();
    if (mode === 'lobby') {
      race.time += dt;
      for (const b of race.bikes) warmUp(b, track, inputs[b.slot] || {}, dt);
      const shown = race.bikes.length ? race : idle(dt);
      renderer.draw(shown, shown.looks, LOBBY.map((p) => Object.assign({}, p, { slot: shown.bikes[0].slot })), dt, { tall: 11.5, still: 0.36, base: 0.72, names: false });
    } else {
      advanceRace(race, inputs, dt);
      for (const b of race.bikes) for (const e of b.events) bumps[b.slot] = Math.max(bumps[b.slot] || 0, { land: Math.min(20, e.impact), crash: 30, log: 25, bump: 12, hot: 20 }[e.type] || 0);
      if (audio) audio.sound.follow(race);
      if (mode === 'race') {
        showRace();
        if (race.phase === 'finished' && race.over > RESULTS_DELAY) showResults();
      } else listResults();
      renderer.draw(race, race.looks, panes, dt, mode === 'results' ? { tall: 13, base: 0.74 } : {});
    }
    playMusic();

    if ((sinceTell += dt) > 0.1) { sinceTell = 0; tellPhones(); }
    if ((sinceTidy += dt) > 1) {
      sinceTidy = 0;
      if (mode === 'race') {
        const anyone = Array.from(room.players.values()).some((p) => p.conn && now - p.seen < 12000);
        if (!anyone) backToLobby();
      } else {
        room.dropAbsent();
        if (!room.players.size && mode === 'results') backToLobby();
      }
      showSeats();
    }
    requestAnimationFrame(frame);
  }

  // Before anyone joins, a lone rider pulls wheelies on the start line.
  let demo = null;
  function idle(dt) {
    if (!demo) { demo = createRace(track, [{ slot: 0, bot: 1 }]); demo.looks = { 0: makeLook('Moose', 0) }; }
    demo.time += dt;
    warmUp(demo.bikes[0], track, { lean: Math.max(0, Math.sin(demo.time * 1.4)), gas: true }, dt);
    return demo;
  }

  setMode(mode);
  document.title = NAME;
  showSeats();
  requestAnimationFrame(frame);

  // Closing this page ends the race for everyone, so check first.
  addEventListener('beforeunload', (e) => { if (mode === 'race') e.preventDefault(); });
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
  const ctx = new Context(), sound = createSound(ctx), music = createMusic(ctx, sound.output);
  const wake = () => { if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {}); };
  wake();
  // If the browser held sound back, the next click or key press lets it through.
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, wake);
  document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else wake(); });

  const button = $('sound'), settings = ['Sound on', 'Music off', 'Sound off'];
  let setting = 0;
  const toggle = () => {
    setting = (setting + 1) % settings.length;
    music.mute(setting > 0);
    sound.mute(setting === 2);
    button.textContent = settings[setting];
  };
  button.addEventListener('click', toggle);
  addEventListener('keydown', (e) => { if (e.key && e.key.toLowerCase() === 'm' && !e.repeat) toggle(); });
  return { sound, music };
}
