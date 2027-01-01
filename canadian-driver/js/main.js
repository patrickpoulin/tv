// Front page: either become the big screen, or join one with its code.
// Everything the TV loads (all but controller.js and tilt.js) must run in the old Chrome built into
// Samsung TVs, back to version 69: no ?. or ??, .at(), replaceChildren() or Object.fromEntries().
import { askForMotion } from './tilt.js?v=3';
import { COLORS, NAME_LENGTH, cleanName } from './players.js?v=3';
import { offerFullScreen, openAlone } from '../../party/alone.js?v=1';

const $ = (id) => document.getElementById(id);
const errors = {
  'no-room': 'No race has that code. Check the big screen and try again.',
  full: 'That race already has four players.',
  blocked: 'Found the race, but couldn’t connect to it. Put this phone on the same Wi-Fi as the big screen.',
  offline: 'Couldn’t reach the join service. Check your internet connection and try again.',
};

// Name and colour, remembered from last time on this phone.
const saved = (() => { try { return JSON.parse(localStorage.me) || {}; } catch { return {}; } })();
$('name').maxLength = NAME_LENGTH;
$('name').value = cleanName(saved.name);
const firstPick = COLORS[saved.color] ? saved.color : Math.floor(Math.random() * COLORS.length);
$('colors').append(...COLORS.map((c, i) => {
  const label = document.createElement('label'), input = document.createElement('input');
  Object.assign(input, { type: 'radio', name: 'color', value: i, checked: i === firstPick });
  input.setAttribute('aria-label', c.name);
  label.style.setProperty('--c', c.color);
  label.append(input);
  return label;
}));

const preset = new URLSearchParams(location.search).get('code');
if (/^\d{4}$/.test(preset || '')) $('code').value = preset;
else if (matchMedia('(min-width: 800px) and (hover: hover)').matches) $('host').focus(); // Enter starts it

$('host').addEventListener('click', async () => {
  $('host').disabled = true;
  try {
    const { startHost } = await import('./host.js?v=3');
    show('screen');
    startHost();
    offerFullScreen();
  } catch (err) {
    console.error(err);
    if (window.party) { window.party.exit(); return; }
    show('home');
    $('host').disabled = false;
    $('host-error').textContent = 'This screen’s browser can’t show the race. Try a computer connected to the TV.';
  }
});

$('code').addEventListener('input', () => {
  $('code').value = $('code').value.replace(/\D/g, '').slice(0, 4);
  $('join-error').textContent = '';
});

$('join').addEventListener('submit', async (event) => {
  event.preventDefault();
  const code = $('code').value;
  if (code.length !== 4) {
    $('join-error').textContent = 'Enter the 4 digits shown on the big screen.';
    $('code').focus();
    return;
  }
  const me = { name: cleanName($('name').value), color: Number(new FormData($('join')).get('color')) };
  const motion = askForMotion(); // before anything else, while the tap still counts
  if (document.activeElement) document.activeElement.blur();
  try { if (!window.party) localStorage.me = JSON.stringify(me); } catch { /* storage blocked */ }
  $('join-button').disabled = true;
  $('join-button').textContent = 'Joining';
  const reset = (message) => {
    $('join-button').disabled = false;
    $('join-button').textContent = 'Join';
    $('join-error').textContent = message;
  };
  const allowed = await motion;
  const { startController } = await import('./controller.js?v=3');
  startController(code, me, allowed, {
    joined: () => show('controller'),
    failed: (why) => { if (window.party) window.party.exit(why); else { show('home'); reset(errors[why]); } },
  });
});

function show(id) {
  for (const section of ['home', 'screen', 'controller']) $(section).hidden = section !== id;
  document.body.dataset.view = id;
}

// In a party everyone has already joined, so go straight in.
if (window.party) {
  if (window.party.tv) $('host').click();
  else {
    $('code').value = window.party.code;
    $('name').value = window.party.name;
    const mine = document.querySelector(`#colors [value="${window.party.color}"]`);
    if (mine) mine.checked = true;
    $('join').dispatchEvent(new Event('submit', { cancelable: true }));
  }
} else openAlone($('host'));
