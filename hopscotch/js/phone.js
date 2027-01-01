// The phone: the same letters as the TV, to slide or tap words on, and the list of words you've found.
import { joinRoom } from './net.js?v=2';
import { POINTS, SHORTEST, SIDE, spell, touching } from './rules.js?v=2';
import { COLORS, square } from './art.js?v=2';

const $ = (id) => document.getElementById(id);
const VERDICTS = { found: 'Got it!', again: 'You have that one', short: 'Too short', unknown: 'Not in the word list' };

export function startPhone(code, name, page) {
  const root = $('phone');
  let state = null, lost = false, wake = null, drawnActions = '', restored = false;
  let endsAt = 0, sent = false;
  let path = [], drag = null; // the squares picked so far, and the finger that's sliding
  let said = null; // the last word sent, and what the TV made of it

  const room = joinRoom(code, name, {
    status(status) {
      if (status === 'joined') {
        lost = false;
        page.joined();
        keepAwake();
        render();
      } else if (status === 'lost') {
        lost = true;
        letGo();
        render();
      } else {
        end(status);
      }
    },
    message(msg) {
      if (msg.t === 'heard') {
        said = msg;
        navigator.vibrate?.(msg.result === 'found' ? 40 : [20, 60, 20]);
        drawTry();
        return;
      }
      if (msg.t !== 's') return;
      const before = state;
      state = msg;
      endsAt = performance.now() + msg.left;
      if (!before || before.round !== msg.round || before.phase !== msg.phase) {
        letGo();
        said = null;
        sent = false;
        if (before) navigator.vibrate?.(msg.phase === 'over' && msg.won ? [120, 80, 120, 80, 300] : [80, 60, 80]);
      }
      if (!restored) {
        restored = true;
        const color = window.party?.color;
        if (COLORS[color] && color !== msg.color) room.send({ t: 'color', color });
      }
      render();
    },
  });

  const clock = setInterval(() => { if (state) drawClock(); }, 200);

  function end(why) {
    room?.stop();
    clearInterval(clock);
    document.removeEventListener('visibilitychange', keepAwake);
    $('leave').onclick = $('end').onclick = null;
    wake?.release?.();
    drawnActions = '';
    page.ended(why);
  }

  const playing = () => state?.phase === 'play' && state.seated;
  const leaderName = () => state.leader ?? 'someone';
  const count = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;

  // ---- Drawing ----

  function render() {
    if (!state) return;
    root.style.setProperty('--mine', COLORS[state.color]);
    root.classList.toggle('lost', lost);
    root.dataset.view = playing() ? 'round' : state.phase === 'over' && state.seated ? 'tally' : 'rules';
    $('end').hidden = !(state.leads && state.phase === 'play') || lost;
    window.party?.playing(state.phase === 'play');
    drawHeader();
    drawClock();
    drawGrid();
    drawTry();
    drawWords();
    drawActions();
  }

  function drawHeader() {
    let headline, detail = '';
    const points = state.tally.reduce((sum, w) => sum + w.points, 0);
    if (lost) { headline = 'Reconnecting'; detail = 'Your words are safe.'; }
    else if (state.phase === 'lobby') {
      headline = `You’re in, ${state.name}`;
      detail = state.leads ? 'Start when everyone’s in.' : `Waiting for ${leaderName()} to start.`;
    } else if (state.phase === 'over') {
      headline = state.won ? (state.winners.length > 1 ? 'You share the win!' : 'You win!') : state.winners.length ? `${state.winners.join(' and ')} won` : 'Nobody scored';
      detail = `${state.seated ? `You got ${count(points, 'point')}. ` : ''}${state.leads ? '' : `Waiting for ${leaderName()} to start the next round.`}`;
    } else if (!state.seated) { headline = 'A round is on'; detail = 'You’re in from the next one.'; }
    $('headline').textContent = headline || '';
    $('detail').textContent = detail;
  }

  function drawClock() {
    const on = state.phase === 'play', second = Math.max(0, Math.ceil((endsAt - performance.now()) / 1000));
    $('my-clock').hidden = !on;
    $('my-clock').textContent = `${Math.floor(second / 60)}:${String(second % 60).padStart(2, '0')}`;
    $('my-clock').classList.toggle('last-ten', on && second <= 10);
  }

  const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  line.setAttribute('viewBox', `0 0 ${SIDE} ${SIDE}`);
  line.append(document.createElementNS('http://www.w3.org/2000/svg', 'polyline'));
  let tiles = [];
  function drawGrid() {
    const key = state.grid.join();
    if (!key || $('my-grid').dataset.key === key) return;
    $('my-grid').dataset.key = key;
    tiles = state.grid.map((tile, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.innerHTML = square(tile, i);
      el.setAttribute('aria-label', tile);
      // Fingers and mice are handled below. This is for a keyboard or a screen reader.
      el.addEventListener('click', (e) => { if (e.detail === 0 && canPlay()) tap(i); });
      return el;
    });
    $('my-grid').replaceChildren(...tiles, line);
    drawPath();
  }

  function drawPath() {
    tiles.forEach((el, i) => {
      el.classList.toggle('on', path.includes(i));
      el.setAttribute('aria-pressed', String(path.includes(i)));
    });
    line.firstChild.setAttribute('points', path.map((at) => `${(at % SIDE) + 0.5},${Math.floor(at / SIDE) + 0.5}`).join(' '));
  }

  function drawTry() {
    if (!playing()) return;
    const word = path.length ? spell(state.grid, path) : said ? said.word : '';
    $('word').textContent = word;
    $('verdict').textContent = path.length || !said ? (path.length || state.words.length ? '' : 'Slide over touching letters') : VERDICTS[said.result] || '';
    $('try').dataset.result = path.length || !said ? '' : said.result || '';
  }

  let drawnWords = '';
  function drawWords() {
    const key = JSON.stringify([state.round, state.phase, state.words, state.tally]);
    if (key === drawnWords) return;
    drawnWords = key;
    $('found').textContent = state.words.length ? `${count(state.words.length, 'word')} found` : 'Your words go here.';
    const li = (text, kind = '', points = '') => {
      const el = document.createElement('li');
      el.className = kind;
      el.textContent = text;
      if (points) { const i = document.createElement('i'); i.textContent = points; el.append(i); }
      return el;
    };
    $('my-words').replaceChildren(...state.words.slice().reverse().map((w) => li(w)));
    const shared = state.tally.some((w) => w.shared);
    $('tally-words').replaceChildren(...state.tally.map((w) => li(w.word, w.shared ? 'shared' : '', w.shared ? '' : String(w.points))),
      ...(state.tally.length ? [] : [li('No words this time', 'note')]), ...(shared ? [li('Crossed out: someone else found it too', 'note')] : []));
  }

  // ---- Picking letters ----

  const canPlay = () => playing() && !lost && performance.now() < endsAt;

  function letGo() { path = []; drag = null; drawPath(); }

  function send() {
    const tried = path;
    letGo();
    const word = spell(state.grid, tried);
    if (word.length < SHORTEST) said = { word, result: 'short' };
    else { said = { word }; room.send({ t: 'word', path: tried, round: state.round }); }
    render();
  }

  // Goes on to a square if it touches the last one. Going back to an earlier square undoes the ones after it.
  function step(at) {
    const seen = path.indexOf(at);
    if (seen >= 0) { if (seen === path.length - 1) return false; path = path.slice(0, seen + 1); }
    else if (!path.length || touching(path[path.length - 1], at)) path = [...path, at];
    else return false;
    navigator.vibrate?.(10);
    return true;
  }
  function tap(at) {
    if (!step(at) && path[path.length - 1] !== at) path = [at]; // too far away, so it starts a new word
    drawPath();
    drawTry();
    drawActions();
  }

  // Only the middle of a square counts while sliding, so a diagonal doesn't catch its neighbors.
  function squareAt(x, y, reach) {
    const box = $('my-grid').getBoundingClientRect(), size = box.width / SIDE;
    const c = Math.floor((x - box.left) / size), r = Math.floor((y - box.top) / size);
    if (c < 0 || r < 0 || c >= SIDE || r >= SIDE) return -1;
    return Math.hypot(x - box.left - (c + 0.5) * size, y - box.top - (r + 0.5) * size) <= size * reach ? r * SIDE + c : -1;
  }

  $('my-grid').onpointerdown = (e) => {
    if (drag || !canPlay() || (e.pointerType === 'mouse' && e.button)) return;
    const at = squareAt(e.clientX, e.clientY, 0.75);
    if (at < 0) return;
    e.preventDefault();
    $('my-grid').setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, slid: false };
    tap(at);
  };
  $('my-grid').onpointermove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    // A quick finger skips over squares between events, so look along the way too.
    const steps = Math.max(1, Math.ceil(Math.hypot(e.clientX - drag.x, e.clientY - drag.y) / 8));
    let changed = false;
    for (let i = 1; i <= steps; i++) {
      const at = squareAt(drag.x + ((e.clientX - drag.x) * i) / steps, drag.y + ((e.clientY - drag.y) * i) / steps, 0.4);
      if (at >= 0 && step(at)) changed = drag.slid = true;
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (changed) { drawPath(); drawTry(); drawActions(); }
  };
  $('my-grid').onpointerup = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { slid } = drag;
    drag = null;
    if (!slid) return; // a tap; the word goes in with Enter
    if (canPlay()) send(); else letGo();
  };
  $('my-grid').onpointercancel = (e) => { if (drag && e.pointerId === drag.id) { letGo(); render(); } };

  // ---- Buttons ----

  // They're rebuilt only when they change, so a tap never lands on one being replaced.
  function drawActions() {
    const items = [];
    const add = (label, run, kind = '', off = false) => items.push({ label, run, kind, off });
    if (lost) { /* nothing until we're back */ }
    else if (playing()) {
      add('Clear', () => { letGo(); render(); }, '', !path.length);
      add('Enter', () => { if (path.length && canPlay()) send(); }, 'main', !path.length);
    } else if (state.phase !== 'play' && state.leads) {
      add(!state.ready ? 'Loading the words' : state.phase === 'over' ? 'Next round' : 'Start', () => { if (!sent) { sent = true; room.send({ t: 'start' }); } }, 'main', !state.ready);
    }
    const key = JSON.stringify([state.phase, state.round, items]);
    if (key === drawnActions) return;
    drawnActions = key;
    $('actions').replaceChildren(...items.map(({ label, run, kind, off }) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = kind;
      el.textContent = label;
      el.disabled = off;
      el.addEventListener('click', run);
      return el;
    }));
  }

  $('points').innerHTML = `<tr><th>Letters</th>${POINTS.map(([n], i) => `<td>${n}${i === POINTS.length - 1 ? '+' : ''}</td>`).join('')}</tr><tr><th>Points</th>${POINTS.map(([, p]) => `<td>${p}</td>`).join('')}</tr>`;

  // Leaving gives up your words, and ending stops the round for everyone, so each takes a second tap.
  function sure(el, label, run) {
    let timer = null;
    el.textContent = label;
    el.onclick = () => {
      if (timer) { clearTimeout(timer); timer = null; el.textContent = label; run(); return; }
      el.textContent = 'Sure?';
      timer = setTimeout(() => { timer = null; el.textContent = label; }, 3000);
    };
  }
  sure($('leave'), 'Leave', () => { room.send({ t: 'leave' }); setTimeout(() => end('left'), 200); });
  sure($('end'), 'End round', () => room.send({ t: 'end' }));

  async function keepAwake() {
    if (document.hidden) return;
    try { wake = await navigator.wakeLock.request('screen'); } catch { /* not supported here */ }
  }
  document.addEventListener('visibilitychange', keepAwake);
}
