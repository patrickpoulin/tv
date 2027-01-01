// The phone: your hand, and whatever you can do right now.
import { joinRoom } from './net.js?v=8';
import { COLORS, TARGETS } from './rules.js?v=8';
import { cardFace, cardName, shape } from './art.js?v=8';
import { fitHand } from './layout.js?v=8';

const $ = (id) => document.getElementById(id);
const capital = (s) => s[0].toUpperCase() + s.slice(1);

export function startPhone(code, name, page) {
  const root = $('hand');
  let me = null, state = null, lost = false, wild = null, wasMyTurn = false, wake = null, target = TARGETS[0], leaving = false;

  const room = joinRoom(code, name, {
    status(status) {
      if (status === 'joined') {
        lost = false;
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
      if (msg.t === 'welcome') me = msg.id;
      if (msg.t === 's') {
        if (state?.turnNo !== msg.turnNo) wild = null;
        state = msg;
        render();
      }
    },
  });

  function end(why) {
    room?.stop();
    removeEventListener('resize', layout);
    document.removeEventListener('visibilitychange', keepAwake);
    $('leave').onclick = null;
    wake?.release?.();
    $('cards').replaceChildren();
    drawnActions = '';
    page.ended(why);
  }

  const move = (what) => room.send({ t: 'move', turnNo: state.turnNo, move: what });
  const nameOf = (id) => state.names[id] ?? 'Someone';

  // ---- Drawing ----

  let drawnActions = '';

  function render() {
    if (!state) return;
    const { game } = state;
    const mine = game?.me;
    const over = game && (game.phase === 'roundOver' || game.phase === 'gameOver');
    window.party?.playing(!!game && !over);
    const myTurn = !!mine && game.turn === me && !lost;
    root.dataset.color = game?.color ?? '';
    root.classList.toggle('my-turn', myTurn);
    root.classList.toggle('lost', lost);
    $('top-card').innerHTML = game && !over ? cardFace(game.top, game.color) : '';

    let turn, news = state.say;
    if (lost) { turn = 'Reconnecting'; news = 'Your cards are safe.'; }
    else if (!game) { turn = `You’re in, ${nameOf(me)}`; news = lobbyNews(); }
    else if (!mine) { turn = 'You’re in next round'; news = 'Watch the TV until this one ends.'; }
    else if (over) {
      turn = game.winner === me ? (game.phase === 'gameOver' ? 'You win!' : 'You won the round') : `${nameOf(game.winner)} won${game.phase === 'gameOver' ? '' : ' the round'}`;
      const { score } = game.players.find((p) => p.id === me);
      news = `You have ${score} points.`;
    } else if (myTurn) {
      turn = { color: 'Pick the first color', challenge: `${nameOf(game.pending?.by)} played +4`, drawn: 'You can play that card' }[game.phase]
        || (wild !== null ? 'Pick a color' : 'Your turn');
    } else turn = `${nameOf(game.turn)}’s turn`;
    $('turn').textContent = turn;
    $('news').textContent = news;

    drawHand(over ? null : mine, myTurn);
    drawActions(game, mine, myTurn, over);
    if (myTurn && !wasMyTurn) navigator.vibrate?.(120);
    wasMyTurn = myTurn;
  }

  function lobbyNews() {
    const others = Object.keys(state.names).length - 1;
    if (!state.enough) return 'Waiting for one more player.';
    return state.leader?.id === me ? `${others} other ${others === 1 ? 'player is' : 'players are'} here.` : `Waiting for ${state.leader?.name ?? 'someone'} to deal.`;
  }

  const rank = (c) => (c.color === null ? 400 : COLORS.indexOf(c.color) * 100) + (typeof c.kind === 'number' ? c.kind : { skip: 20, reverse: 21, draw2: 22, wild: 30, wild4: 31 }[c.kind]);
  const cardEls = new Map();

  function drawHand(mine, myTurn) {
    const hand = [...(mine?.hand ?? [])].sort((a, b) => rank(a) - rank(b) || a.id - b.id);
    for (const [id, el] of cardEls) if (!hand.some((c) => c.id === id)) { el.remove(); cardEls.delete(id); }
    const choosing = myTurn && (state.game.phase === 'play' || state.game.phase === 'drawn');
    hand.forEach((card, i) => {
      let el = cardEls.get(card.id);
      if (!el) {
        el = document.createElement('button');
        el.type = 'button';
        el.innerHTML = cardFace(card);
        el.addEventListener('click', () => tapCard(card, el));
        cardEls.set(card.id, el);
      }
      const ok = !!mine.playable.includes(card.id);
      el.className = [choosing && (ok ? 'ok' : 'no'), mine.fresh.includes(card.id) && 'fresh', wild === card.id && 'picked'].filter(Boolean).join(' ');
      el.setAttribute('aria-label', capital(String(cardName(card))));
      el.setAttribute('aria-disabled', String(!ok));
      el.style.zIndex = i;
      if ($('cards').children[i] !== el) $('cards').insertBefore(el, $('cards').children[i] ?? null);
    });
    layout();
  }

  function layout() {
    const box = $('cards'), n = box.children.length;
    if (!n) return;
    const fit = fitHand(n, box.clientWidth - 24, box.clientHeight - 28);
    [...box.children].forEach((el, i) => {
      const row = Math.floor(i / fit.perRow), inRow = Math.min(fit.perRow, n - row * fit.perRow);
      const rowWidth = fit.width + (inRow - 1) * fit.stepX;
      el.style.width = `${fit.width}px`;
      el.style.left = `${(box.clientWidth - rowWidth) / 2 + (i % fit.perRow) * fit.stepX}px`;
      el.style.top = `${(box.clientHeight - fit.total) / 2 + 5 + row * fit.stepY}px`;
    });
  }

  function tapCard(card, el) {
    const { game } = state;
    if (lost || game?.turn !== me) return;
    if (!game.me.playable.includes(card.id)) {
      el.animate([0, -7, 7, -4, 0].map((x) => ({ transform: `translateX(${x}px)` })), 220);
      return;
    }
    if (card.color === null) {
      wild = wild === card.id ? null : card.id;
      render();
    } else {
      move({ do: 'play', card: card.id });
    }
  }

  // Buttons are rebuilt only when they change, so a tap never lands on one being replaced.
  function drawActions(game, mine, myTurn, over) {
    const items = [];
    const button = (label, run, kind = '') => items.push({ label, run, kind });
    const note = (label) => items.push({ label, kind: 'note' });
    const colors = (pick) => COLORS.forEach((c) => items.push({ label: capital(c), run: () => pick(c), kind: `pick ${c}`, icon: shape(c) }));

    if (lost) { /* nothing until we're back */ }
    else if (!game || over) {
      const isLeader = state.leader?.id === me;
      const fresh = !game || game.phase === 'gameOver';
      if (isLeader && state.enough) {
        if (fresh) {
          note('Play to');
          TARGETS.forEach((t) => button(t ? String(t) : 'One round', () => { target = t; render(); }, `option${t === target ? ' on' : ''}`));
        }
        button(game ? (fresh ? 'New game' : 'Deal next round') : 'Deal', () => room.send({ t: 'start', target }), 'main');
      } else if (game) note(`Waiting for ${state.leader?.name ?? 'someone'} to deal.`);
    } else if (mine) {
      const caught = game.catchable !== null && game.catchable !== me;
      if (mine.canCall) button('Last card!', () => move({ do: 'call' }), 'shout');
      if (caught) button(`Catch ${nameOf(game.catchable)}!`, () => move({ do: 'catch' }), 'shout');
      if (myTurn && game.phase === 'color') colors((color) => move({ do: 'color', color }));
      else if (myTurn && game.phase === 'challenge') {
        const by = nameOf(game.pending.by), { was } = game.pending;
        note(was ? `Think ${by} had a ${was} card? If so, they draw 4. If not, you draw 6.` : `If ${by} was bluffing, they draw 4. If not, you draw 6.`);
        button('Challenge', () => move({ do: 'challenge' }));
        button('Draw 4', () => move({ do: 'accept' }), 'main');
      } else if (myTurn && wild !== null) {
        const card = mine.hand.find((c) => c.id === wild);
        if (card?.kind === 'wild4' && mine.bluff) note(`You have a ${game.color} card, so this is a bluff. If they challenge it, you draw 4.`);
        colors((color) => move({ do: 'play', card: wild, color }));
        button('Cancel', () => { wild = null; render(); });
      } else if (myTurn && game.phase === 'drawn') button('Keep it', () => move({ do: 'keep' }), 'main');
      else if (myTurn) button('Draw a card', () => move({ do: 'draw' }), mine.playable.length ? '' : 'main');
    }

    const key = JSON.stringify([state.turnNo, items]);
    if (key === drawnActions) return;
    drawnActions = key;
    $('actions').replaceChildren(...items.map(({ label, run, kind, icon }) => {
      const el = document.createElement(run ? 'button' : 'p');
      el.className = kind;
      el.textContent = label;
      if (icon) el.insertAdjacentHTML('afterbegin', icon);
      if (run) { el.type = 'button'; el.addEventListener('click', run); }
      return el;
    }));
    layout();
  }

  // ---- Page ----

  // Leaving gives up your hand, so it takes a second tap.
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
