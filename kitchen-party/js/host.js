// The TV: plays the song, leads the dance, watches the players and scores them.
// Must run in the old Chrome built into Samsung TVs, back to version 69: no ?. or ??.
import qrcode from '../../vendor/qrcode.mjs';
import { hostRoom } from './net.js?v=1';
import { createTiming, follow, handsUp, placeOf, toFloor, unpack } from './body.js?v=1';
import { CARD, RATINGS, beatAt, dancerAt, judge, makeRoutine, ratingOf, starsOf, totalOf } from './moves.js?v=1';
import { TUNE } from './tune.js?v=1';
import { createRenderer } from './render.js?v=1';
import { createSound } from './song.js?v=1';
import { receiveSong } from './share.js?v=1';

const $ = (id) => document.getElementById(id);
const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
const make = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text) el.textContent = text; return el; };
const LOST = 900; // ms without seeing somebody before they count as out of view
const HOLD = 0.7; // seconds to keep both hands up
const SHORT = 95; // about how long the short version is, in seconds
const WAIT = 0.62; // seconds after a card before it's scored, for the last of the camera's pictures to arrive
const HINTS = {
  none: 'step into view', back: 'step back so it can see your knees and head', closer: 'come a bit closer',
  narrow: 'turn your phone on its side, so there’s room for your arms', left: 'step to your left', right: 'step to your right', ok: 'raise both hands',
};

