// The TV: runs the rounds, draws them, and tells each phone how its goat is doing.
import qrcode from '../../vendor/qrcode.mjs';
import { hostRoom, MAX_PLAYERS } from './net.js?v=3';
import { BOT_NAMES, COLORS, makeLook } from './players.js?v=3';
import { drawCabbage, drawGoose, drawHat } from './art.js?v=3';
import { createRenderer } from './render.js?v=3';
import { createSound } from './sound.js?v=3';
import { createMusic } from './music.js?v=3';
import { advance, createRound } from './sim/round.js?v=3';

const $ = (id) => document.getElementById(id);
const NAME = 'Goat Rodeo';
const BOT_SKILL = [0.75, 0.5, 0.3, 0.6];
const TARGETS = [2, 3, 5];
const AFTER_ROUND = 3.6, STEP = 1 / 60;
const BESIDE = { x: 0.4, y: 0.02, w: 0.59, h: 0.66 }, FULL_SCREEN = { x: 0, y: 0.115, w: 1, h: 0.885 }, RESULTS = { x: 0.4, y: 0.1, w: 0.59, h: 0.85 };
const refill = (el, ...children) => { el.textContent = ''; el.append(...children); };
const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const make = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text) el.textContent = text; return el; };

export function startHost() {
  const renderer = createRenderer($('view')), audio = createAudio();
  let mode = 'lobby'; // lobby -> match -> results -> match ...
  let target = 3, bots = true, last = performance.now(), owed = 0, sinceTell = 0, sinceTidy = 0;
  let herd = [], number = 0, round = null, looks = {}, over = 0, cards = {};
  const buzz = {};

  const room = hostRoom({
    code: showCode,
    trouble(on) { $('trouble').hidden = !on; },
    join(player, returning) {
      const mine = herd.find((g) => g.token === player.token);
      if (mine) { mine.look = looks[mine.slot] = player.look; dressBar(); }
      showSeats();
      if (!returning && audio) audio.sound.joined(player.slot);
    },
    leave: showSeats,
    command(player, msg) {
      if (mode === 'match' || player !== room.leader()) return;
      if (msg.t === 'target' && TARGETS.includes(msg.target)) target = msg.target;
      else if (msg.t === 'bots') bots = !!msg.on;
      else if (msg.t === 'start') { startMatch(); return; }
      showSeats();
    },
  });

  function setMode(next) { mode = next; $('screen').dataset.mode = mode; }

  // Everyone in the room, then computer goats in the empty places. People who arrive during a
  // match take over a computer goat's place at the next round. Scores stay with whoever earned them.
  function gather(fill) {
    const before = herd, taken = Array.from(room.players.values()).map((p) => p.color);
    herd = Array.from(room.players.values()).sort((a, b) => a.slot - b.slot).map((p) => ({ slot: p.slot, token: p.token, look: p.look }));
    for (let slot = 0; slot < MAX_PLAYERS && herd.length < fill; slot++) {
      if (herd.some((g) => g.slot === slot)) continue;
      const old = before.find((g) => g.slot === slot && g.bot !== undefined && !taken.includes(g.color));
      let color = old ? old.color : (slot * 2 + 4) % COLORS.length;
      while (taken.includes(color)) color = (color + 1) % COLORS.length;
      taken.push(color);
      herd.push({ slot, token: `bot${slot}`, bot: BOT_SKILL[slot], color, look: makeLook(BOT_NAMES[slot], color) });
    }
    herd.sort((a, b) => a.slot - b.slot);
    looks = {};
    for (const g of herd) {
      const old = before.find((o) => o.token === g.token);
      g.wins = old ? old.wins : 0;
      g.butts = old ? old.butts : 0;
      looks[g.slot] = g.look;
    }
  }
  const seed = () => Math.floor(Math.random() * 4294967296);

  function startMatch() {
    if (!room.players.size) return;
    herd = [];
    number = 0;
    setMode('match');
    nextRound();
  }
  function nextRound() {
    room.dropAbsent();
    if (!room.players.size) { setMode('lobby'); round = null; showSeats(); return; }
    gather(bots ? MAX_PLAYERS : 2);
    number++;
    over = 0;
    // Shuffle who gets which corner.
    const order = herd.map((g) => ({ g, key: Math.random() })).sort((a, b) => a.key - b.key).map((o) => o.g);
    round = createRound(order.map((g) => ({ slot: g.slot, bot: g.bot })), seed());
    buildBar();
  }
  function endRound() {
    for (const g of round.goats) herd.find((h) => h.slot === g.slot).butts += g.butts;
    if (round.winner) herd.find((h) => h.slot === round.winner.slot).wins++;
  }
  const champion = () => herd.find((g) => g.wins >= target);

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
      const look = room.players.has(slot) && room.players.get(slot).look, li = make('li', look ? 'in' : '', look ? look.name : 'Open');
      if (look) { li.style.setProperty('--c', look.color); li.style.setProperty('--on', look.ink); }
      return li;
    }));
    const leader = room.leader();
    setText($('lobby-hint'), leader ? `${leader.look.name} starts the game.` : `Up to ${MAX_PLAYERS} can play.`);
    setText($('next-hint'), leader ? `${leader.look.name} can start another game.` : '');
  }

  function drawIcons() {
    for (const canvas of document.querySelectorAll('#rules canvas')) {
      canvas.width = canvas.height = 160;
      const c = canvas.getContext('2d'), icon = canvas.dataset.icon;
      c.translate(80, 80);
      c.scale(150, 150);
      if (icon === 'cabbage') drawCabbage(c, 0, 0, 0.55);
      else if (icon === 'hat') drawHat(c, 0, 0.13, 0.9);
      else { c.translate(0.05, 0.1); drawGoose(c, { left: true, step: 0.6, flap: 0.8, wild: true }); }
    }
  }

  // ---- During a match ----

  function buildBar() {
    cards = {};
    refill($('bar'), ...herd.map((g) => {
      const el = make('div', 'card'), name = make('b'), wins = make('span', 'wins'), food = make('span', 'food');
      for (let i = 0; i < target; i++) wins.append(make('i'));
      for (let i = 0; i < 3; i++) food.append(make('i'));
      el.append(name, wins, food);
      cards[g.slot] = { el, name, wins, food };
      return el;
    }));
    dressBar();
  }
  function dressBar() {
    for (const g of herd) {
      const card = cards[g.slot];
      if (!card) continue;
      card.name.textContent = g.look.name;
      card.el.style.setProperty('--c', g.look.color);
      card.el.style.setProperty('--on', g.look.ink);
    }
  }
  const setClass = (el, name) => { if (el.className !== name) el.className = name; };

  function showMatch() {
    for (const h of herd) {
      const g = round.goats.find((o) => o.slot === h.slot), card = cards[h.slot];
      setClass(card.el, g.out !== null ? 'card gone' : g.hat ? 'card big' : g.food >= 3 ? 'card ready' : 'card');
      Array.from(card.wins.children).forEach((el, i) => setClass(el, i < h.wins ? 'won' : ''));
      Array.from(card.food.children).forEach((el, i) => setClass(el, i < g.food ? 'ate' : ''));
    }
    let big = '', small = '';
    if (round.phase === 'countdown') { big = `Round ${number}`; small = `First to ${target}. Starting in ${Math.max(1, Math.ceil(round.countdown))}`; }
    else if (round.phase === 'over' && over > 0.7) {
      big = round.winner ? `${looks[round.winner.slot].name} wins!` : 'Nobody wins!';
      small = round.winner ? '' : round.goats.every((g) => g.out !== null) ? 'They went out together.' : 'Time’s up.';
    } else if (round.time > 70 && round.time < 72.5) { big = 'The geese are angry!'; }
    const [b, s] = $('banner').children;
    setText(b, big);
    setText(s, small);
    setClass($('banner'), big ? 'on' : '');
    const best = round.phase === 'over' && round.winner ? looks[round.winner.slot] : null;
    $('banner').style.background = best ? best.color : '';
    $('banner').style.color = best ? best.ink : '';
  }

  function showResults() {
    setMode('results');
    const best = champion(), order = herd.slice().sort((a, b) => b.wins - a.wins || b.butts - a.butts);
    $('champion').textContent = `${best.look.name} wins!`;
    refill($('result-list'), ...order.map((g) => {
      const li = make('li'), name = make('b', '', g.look.name);
      name.style.background = g.look.color;
      name.style.color = g.look.ink;
      li.append(name, make('span', '', `${g.wins} ${g.wins === 1 ? 'round' : 'rounds'}`), make('small', '', `${g.butts} butted out`));
      return li;
    }));
    showSeats();
    if (audio) audio.sound.champion();
    number = 0;
    parade();
  }

  // Behind the lobby and the results, goats play among themselves.
  function parade() {
    if (mode === 'lobby') {
      gather(MAX_PLAYERS);
      herd.forEach((g, i) => { g.bot = BOT_SKILL[i]; });
    }
    round = createRound(herd.map((g, i) => ({ slot: g.slot, bot: BOT_SKILL[i] })), seed());
    round.phase = 'play';
    over = 0;
  }

  function playMusic() {
    if (!audio) return;
    if (mode !== 'match') audio.music.play('menu');
    else if (round.phase !== 'play') audio.music.play(null);
    else audio.music.play('chase', round.wild || round.goats.some((g) => g.hat));
  }

  // ---- Phones ----

  function noteBuzz() {
    for (const e of round.events) {
      if (e.type === 'out') buzz[e.slot] = 3;
      else if (e.type === 'dizzy' || e.type === 'hat') buzz[e.slot] = Math.max(2, buzz[e.slot] || 0);
      else if (e.type === 'bounce') for (const slot of e.slots) buzz[slot] = Math.max(1, buzz[slot] || 0);
      else if (e.type === 'eat' || e.type === 'smash') buzz[e.slot] = Math.max(1, buzz[e.slot] || 0);
    }
  }
  function tellPhones() {
    const leader = room.leader();
    for (const p of room.players.values()) {
      const msg = { t: 's', phase: mode, leader: p === leader, leaderName: leader ? leader.look.name : '', target, bots };
      const h = herd.find((o) => o.token === p.token);
      if (mode === 'match') {
        const g = h && round.goats.find((o) => o.slot === h.slot);
        if (!g) msg.phase = 'waiting';
        else {
          msg.phase = round.phase === 'countdown' ? 'countdown' : round.phase === 'over' ? 'over' : g.out !== null ? 'out' : 'play';
          Object.assign(msg, { wins: h.wins, won: round.winner === g, food: g.food, hat: g.hat > 0, dizzy: g.dizzy > 0, wild: round.wild, buzz: buzz[p.slot] || 0 });
        }
        buzz[p.slot] = 0;
      } else if (mode === 'results' && h) Object.assign(msg, { wins: h.wins, won: h === champion() });
      room.send(p.slot, msg);
    }
  }

  // ---- Loop ----

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const inputs = room.inputs();
    if (!round) parade();

    // Fixed steps, so the game plays the same on a slow TV. Once only computer goats are left, hurry up.
    const watching = mode === 'match' && round.phase === 'play' && !round.goats.some((g) => g.bot === undefined && g.out === null);
    owed += dt * (watching ? 3 : 1);
    const happened = [];
    while (owed >= STEP) {
      owed -= STEP;
      const playing = round.phase === 'play';
      advance(round, mode === 'match' ? inputs : {}, STEP);
      for (const slot in inputs) inputs[slot].press = false;
      happened.push(...round.events);
      if (mode === 'match' && playing && round.phase === 'over') endRound();
      if (round.phase === 'over') over += STEP / (watching ? 3 : 1);
    }
    round.events = happened;
    if (mode === 'match') {
      noteBuzz();
      if (audio) audio.sound.follow(round);
      showMatch();
    }
    renderer.draw(round, looks, mode === 'match' ? FULL_SCREEN : mode === 'lobby' ? BESIDE : RESULTS, dt, mode !== 'lobby' || room.players.size > 0);
    playMusic();
    if (over > AFTER_ROUND) { if (mode !== 'match') round = null; else if (champion()) showResults(); else nextRound(); }

    sinceTell += dt;
    if (sinceTell > 0.09) { sinceTell = 0; tellPhones(); }
    sinceTidy += dt;
    if (sinceTidy > 2) { sinceTidy = 0; if (mode !== 'match') { room.dropAbsent(); showSeats(); } }
    requestAnimationFrame(frame);
  }

  setMode(mode);
  document.title = NAME;
  showSeats();
  drawIcons();
  requestAnimationFrame(frame);

  // Closing this page ends the game for everyone, so check first.
  addEventListener('beforeunload', (e) => { if (mode === 'match') e.preventDefault(); });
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
