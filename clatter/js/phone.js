// The phone: roll, tap the dice to keep, and pick a box on your scorecard.
import { joinRoom } from './net.js?v=2';
import { BOXES, ENCORE, ROLLS, box, encore, isOpen, madeOf, numbersTotal, scoreFor, total } from './rules.js?v=2';
import { COLORS, die } from './art.js?v=2';

const $ = (id) => document.getElementById(id);
const TUMBLE = 900; // the same as on the TV
const LENGTHS = [['full', 'Full game, 12 turns'], ['quick', 'Quick game, 6 turns']];

export function startPhone(code, name, page) {
  const root = $('phone');
  let state = null, lost = false, wake = null, drawnActions = '', restored = false;
  let length = 'full';
  let held = [], pick = null, sent = false; // this turn: dice kept, the box picked, and whether we're waiting on the TV
  let landsAt = 0, flicker = null;

  const room = joinRoom(code, name, {
    status(status) {
      if (status === 'joined') {
        lost = sent = false;
        page.joined();
        keepAwake();
        render();
      } else if (status === 'lost') {
        lost = true;
        render();
      } else {
        end(status);
      }
    },
    message(msg) {
      if (msg.t !== 's') return;
      const before = state;
      state = msg;
      if (!before || before.turn !== msg.turn || before.phase !== msg.phase) {
        held = msg.hold.slice();
        pick = null;
        sent = false;
        if (before && msg.mine) navigator.vibrate?.([60, 60, 60]);
      }
      if (before && before.turn === msg.turn && before.rolls !== msg.rolls) {
        sent = false;
        pick = null;
        tumble();
      }
      if (!msg.mine) held = msg.hold.slice();
      if (msg.phase === 'over' && before?.phase === 'play' && msg.won) navigator.vibrate?.([120, 80, 120, 80, 300]);
      if (!restored) {
        restored = true;
        const color = Number(load('clatterColor') ?? NaN);
        if (COLORS[color] && color !== msg.color && !msg.taken.includes(color)) room.send({ t: 'color', color });
      }
      render();
    },
  });

  function end(why) {
    room?.stop();
    clearInterval(flicker);
    document.removeEventListener('visibilitychange', keepAwake);
    $('leave').onclick = $('end').onclick = null;
    wake?.release?.();
    drawnActions = '';
    page.ended(why);
  }

  const load = (key) => { try { return localStorage[key]; } catch { return undefined; } };
  const save = (key, value) => { try { localStorage[key] = value; } catch { /* storage blocked */ } };
  const playing = () => state.phase === 'play';
  const rolling = () => performance.now() < landsAt;
  const canChoose = () => playing() && state.mine && state.rolls > 0 && !rolling() && !lost && !sent;
  const leaderName = () => state.leader ?? 'someone';

  // ---- Drawing ----

  function render() {
    if (!state) return;
    root.style.setProperty('--mine', COLORS[state.color].color);
    root.classList.toggle('lost', lost);
    root.dataset.phase = state.phase;
    root.dataset.mine = String(state.mine);
    $('end').hidden = !(state.leads && playing()) || lost;
    window.party?.playing(playing());
    drawHeader();
    drawDice();
    drawCard();
    drawActions();
  }

  function drawHeader() {
    let headline, detail;
    const points = total(state.card), left = ROLLS - state.rolls;
    if (lost) { headline = 'Reconnecting'; detail = 'Your scorecard is safe.'; }
    else if (state.phase === 'lobby') {
      headline = `You’re in, ${state.name}`;
      detail = state.leads ? 'This is your scorecard. Start when everyone’s in.' : `This is your scorecard. Waiting for ${leaderName()} to start.`;
    } else if (state.phase === 'over') {
      headline = state.won ? (state.winners.length > 1 ? 'You share the win!' : 'You win!') : state.winners.length ? `${state.winners.join(' and ')} won` : 'Nobody scored';
      detail = `${state.seated ? `You got ${points}. ` : ''}${state.leads ? '' : `Waiting for ${leaderName()} to start the next game.`}`;
    } else if (state.mine) {
      const made = state.rolls && !rolling() && madeOf(state.dice);
      headline = !state.rolls ? 'Your roll!' : made ? `${made.name}!` : rolling() ? 'Rolling' : left ? 'Your turn' : 'Pick a box';
      detail = !state.rolls ? `Round ${state.round} of ${state.length}` : left ? 'Tap the dice you want to keep, or pick a box to score.' : 'That was your last roll.';
    } else {
      headline = `${state.who} is up`;
      detail = state.seated ? `Round ${state.round} of ${state.length}` : 'You’re in from the next game.';
    }
    $('headline').textContent = headline;
    $('detail').textContent = detail;
  }

  const diceEls = Array.from({ length: 5 }, (_, i) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.addEventListener('click', () => {
      if (!canChoose() || state.rolls >= ROLLS) return;
      held[i] = !held[i];
      room.send({ t: 'hold', hold: held });
      navigator.vibrate?.(20);
      render();
    });
    return el;
  });
  $('my-dice').replaceChildren(...diceEls);

  function drawDice() {
    const color = COLORS[state.whoColor ?? state.color].color;
    diceEls.forEach((el, i) => {
      const n = state.dice[i] || 0, kept = state.rolls > 0 && held[i];
      const moving = rolling() && !kept;
      const html = die(moving ? 1 + Math.floor(Math.random() * 6) : n, kept ? 'kept' : n ? '' : 'blank');
      if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
      el.className = moving ? 'moving' : '';
      el.style.color = color;
      el.disabled = !canChoose() || state.rolls >= ROLLS;
      el.setAttribute('aria-pressed', String(!!kept));
      el.setAttribute('aria-label', n ? `${n}${kept ? ', kept' : ''}` : 'Not rolled yet');
    });
  }

  function tumble() {
    landsAt = performance.now() + TUMBLE;
    clearInterval(flicker);
    flicker = setInterval(() => {
      if (rolling()) { drawDice(); return; }
      clearInterval(flicker);
      if (state.mine) navigator.vibrate?.(30);
      render();
    }, 80);
  }

  const boxEls = new Map(BOXES.map((b) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.innerHTML = `${b.face ? die(b.face, 'dark') : ''}<span class="what"><b>${b.name}</b><i>${b.hint}</i></span><span class="points"></span>`;
    el.addEventListener('click', () => {
      if (!canChoose() || !isOpen(state.card, b.key)) return;
      pick = pick === b.key ? null : b.key;
      render();
    });
    return [b.key, el];
  }));
  // Numbers down the left, everything else down the right.
  $('boxes').replaceChildren(...BOXES.slice(0, 6).flatMap((b, i) => [boxEls.get(b.key), boxEls.get(BOXES[i + 6].key)]));

  function drawCard() {
    for (const b of BOXES) {
      const el = boxEls.get(b.key), open = isOpen(state.card, b.key);
      const offer = open && canChoose() ? scoreFor(b.key, state.dice) : null;
      el.className = ['box', b.face && 'number', !open && 'used', offer > 0 && 'offer', offer === 0 && 'nothing', pick === b.key && 'picked'].filter(Boolean).join(' ');
      el.querySelector('.points').textContent = open ? offer ?? '' : state.card[b.key];
      el.disabled = offer === null;
      el.setAttribute('aria-pressed', String(pick === b.key));
    }
    const numbers = numbersTotal(state.card);
    $('encore').textContent = encore(state.card) ? `Encore! ${ENCORE.points} extra points` : `Numbers: ${numbers} of ${ENCORE.need} for a ${ENCORE.points}-point encore`;
    $('total').textContent = total(state.card);
  }

  // Buttons are rebuilt only when they change, so a tap never lands on one being replaced.
  function drawActions() {
    const items = [];
    const add = (label, run, kind = '', extra = {}) => items.push({ label, run, kind, ...extra });
    if (lost) { /* nothing until we're back */ }
    else if (playing() && state.mine) {
      const left = ROLLS - state.rolls, busy = rolling() || sent;
      if (left) {
        const all = state.rolls > 0 && held.every(Boolean);
        add(!state.rolls ? 'Roll' : all ? 'All kept' : `Roll again (${left}\u00a0left)`, () => {
          if (sent || rolling()) return;
          sent = true;
          room.send({ t: 'roll', hold: held, rolls: state.rolls });
          render();
        }, 'main', { off: busy || all });
      }
      if (state.rolls) {
        const points = pick && scoreFor(pick, state.dice);
        add(!pick ? 'Pick a box' : points ? `Score ${points}` : `Put 0 in ${box(pick).name}`, () => {
          if (sent || !pick) return;
          sent = true;
          room.send({ t: 'score', box: pick, turn: state.turn });
          render();
        }, 'main score', { off: busy || !pick });
      }
    } else if (playing()) {
      const best = [...state.table].sort((a, b) => b.total - a.total).slice(0, 3);
      if (state.slow) add(`Finish ${state.who}’s turn for them`, () => room.send({ t: 'skip', turn: state.turn }), 'length');
      else for (const p of best) add(`${p.name} ${p.total}`, null, 'rank', { color: COLORS[p.color].color });
    } else {
      COLORS.forEach((c, i) => add('', () => { save('clatterColor', i); room.send({ t: 'color', color: i }); }, `color${i === state.color ? ' on' : ''}`, { color: c.color, title: c.name, off: state.taken.includes(i) }));
      if (state.leads) {
        LENGTHS.forEach(([key, label]) => add(label, () => { length = key; render(); }, `length${key === length ? ' on' : ''}`));
        add(state.phase === 'over' ? 'Next game' : 'Start', () => room.send({ t: 'start', length }), 'main');
      }
    }
    const key = JSON.stringify([state.phase, state.turn, state.rolls, items]);
    if (key === drawnActions) return;
    drawnActions = key;
    $('actions').replaceChildren(...items.map(({ label, run, kind, color, title, off }) => {
      const el = document.createElement(run ? 'button' : 'p');
      el.className = kind;
      el.textContent = label;
      if (color) el.style.background = color;
      if (title) el.setAttribute('aria-label', title);
      if (run) {
        el.type = 'button';
        el.disabled = !!off;
        if (/^(color|length)/.test(kind)) el.setAttribute('aria-pressed', String(/ on$/.test(kind)));
        el.addEventListener('click', run);
      }
      return el;
    }));
  }

  // ---- Page ----

  // Leaving gives up your scorecard, and ending stops the game for everyone, so each takes a second tap.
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
  sure($('end'), 'End game', () => room.send({ t: 'end' }));

  async function keepAwake() {
    if (document.hidden) return;
    try { wake = await navigator.wakeLock.request('screen'); } catch { /* not supported here */ }
  }
  document.addEventListener('visibilitychange', keepAwake);
}