export function startHost() {
  const renderer = createRenderer($('view')), sound = createSound();
  let mode = 'lobby'; // lobby -> dance -> results -> dance ...
  let since = 0, up = 0, last = performance.now(), sinceTell = 0, sinceTidy = 0, sinceSeen = 0;
  let song = TUNE, short = true, playing = null, routine = null, judged = 0, clockOff = 0, sending = null;
  const best = {}; // song name -> { name, total }

  const room = hostRoom({
    code: showCode,
    trouble(on) { $('trouble').hidden = !on; },
    join(player, returning) {
      // Someone whose phone dropped out keeps their score.
      if (!player.dance) player.dance = { fit: null, aspect: 1, past: [], seen: null, sightAt: 0, camera: 0, ratings: [], total: 0, stars: 0, rating: null, ratedAt: 0, home: 0, dancing: false };
      player.dance.timing = createTiming();
      if (!returning) sound.joined();
      showLobby();
    },
    leave() { showLobby(); },
    pose: onPose,
    command: onCommand,
  });
  const everyone = () => Array.from(room.players.values()).sort((a, b) => a.slot - b.slot);
  const visible = (p) => !!p.dance.seen && performance.now() - p.dance.sightAt < LOST;
  const dancers = () => everyone().filter((p) => p.dance.dancing);
  function setMode(next) { mode = next; since = 0; up = 0; $('screen').dataset.mode = mode; }

  const inbox = receiveSong((msg) => { const p = room.leader(); if (p) room.send(p.slot, msg); }, {
    progress(part, name) { sending = { part, name }; showSong(); },
    done(about, blob) {
      if (song.url) URL.revokeObjectURL(song.url);
      song = Object.assign({}, about, { url: URL.createObjectURL(blob) });
      sending = null;
      showSong();
    },
  });

  function onCommand(p, msg) {
    if (p !== room.leader()) return;
    if (msg.t === 'end' && mode === 'dance') { finish(); return; }
    if (mode === 'dance') return;
    if (inbox.receive(msg)) return;
    if (msg.t === 'house') { if (song.url) URL.revokeObjectURL(song.url); song = TUNE; sending = null; } else if (msg.t === 'short') short = !!msg.on; else return;
    showSong();
  }

  function onPose(p, msg) {
    const d = p.dance, now = performance.now(), at = d.timing.arrive(now, msg), body = unpack(msg.b);
    d.camera = now;
    if (Number.isFinite(msg.w) && msg.w > 0.2 && msg.w < 5 && msg.w !== d.aspect) { d.aspect = msg.w; d.fit = null; } // the phone was turned
    d.raw = body;
    if (!body) return;
    d.sightAt = now;
    if (!d.fit || !handsUp(body)) d.fit = follow(d.fit, body, mode === 'dance' ? 0.01 : 0.12);
    d.seen = toFloor(body, d.aspect, d.fit);
    if (mode !== 'dance') { d.home = (d.seen.hipL.x + d.seen.hipR.x) / 2; return; }
    if (playing && !playing.held()) d.past.push({ time: (at + clockOff) / 1000, body: d.seen });
    if (d.past.length > 900) d.past.splice(0, 300);
  }

  // ---- Lobby and results ----

  function showCode(code) {
    // In a party, new phones join at the front page. A game on its own has its own page and code.
    const here = new URL(window.party ? '../' : '.', location.href.split(/[?#]/)[0]);
    $('room-code').textContent = code;
    $('room-url').textContent = here.href.replace(/^https?:\/\//, '').replace(/\/$/, '');
    for (const [k, v] of new URLSearchParams(location.search)) here.searchParams.set(k, v);
    here.searchParams.set('code', code);
    const qr = qrcode(0, 'M');
    qr.addData(here.href);
    qr.make();
    $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }
  function showLobby() {
    const here = everyone();
    $('how-to-join').hidden = here.length > 0;
    $('how-to-stand').hidden = !here.length;
    showSong();
  }
  function showSong() {
    const words = sending ? `Getting “${sending.name}”, ${Math.round(sending.part * 100)}%` : `${song.name}${short && song.length > SHORT + 25 ? ', short version' : ''}`;
    setText($('song'), words);
    setText($('song-again'), words);
  }

  // Raise both hands to start, so nobody has to walk back to their phone.
  function waitForHands(dt) {
    const here = everyone(), on = here.filter((p) => performance.now() - p.dance.camera < 3000), lines = [];
    let all = on.length > 0 && !sending && since > 1.5;
    for (const p of here) {
      const d = p.dance, place = !on.includes(p) ? '' : placeOf(visible(p) ? d.raw : null, d.aspect, d.fit || { torso: 1, hip: 0.5 }), hands = place === 'ok' && handsUp(d.raw);
      d.hint = !place ? '' : hands ? 'Hold it there' : HINTS[place].replace(/^./, (s) => s.toUpperCase());
      lines.push(!place ? `${p.look.name}, turn on your camera` : hands ? `${p.look.name} is ready` : `${p.look.name}, ${HINTS[place]}`);
      if (place && !hands) all = false;
    }
    up = all ? up + dt : 0;
    for (const el of [$('hints'), $('hints-again')]) {
      const key = lines.join('|');
      if (el.dataset.key === key) continue;
      el.dataset.key = key;
      el.textContent = '';
      el.append(...lines.map((line, i) => { const li = make('li', '', line); li.style.background = here[i].look.color; li.style.color = here[i].look.ink; return li; }));
    }
    if (up > HOLD) start(on);
  }

  function start(on) {
    routine = makeRoutine(song, short ? SHORT : 0);
    judged = 0;
    for (const p of everyone()) Object.assign(p.dance, { dancing: on.includes(p), past: [], ratings: [], total: 0, stars: 0, rating: null });
    sound.ready();
    sinceSeen = 0;
    setMode('dance');
    playing = null;
  }

  function finish() {
    if (playing) playing.stop(1.2);
    playing = null;
    const list = dancers().sort((a, b) => b.dance.total - a.dance.total);
    setMode('results');
    if (!list.length) { setMode('lobby'); showLobby(); return; }
    const top = list[0], tie = list.length > 1 && list[1].dance.total === top.dance.total, before = best[song.name];
    setText($('verdict'), list.length === 1 ? ['Lukewarm', 'Warming up', 'Getting hot', 'Now you’re cooking', 'Piping hot', 'Smoke alarm!'][top.dance.stars] : tie ? 'Dead even!' : `${top.look.name} wins!`);
    $('scores').textContent = '';
    for (const p of list) {
      const d = p.dance, row = make('div', 'score'), counts = make('p', 'counts');
      row.style.background = p.look.color;
      row.style.color = p.look.ink;
      row.append(make('b', '', p.look.name), make('b', 'total', d.total.toLocaleString('en')));
      const stars = make('p', 'stars');
      for (let i = 0; i < 5; i++) stars.append(make('i', i < d.stars ? 'on' : '', '★'));
      stars.setAttribute('aria-label', `${d.stars} of 5 stars`);
      for (const r of RATINGS.slice().reverse()) counts.append(make('span', '', `${r.name} ${d.ratings.filter((x) => x.key === r.key).length}`));
      row.append(stars, counts);
      $('scores').append(row);
    }
    if (!before || top.dance.total > before.total) best[song.name] = { name: top.look.name, total: top.dance.total };
    setText($('best'), !before ? '' : top.dance.total > before.total ? `New best! It was ${before.total.toLocaleString('en')}, by ${before.name}.` : `The one to beat is ${before.total.toLocaleString('en')}, by ${before.name}.`);
    showSong();
    sound.done();
  }

  // ---- During a dance ----

  function dance(now, dt) {
    if (!playing) {
      banner('Get ready', 'Copy Dot as if she’s your mirror.');
      if (since < 2.4) return 0;
      playing = sound.play(song);
    }
    playing.run();
    const time = playing.time();
    if (playing.held()) { banner('Press OK on the remote', 'This screen needs a press before it can play sound.'); return time; }
    // Ties the song to the TV's clock, so bodies can be placed in it.
    const off = time * 1000 - now;
    clockOff = Math.abs(off - clockOff) > 80 ? off : clockOff + (off - clockOff) * 0.1;
    // Score each card once the last of its pictures should be in.
    while (judged < routine.cards.length) {
      const card = routine.cards[judged], end = card.beat + CARD, endTime = end < routine.beats.length ? routine.beats[end] : routine.end;
      if (time < endTime + WAIT && !(playing.ended && playing.ended())) break;
      judged++;
      if (card.scored) for (const p of dancers()) rate(p, card, now);
    }
    const seen = dancers().some(visible);
    sinceSeen = seen ? 0 : sinceSeen + dt;
    const first = routine.cards.find((c) => c.scored), beat = beatAt(routine.beats, time), left = first ? first.beat - beat : 0;
    if (!seen && sinceSeen > 1.5) banner('Where’d you go?', 'Step back into view.');
    else if (left > 0 && left <= 4) banner(String(Math.ceil(left)), '');
    else banner('', '');
    if ((time > routine.end + WAIT + 0.3 && judged >= routine.cards.length) || (playing.ended && playing.ended()) || sinceSeen > 25) finish();
    return time;
  }
  function rate(p, card, now) {
    const d = p.dance, rating = ratingOf(judge(routine, card, d.past)), stars = d.stars;
    d.ratings.push(rating);
    d.rating = rating;
    d.ratedAt = now;
    d.total = totalOf(d.ratings, routine);
    d.stars = starsOf(d.total);
    if (d.stars > stars) sound.star(); else sound.rated(rating.key);
  }
  function banner(big, small) {
    const [b, s] = $('banner').children;
    setText(b, big);
    setText(s, small);
    $('banner').hidden = !big;
  }

  // ---- Loop ----

  function tellPhones(now) {
    const leader = room.leader();
    for (const p of everyone()) {
      room.send(p.slot, { t: 's', phase: mode, hint: p.dance.hint || '', leads: p === leader, now: Math.round(now), song: song.name, own: !!song.url, short, long: song.length > SHORT + 25 });
    }
  }

  function frame() {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    since += dt;
    let time = 0;
    if (mode === 'dance') time = dance(now, dt); else waitForHands(dt);
    const on = mode === 'dance', beat = on && playing ? beatAt(routine.beats, time) : now / 520;
    const list = on ? dancers().map((p) => ({ look: p.look, body: visible(p) ? p.dance.seen : null, home: p.dance.home, total: p.dance.total, stars: p.dance.stars, rating: p.dance.rating, since: (now - p.dance.ratedAt) / 1000 })) : [];
    const heat = list.reduce((most, p) => (p.rating && p.rating.key === 'sizzling' ? Math.max(most, Math.min(1, (3 - p.since) / 0.8)) : most), 0);
    // While waiting, Dot shows the warm-up.
    const idle = { beats: [0, 1], cards: [] };
    renderer.draw({ pose: dancerAt(on && playing ? routine : idle, beat), beat, routine: on ? routine : null, players: list, song: song.name, progress: on ? time / routine.end : 0, beside: !on, heat }, dt);

    sinceTell += dt;
    if (sinceTell > 0.09) { sinceTell = 0; tellPhones(now); }
    sinceTidy += dt;
    if (sinceTidy > 0.5) { sinceTidy = 0; if (mode !== 'dance') { room.dropAbsent(); showLobby(); if (mode === 'results' && !everyone().length) setMode('lobby'); } }
    requestAnimationFrame(frame);
  }

  // On a computer, a song can come straight from this screen instead of a phone.
  $('file').addEventListener('change', async () => {
    const file = $('file').files[0];
    $('file').value = '';
    if (!file || mode === 'dance') return;
    try {
      const { readSong } = await import('./pick.js?v=1');
      const { about } = await readSong(file, (words) => setText($('song'), words));
      if (song.url) URL.revokeObjectURL(song.url);
      song = Object.assign({}, about, { phrases: about.phrases.map(([b, kind, energy]) => ({ beat: b, kind, energy })), url: URL.createObjectURL(file) });
      sending = null;
      showSong();
      setText($('file-error'), '');
    } catch (err) { setText($('file-error'), err.message); showSong(); }
  });
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !/Tizen|SMART-TV|Web0S/i.test(navigator.userAgent)) $('from-here').hidden = false;

  let muted = false;
  const toggle = () => { muted = !muted; sound.mute(muted); $('sound').textContent = muted ? 'Sound off' : 'Sound on'; };
  $('sound').addEventListener('click', toggle);
  addEventListener('keydown', (e) => { if (e.key && e.key.toLowerCase() === 'm' && !e.repeat) toggle(); });

  setMode(mode);
  document.title = 'Kitchen Party';
  showLobby();
  requestAnimationFrame(frame);

  // Closing this page ends the game, so check first.
  addEventListener('beforeunload', (e) => { if (mode === 'dance') e.preventDefault(); });
  const stayAwake = () => { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); };
  stayAwake();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) stayAwake(); });
  const page = document.documentElement;
  const full = page.requestFullscreen && page.requestFullscreen(); // older browsers return no promise
  if (full) full.catch(() => {});
}
