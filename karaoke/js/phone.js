// The phone: find a song, see the line, and run your own turn.
import { joinRoom } from './net.js?v=2';
import { loadSongs, lookUp } from './catalog.js?v=2';
import { CHANNELS, clock, lettersIn, popular, search, videoIn } from './songs.js?v=2';
import { esc, tag } from './look.js?v=2';

const $ = (id) => document.getElementById(id);
const PAGE = 120; // rows before "Show more"

export function startPhone(code, name, page) {
  let state = null, lost = false, list = null, tab = 'songs', sheet = null, noteTimer = null, lookup = null;
  const view = { by: 'popular', letter: '', artist: null, shown: PAGE };
  let rows = []; // the songs or artists on screen now, by position
  const off = new AbortController(), on = (el, type, fn) => el.addEventListener(type, fn, { signal: off.signal });

  const room = joinRoom(code, { name }, {
    status(status) {
      if (status === 'joined') { lost = false; page.joined(); render(); }
      else if (status === 'lost') { lost = true; render(); }
      else end(status);
    },
    message(msg) {
      if (msg.t === 'note') { if (msg.buzz) navigator.vibrate?.([120, 80, 120]); if (msg.text) say(msg.text); return; }
      if (msg.t !== 's') return;
      state = msg;
      render();
    },
  });
  function end(why) {
    room?.stop();
    off.abort();
    clearTimeout(noteTimer);
    $('sheet').hidden = $('note').hidden = true;
    page.ended(why);
  }

  loadSongs().then((got) => {
    list = got;
    if (!popular(list, 1).length) view.by = 'songs';
    drawBrowse();
  });

  // ---- Whose turn it is ----

  const html = (el, text) => { if (el.dataset.html !== text) { el.dataset.html = text; el.innerHTML = text; } };
  function render() {
    if (!state) return;
    const { phase, now, waiting, you, leads } = state, mine = now?.singer === you;
    $('phone').classList.toggle('lost', lost);
    $('phone').dataset.turn = mine && phase === 'call' ? 'mine' : '';
    const button = (act, text, main) => `<button type="button" data-act="${act}" class="${main ? 'main' : ''}">${text}</button>`;
    let title, detail = '', acts = '';
    if (lost) title = 'Reconnecting';
    else if (phase === 'idle') { title = `Hi, ${esc(state.name)}`; detail = 'Pick a song and you’re up.'; }
    else if (phase === 'call' && mine) { title = 'You’re up!'; detail = esc(now.song); acts = button('start', 'Start', true) + button('skip', 'Skip'); }
    else if (phase === 'call') { title = `${esc(now.name)} is up`; detail = esc(now.song); if (leads) acts = button('start', 'Start') + button('skip', 'Skip'); }
    else if (phase === 'play') {
      title = mine ? 'You’re singing' : `${esc(now.name)} is singing`; detail = esc(now.song);
      if (mine || leads) acts = button('pause', state.paused ? 'Play' : 'Pause', true) + button('again', 'Start over') + button('skip', 'Skip');
    } else { title = mine ? 'Take a bow!' : `That was ${esc(now.name)}`; detail = esc(now.song); acts = button('clap', 'Clap', true); }
    html($('turn-title'), title);
    html($('turn-detail'), detail);
    html($('acts'), lost ? '' : acts);

    window.party?.playing(phase === 'play');
    $('line-count').textContent = waiting.length || '';
    html($('my-line'), waiting.length
      ? waiting.map((e, i) => `<li><i>${i + 1}</i><div><strong>${esc(e.song)}</strong><span>${tag(e.singer, e.name)} ${esc(e.artist)}</span></div>${e.singer === you || leads ? `<button type="button" data-remove="${e.id}" aria-label="Remove ${esc(e.song)}">Remove</button>` : ''}</li>`).join('')
      : '<li class="empty">Nobody’s waiting. Pick a song and it shows up here.</li>');
  }

  on($('acts'), 'click', (e) => {
    const act = e.target.dataset.act;
    if (!act || !state?.now) return;
    if (act === 'clap') navigator.vibrate?.(15);
    room.send({ t: act, id: state.now.id });
  });
  on($('my-line'), 'click', (e) => { if (e.target.dataset.remove) room.send({ t: 'remove', id: Number(e.target.dataset.remove) }); });
  on($('leave'), 'click', () => { room.send({ t: 'leave' }); setTimeout(() => end('left'), 150); });

  function say(text) {
    $('note').textContent = text;
    $('note').hidden = false;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => { $('note').hidden = true; }, 4000);
  }

  // ---- Finding a song ----

  for (const b of document.querySelectorAll('#tabs button')) on(b, 'click', () => { tab = b.dataset.tab; drawTabs(); });
  function drawTabs() {
    for (const b of document.querySelectorAll('#tabs button')) b.setAttribute('aria-pressed', b.dataset.tab === tab);
    $('songs').hidden = tab !== 'songs';
    $('waiting').hidden = tab !== 'line';
  }

  const songRow = (s, i, withArtist = true) => `<li><button type="button" data-row="${i}"><strong>${esc(s.song)}</strong>${withArtist ? `<span>${esc(s.artist.name)}</span>` : ''}</button></li>`;
  function drawBrowse() {
    const typed = $('find').value.trim();
    $('clear').hidden = !typed;
    if (!list) { $('results').innerHTML = '<li class="empty">Getting the song list.</li>'; return; }
    const link = videoIn(typed);
    $('ways-in').hidden = !!typed || !!view.artist;
    $('artist').hidden = !!typed || !view.artist;
    $('letters').hidden = !!typed || !!view.artist || view.by === 'popular' || list.starter;
    $('about-list').hidden = !list.starter || !!typed;
    if (link) { drawLink(link); return; }
    let more = 0;
    if (typed) rows = search(list, typed);
    else if (view.artist) { rows = view.artist.songs; $('artist-name').textContent = view.artist.name; }
    else if (view.by === 'popular') rows = popular(list);
    else if (list.starter) rows = view.by === 'artists' ? list.artists : list.songs; // short enough to show whole
    else {
      const all = view.by === 'artists' ? list.artists : list.songs, letters = lettersIn(all);
      if (!letters.includes(view.letter)) view.letter = letters.find((l) => l !== '#') ?? letters[0];
      $('letters').innerHTML = letters.map((l) => `<button type="button" data-letter="${l}" aria-pressed="${l === view.letter}">${l}</button>`).join('');
      rows = all.filter((x) => x.letter === view.letter);
    }
    for (const b of document.querySelectorAll('#ways-in button')) {
      b.hidden = b.dataset.by === 'popular' && !popular(list, 1).length;
      b.setAttribute('aria-pressed', b.dataset.by === view.by);
    }
    more = rows.length - view.shown;
    const artists = !typed && !view.artist && view.by === 'artists';
    $('results').innerHTML = rows.slice(0, view.shown).map((x, i) => (artists
      ? `<li><button type="button" data-row="${i}"><strong>${esc(x.name)}</strong><span>${x.songs.length} ${x.songs.length === 1 ? 'song' : 'songs'}</span></button></li>`
      : songRow(x, i, !view.artist || !!typed))).join('')
      + (more > 0 ? `<li><button type="button" class="more" data-more>Show ${Math.min(more, PAGE)} more</button></li>` : '')
      + (!rows.length ? '<li class="empty">Nothing by that name. You can also paste a YouTube link here.</li>' : '');
  }

  // A pasted link. The helper says whether it can play here; without it, the TV finds out.
  async function drawLink(id) {
    rows = [];
    if (lookup?.id !== id) {
      lookup = { id, got: undefined };
      const mine = lookup;
      lookUp(id).then((got) => { mine.got = got; if (lookup === mine) drawBrowse(); });
    }
    const { got } = lookup;
    $('results').innerHTML = got === undefined ? '<li class="empty">Looking up that video.</li>'
      : got?.found === false ? '<li class="empty">YouTube doesn’t have that video. Check the link.</li>'
      : got && !got.plays ? `<li class="empty">${esc(got.channel)} doesn’t let its videos play outside YouTube. Search for the song to find another version.</li>`
      : `<li class="pasted"><strong>${esc(got?.title ?? 'A YouTube video')}</strong><span>${esc(got?.channel ?? 'From your link')}</span><button type="button" class="main" data-link="${id}">Add to the line</button></li>`;
  }

  const top = () => { $('songs').scrollTop = 0; };
  const go = (change) => { Object.assign(view, { shown: PAGE }, change); drawBrowse(); top(); };
  on($('find'), 'input', () => go({}));
  on($('find'), 'keydown', (e) => { if (e.key === 'Enter') $('find').blur(); });
  on($('clear'), 'click', () => { $('find').value = ''; go({}); $('find').focus(); });
  on($('ways-in'), 'click', (e) => { if (e.target.dataset.by) go({ by: e.target.dataset.by }); });
  on($('letters'), 'click', (e) => { if (e.target.dataset.letter) go({ letter: e.target.dataset.letter }); });
  let before = 0; // how far down the artists were
  on($('artist-back'), 'click', () => { view.artist = null; drawBrowse(); $('songs').scrollTop = before; });
  on($('results'), 'click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.link) {
      const got = lookup?.got;
      room.send({ t: 'add', takes: [b.dataset.link], song: got?.title ?? 'A YouTube video', artist: got?.channel ?? '' });
      $('find').value = '';
      go({});
      return;
    }
    if ('more' in b.dataset) { view.shown += PAGE; drawBrowse(); return; }
    const picked = rows[Number(b.dataset.row)];
    if (picked.takes) openSheet(picked);
    else { before = $('songs').scrollTop; go({ artist: picked }); }
  });

  // ---- The song you tapped ----

  function openSheet(song) {
    sheet = song;
    $('sheet-song').textContent = song.song;
    $('sheet-artist').textContent = song.artist.name;
    $('takes').innerHTML = song.takes.slice(0, 12).map((t, i) => `<label><input type="radio" name="take" value="${i}" ${i ? '' : 'checked'}><span>${esc(t.note || CHANNELS[t.by])}<small>${[t.note && esc(CHANNELS[t.by]), t.seconds && clock(t.seconds)].filter(Boolean).join(', ')}</small></span></label>`).join('');
    $('takes').hidden = song.takes.length < 2;
    $('sheet').hidden = false;
    $('sheet-add').focus({ preventScroll: true });
  }
  const closeSheet = () => { $('sheet').hidden = true; sheet = null; };
  on($('sheet'), 'click', (e) => { if (e.target === $('sheet')) closeSheet(); });
  on($('sheet-close'), 'click', closeSheet);
  on(document, 'keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
  on($('sheet-add'), 'click', () => {
    const first = sheet.takes[Number(document.querySelector('[name=take]:checked')?.value ?? 0)];
    // If YouTube won't play the one they chose, the TV tries others in the same key.
    const spare = sheet.takes.filter((t) => t !== first && t.note === first.note);
    room.send({ t: 'add', song: sheet.song, artist: sheet.artist.name, takes: [first, ...spare].map((t) => t.id) });
    closeSheet();
  });

  $('find').value = '';
  drawTabs();
  drawBrowse();
}
