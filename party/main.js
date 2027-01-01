// The front page. A TV starts a party straight away, a phone gets the form to join one, and a
// computer is asked which it is.
// The TV loads this, so no ?. or ??, .at(), replaceChildren() or Object.fromEntries().
import { COLORS } from './games.js?v=8';
import { NAME_LENGTH, cleanName } from './net.js?v=8';
import { screenKind } from './screen.js?v=8';

const $ = (id) => document.getElementById(id);
const errors = {
  'no-room': 'No party has that code. Check the TV and try again.',
  full: 'That party is full.',
  silent: 'The TV isn’t answering. Refresh the page on the TV, then try again.',
  blocked: 'Found the TV, but this phone can’t reach it. Use the same Wi-Fi as the TV, not a guest network, and turn off mobile data and any VPN. Then try again.',
  offline: 'Couldn’t reach the join service. Check your internet connection and try again.',
  left: '',
};
const views = ['ask', 'join', 'gather', 'pick', 'stage', 'party', 'play'];
function show(id) {
  for (const view of views) $(view).hidden = view !== id;
  document.body.dataset.view = id;
}

async function beTv() {
  try {
    const { startTv } = await import('./tv.js?v=8');
    startTv(show);
  } catch (err) {
    console.error(err);
    show('join');
    $('join-error').textContent = `This screen can’t run a party. Try a computer connected to the TV. (${err.message})`;
  }
}

// ---- Joining ----

// The name and color are shared with the games' own pages; leave the rest of `me` alone.
const saved = (() => { try { return JSON.parse(localStorage.me) || {}; } catch (err) { return {}; } })();
$('name').maxLength = NAME_LENGTH;
$('name').value = cleanName(saved.name);
const first = COLORS.some((c) => c.i === saved.color) ? saved.color : COLORS[Math.floor(Math.random() * COLORS.length)].i;
$('colors').append(...COLORS.map((c) => {
  const label = document.createElement('label'), input = document.createElement('input'), dot = document.createElement('span');
  Object.assign(input, { type: 'radio', name: 'color', value: c.i, checked: c.i === first });
  input.setAttribute('aria-label', c.name);
  dot.style.background = c.color;
  label.append(input, dot);
  return label;
}));

$('code').addEventListener('input', () => {
  $('code').value = $('code').value.replace(/\D/g, '').slice(0, 4);
  $('join-error').textContent = '';
});

// Must be called straight from a tap: iPhones only show the prompt then. Their answer also covers
// the games, because those run inside this page.
function askForMotion() {
  const Motion = window.DeviceMotionEvent;
  if (Motion && typeof Motion.requestPermission === 'function') return Motion.requestPermission().catch(() => {});
  return Promise.resolve();
}

$('join-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const code = $('code').value;
  if (code.length !== 4) {
    $('join-error').textContent = 'Enter the 4 digits shown on the TV.';
    $('code').focus();
    return;
  }
  const me = { name: cleanName($('name').value), color: Number(new FormData($('join-form')).get('color')) };
  const motion = askForMotion();
  if (document.activeElement) document.activeElement.blur();
  try { localStorage.me = JSON.stringify(Object.assign({}, saved, me)); } catch (err) { /* storage blocked */ }
  $('join-error').textContent = '';
  $('join-button').disabled = true;
  $('join-button').textContent = 'Joining';
  await motion;
  const { startPhone } = await import('./phone.js?v=8');
  startPhone(code, me, {
    joined() {
      // So a refresh keeps the code filled in.
      const url = new URL(location.href);
      url.searchParams.set('code', code);
      history.replaceState(null, '', url);
    },
    view: show,
    ended(why) {
      show('join');
      $('join-button').disabled = false;
      $('join-button').textContent = 'Join';
      $('join-error').textContent = errors[why];
    },
  });
});

$('be-tv').addEventListener('click', beTv);

// ---- Which screen is this? ----

const params = new URLSearchParams(location.search), preset = params.get('code');
const kind = screenKind(navigator, matchMedia('(pointer: coarse)').matches);
// A tablet can be propped up for everyone to see, but nobody crowds around a phone.
$('be-tv').hidden = kind === 'phone' && Math.min(screen.width, screen.height) < 600;
$('not-tv').hidden = kind !== 'computer';

// Set once this tab has hosted, so refreshing a computer mid-party brings the party back.
const hosted = () => { try { return !!sessionStorage.partyCode; } catch (err) { return false; } };

$('ask-tv').addEventListener('click', beTv);
$('ask-join').addEventListener('click', () => { show('join'); $('code').focus(); });
$('not-tv').addEventListener('click', () => {
  try { delete sessionStorage.partyCode; } catch (err) { /* storage blocked */ }
  location.reload();
});
// An unfamiliar TV can end up here too, with only a remote.
$('ask').addEventListener('keydown', (event) => {
  if (/^Arrow(Left|Up)$/.test(event.key)) $('ask-tv').focus();
  else if (/^Arrow(Right|Down)$/.test(event.key)) $('ask-join').focus();
  else return;
  event.preventDefault();
});

if (params.has('tv') || kind === 'tv') beTv();
else if (/^\d{4}$/.test(preset || '')) { $('code').value = preset; show('join'); }
else if (kind === 'phone') show('join');
else if (hosted()) beTv();
else { show('ask'); $('ask-tv').focus(); }
