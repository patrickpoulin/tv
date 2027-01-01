// The phone: your card, and a button to shout with.
import { joinRoom } from './net.js?v=4';
import { FREE, PATTERNS, letterOf } from './rules.js?v=4';
import { INKS, ball, heading, patternIcon, square } from './art.js?v=4';

const $ = (id) => document.getElementById(id);
const LEVELS = [['beginner', 'Beginner'], ['advanced', 'Advanced']];
const PACES = [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']];

export function startPhone(code, name, page) {
  const root = $('phone');
  let state = null, lost = false, leaving = false, wake = null, drawnCard = '', drawnActions = '';
  let pattern = 'line', pace = 'normal', level = 'beginner', restored = false;
  let tapped = new Set(); // squares marked here that the TV hasn't confirmed yet

  const room = joinRoom(code, name, {
    status(status) {
      if (status === 'joined') {
        lost = false;
        page.joined();
        keepAwake();
        render();
      } else if (status === 'lost') {
        lost = true;
        tapped.clear();
        render();
      } else {
        end(status);
      }
    },
    message(msg) {
      if (msg.t !== 's') return;
      if (state && (state.round !== msg.round || state.phase !== msg.phase)) tapped.clear();
      if (msg.phase === 'over' && state?.phase !== 'over' && msg.won.length) navigator.vibrate?.([120, 80, 120, 80, 300]);
      state = msg;
      for (const cell of state.marks) tapped.delete(cell);
      if (!restored) {
        restored = true;
        const ink = load('bingoInk');
        if (INKS[ink] && Number(ink) !== state.ink) room.send({ t: 'ink', ink: Number(ink) });
      }
      render();
    },
  });

  function end(why) {
    room?.stop();
    removeEventListener('resize', layout);
    document.removeEventListener('visibilitychange', keepAwake);
    $('leave').onclick = null;
    wake?.release?.();
    drawnCard = drawnActions = '';
    page.ended(why);
  }

  const load = (key) => { try { return localStorage[key]; } catch { return undefined; } };
  const save = (key, value) => { try { localStorage[key] = value; } catch { /* storage blocked */ } };
  const running = () => state.phase === 'play' || state.phase === 'check';
  const isMarked = (cell) => state.marks.includes(cell) || tapped.has(cell);
  const toGo = () => Math.min(...PATTERNS[state.pattern].ways.map((way) => way.filter((cell) => !isMarked(cell)).length));
  const leaderName = () => state.leader ?? 'someone';

  // ---- Drawing ----

  function render() {
    if (!state) return;
    root.style.setProperty('--ink-color', INKS[state.ink].color);
    root.classList.toggle('lost', lost);
    root.dataset.phase = state.phase;
    window.party?.playing(running());
    drawHeader();
    drawCard();
    drawActions();
  }

  function drawHeader() {
    const { called, phase } = state, n = called[called.length - 1];
    const ballHtml = running() && n ? ball(n) : running() ? patternIcon(state.pattern) : '';
    if ($('last-ball').dataset.n !== ballHtml) { $('last-ball').dataset.n = ballHtml; $('last-ball').innerHTML = ballHtml; }
    let headline, detail;
    if (lost) { headline = 'Reconnecting'; detail = 'Your card is safe.'; }
    else if (phase === 'lobby') {
      headline = `You’re in, ${state.name}`;
      detail = state.leads ? 'This is your card. Start when everyone’s in.' : `This is your card. Waiting for ${leaderName()} to start.`;
    } else if (phase === 'over' && state.isNew) {
      headline = `You’re in, ${state.name}`;
      detail = state.leads ? 'Start the next game when you’re ready.' : `You’re in the next game. Waiting for ${leaderName()} to start.`;
    } else if (phase === 'over') {
      headline = state.won.length ? (state.winners.length > 1 ? 'You share the win!' : 'You win!') : state.winners.length ? `${state.winners.join(' and ')} won` : 'No winner this time';
      detail = `You have ${state.wins} ${state.wins === 1 ? 'win' : 'wins'}.${state.leads ? '' : ` Waiting for ${leaderName()} to start the next game.`}`;
    } else if (phase === 'check') {
      headline = state.claimed ? 'Bingo!' : `${state.winners.join(' and ')} called bingo`;
      detail = state.claimed ? 'Giving the others a moment.' : 'Got it too? Call it now to share the win.';
    } else if (state.paused) { headline = 'Paused'; detail = `To win: ${PATTERNS[state.pattern].name}.`; }
    else if (!n) { headline = 'Get ready'; detail = `To win: ${PATTERNS[state.pattern].name}. Tap numbers as they’re called.`; }
    else {
      headline = `${letterOf(n)} ${n}`;
      const before = called.slice(state.advanced ? -2 : -5, -1).reverse().map((b) => `${letterOf(b)} ${b}`);
      detail = state.out ? 'That was the last ball. Check your card.' : before.length ? `Before that: ${before.join(', ')}` : `To win: ${PATTERNS[state.pattern].name}.`;
    }
    $('headline').textContent = headline;
    $('detail').textContent = detail;
  }

  function drawCard() {
    const key = state.card.join();
    if (key !== drawnCard) {
      drawnCard = key;
      $('card').innerHTML = heading() + state.card.map((n, cell) => `<button type="button" class="cell">${square(n, cell)}</button>`).join('');
      [...$('card').querySelectorAll('button')].forEach((el, cell) => el.addEventListener('click', () => tap(cell, el)));
      layout();
    }
    [...$('card').querySelectorAll('button')].forEach((el, cell) => {
      const n = state.card[cell], on = isMarked(cell);
      el.className = ['cell', on && 'on', state.won.includes(cell) && 'won'].filter(Boolean).join(' ');
      el.setAttribute('aria-label', cell === FREE ? 'Free square' : `${letterOf(n)} ${n}`);
      el.setAttribute('aria-pressed', String(on));
    });
  }

  function tap(cell, el) {
    if (lost || !running() || isMarked(cell)) return;
    if (!state.called.includes(state.card[cell])) {
      el.animate([0, -5, 5, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })), 220);
      $('detail').textContent = `${letterOf(state.card[cell])} ${state.card[cell]} hasn’t been called.`;
      return;
    }
    tapped.add(cell);
    room.send({ t: 'daub', cell });
    navigator.vibrate?.(25);
    render();
  }

  function layout() {
    const box = $('card-box');
    // Five squares across, five down, and a heading a bit over half a square tall.
    const size = Math.floor(Math.min((box.clientWidth - 20) / 5, (box.clientHeight - 20) / 5.62));
    if (size > 0) $('card').style.fontSize = `${Math.min(size, 120)}px`;
  }

  // Buttons are rebuilt only when they change, so a tap never lands on one being replaced.
  function drawActions() {
    const items = [];
    const add = (label, run, kind = '', extra = {}) => items.push({ label, run, kind, ...extra });
    if (lost) { /* nothing until we're back */ }
    else if (running()) {
      const left = toGo();
      if (state.claimed) add('You called it!', null, 'note big');
      else if (left <= 0) add('Bingo!', () => room.send({ t: 'bingo' }), 'shout');
      else add(`${left} to go`, null, 'note big');
      if (state.leads && state.phase === 'play') {
        if (state.paused || state.out) add('End game', () => room.send({ t: 'end' }), 'small');
        if (!state.out) add(state.paused ? 'Carry on' : 'Pause', () => room.send({ t: 'pause', on: !state.paused }), 'small');
      }
    } else {
      INKS.forEach((ink, i) => add('', () => { save('bingoInk', i); room.send({ t: 'ink', ink: i }); }, `ink${i === state.ink ? ' on' : ''}`, { color: ink.color, title: `${ink.name} ink` }));
      if (state.leads) {
        Object.entries(PATTERNS).forEach(([key, p]) => add(p.name, () => { pattern = key; render(); }, `goal${key === pattern ? ' on' : ''}`, { icon: patternIcon(key) }));
        LEVELS.forEach(([key, label]) => add(label, () => { level = key; render(); }, `level${key === level ? ' on' : ''}`));
        PACES.forEach(([key, label]) => add(label, () => { pace = key; render(); }, `pace${key === pace ? ' on' : ''}`));
        add(state.phase === 'over' ? 'Next game' : 'Start', () => room.send({ t: 'start', pattern, pace, level }), 'main');
      }
    }
    const key = JSON.stringify([state.phase, state.paused, items]);
    if (key === drawnActions) return;
    drawnActions = key;
    $('actions').replaceChildren(...items.map(({ label, run, kind, icon, color, title }) => {
      const el = document.createElement(run ? 'button' : 'p');
      el.className = kind;
      el.textContent = label;
      if (icon) el.insertAdjacentHTML('afterbegin', icon);
      if (color) el.style.background = color;
      if (title) el.setAttribute('aria-label', title);
      if (run) {
        el.type = 'button';
        if (/^(ink|goal|level|pace)/.test(kind)) el.setAttribute('aria-pressed', String(/ on$/.test(kind)));
        el.addEventListener('click', run);
      }
      return el;
    }));
    layout();
  }

  // ---- Page ----

  // Leaving gives up your card, so it takes a second tap.
  $('leave').textContent = 'Leave';
  $('leave').onclick = () => {
    if (!leaving) {
      leaving = true;
      $('leave').textContent = 'Sure?';
      setTimeout(() => { leaving = false; $('leave').textContent = 'Leave'; }, 3000);
      return;
    }
    room.send({ t: 'leave' });
    setTimeout(() => end('left'), 200);
  };
  async function keepAwake() {
    if (document.hidden) return;
    try { wake = await navigator.wakeLock.request('screen'); } catch { /* not supported here */ }
  }
  addEventListener('resize', layout);
  document.addEventListener('visibilitychange', keepAwake);
}
