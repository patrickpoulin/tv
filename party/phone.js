// The phone: wait with the party, pick a game, and hold the game's own phone screen in a frame.
import { GAMES, colorOf, fit, gameOf } from './games.js?v=7';
import { joinParty } from './net.js?v=7';
import { phoneWire } from './wire.js?v=7';

const $ = (id) => document.getElementById(id);

export function startPhone(code, me, page) {
  let state = null, lost = false, picked = null, wake = null;
  let game = null, playing = false; // game: { n, frame, info } once its screen is loaded

  const room = joinParty(code, me, {
    status(status) {
      if (status === 'joined') {
        lost = false;
        wire.link(true);
        page.joined();
        keepAwake();
        render();
      } else if (status === 'lost') {
        lost = true;
        wire.link(false);
        render();
      } else end(status);
    },
    message(msg) {
      if (msg.p) { wire.receive(msg); return; }
      if (msg.t !== 's') return;
      if (state && state.stage !== msg.stage) { picked = null; if (msg.stage === 'pick') navigator.vibrate?.(60); }
      state = msg;
      render();
    },
  });
  const wire = phoneWire(room.send);

  function end(why) {
    closeGame();
    room.stop();
    document.removeEventListener('visibilitychange', keepAwake);
    wake?.release?.();
    $('change').onclick = $('party-leave').onclick = $('party-go').onclick = null;
    page.ended(why);
  }

  // ---- The game's screen ----

  function openGame({ key, n }) {
    closeGame();
    const info = gameOf(key), frame = document.createElement('iframe');
    const my = state.people.find((p) => p.id === state.you);
    game = { n, frame, info };
    playing = false;
    wire.start(n);
    window.partyShell = () => ({
      tv: false, code, name: my.name, color: my.color, Peer: wire.Peer,
      playing(on) { if (game?.n === n && playing !== on) { playing = on; drawBar(); } },
      // The game's own Leave button, or it couldn't get in.
      exit() { if (game?.n === n) { closeGame(); room.send({ t: 'out' }); state.game.seated = false; state.game.left = true; render(); } },
    });
    frame.title = info.name;
    frame.allow = 'accelerometer; gyroscope; camera; screen-wake-lock';
    frame.src = `${key}/?v=${info.v}`;
    if (info.sideways) frame.onload = () => frame.contentWindow.addEventListener('pointerup', goLandscape, { once: true });
    $('play-frame').replaceChildren(frame);
  }
  function closeGame() {
    if (!game) return;
    game.frame.remove();
    game = null;
    wire.stop();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  // Android only, and only after a tap; iPhones turn the pad on its side instead.
  async function goLandscape() {
    if (!matchMedia('(pointer: coarse)').matches) return;
    try {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      await screen.orientation.lock('landscape');
    } catch { /* not supported here */ }
  }

  // While a round is on, only the first player gets the way out, and never beside a racing pad.
  function drawBar() {
    $('bar').hidden = lost || (playing && (!state.leads || !!game?.info.sideways));
    if (!sure) $('change').textContent = 'Change game';
  }
  let sure = null;
  $('change').onclick = () => {
    if (playing && !sure) {
      $('change').textContent = 'End this game?';
      sure = setTimeout(() => { sure = null; drawBar(); }, 3000);
      return;
    }
    clearTimeout(sure);
    sure = null;
    if (game) room.send({ t: 'change', n: game.n });
  };

  // ---- Waiting and picking ----

  function render() {
    if (!state) return;
    const now = state.game;
    if (game && (!now || now.n !== game.n || !now.seated)) closeGame();
    if (!lost && now?.ready && now.seated && !game) openGame(now);
    page.view(game ? 'play' : 'party');
    if (game) { drawBar(); return; }

    const my = state.people.find((p) => p.id === state.you), name = now && gameOf(now.key).name;
    const picking = state.stage === 'pick' && !lost;
    let title, text, go = '', run = null;
    if (lost) { title = 'Reconnecting'; text = 'Hang on, your place is safe.'; }
    else if (state.stage === 'gather') {
      title = `You’re in, ${my.name}`;
      text = state.leads ? 'Pick a game when everyone’s in.' : `${state.leader} moves on to the games when everyone’s in.`;
      if (state.leads) { go = 'Pick a game'; run = () => room.send({ t: 'pick-stage' }); }
    } else if (picking) {
      const g = picked && gameOf(picked), ok = g && fit(g, state.size).ok;
      title = 'Pick a game';
      text = 'Anyone can choose. It starts on the TV for everybody.';
      go = g ? `Play ${g.name}` : 'Tap a game';
      if (ok) run = () => room.send({ t: 'play', game: picked });
    } else if (now.seated) { title = name; text = 'Getting it ready on the TV.'; }
    else if (now.left) { title = `You left ${name}`; text = 'You’re still in the party for the next game.'; }
    else { title = 'You’re sitting this one out'; text = `${name} is full. You’re near the front of the line for the next game.`; }
    if (now && !now.seated && !lost && now.free) { go = now.left ? `Go back to ${name}` : `Join ${name}`; run = () => room.send({ t: 'in' }); }

    $('party-title').textContent = title;
    $('party-text').textContent = text;
    $('party-go').hidden = !go;
    $('party-go').textContent = go;
    $('party-go').disabled = !run;
    $('party-go').onclick = run;
    $('picks').hidden = !picking;
    $('party-people').replaceChildren(...state.people.map((p) => {
      const li = document.createElement('li'), look = colorOf(p.color);
      li.textContent = p.id === state.you ? `${p.name} (you)` : p.name;
      li.style.background = look.color;
      li.style.color = look.ink;
      li.classList.toggle('away', p.away);
      return li;
    }));
    for (const [key, el] of pickEls) {
      const { ok, note } = fit(gameOf(key), state.size);
      if (!ok && picked === key) picked = null;
      el.disabled = !ok;
      el.setAttribute('aria-pressed', String(picked === key));
      el.querySelector('i').textContent = note;
    }
  }

  const pickEls = new Map(GAMES.map((g) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.innerHTML = `<img src="${g.key}/poster-small.webp" alt=""><span><b>${g.name}</b><i></i></span>`;
    el.addEventListener('click', () => { picked = g.key; render(); });
    return [g.key, el];
  }));
  $('picks').replaceChildren(...pickEls.values());

  $('party-leave').onclick = () => { room.send({ t: 'leave' }); setTimeout(() => end('left'), 200); };

  async function keepAwake() {
    if (document.hidden) return;
    try { wake = await navigator.wakeLock.request('screen'); } catch { /* not supported here */ }
  }
  document.addEventListener('visibilitychange', keepAwake);
}
