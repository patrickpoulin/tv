// Front page: either become the table, or join one with its code.
// Everything the TV loads (all but phone.js and layout.js) must run in the old Chrome built into
// Samsung TVs, back to version 69: no ?. or ??, .at(), replaceChildren() or Object.fromEntries().
import { NAME_LENGTH, cleanName } from './net.js?v=8';
import { GAME_NAME } from './name.js?v=8';
import { cardFace } from './art.js?v=8';
import { offerFullScreen, openAlone } from '../../party/alone.js?v=1';

const $ = (id) => document.getElementById(id);
const errors = {
  'no-room': 'No table has that code. Check the TV and try again.',
  full: 'That table already has ten players.',
  blocked: 'Found the table, but couldn’t connect to it. Put this phone on the same Wi-Fi as the TV.',
  offline: 'Couldn’t reach the join service. Check your internet connection and try again.',
  left: '',
};

document.title = GAME_NAME;
for (const el of document.querySelectorAll('.game-name')) el.textContent = GAME_NAME;
$('fan').innerHTML = [['red', 7], ['yellow', 'skip'], ['green', 'draw2'], ['blue', 'reverse'], [null, 'wild']]
  .map(([color, kind]) => cardFace({ color, kind })).join('');

// The name is shared with the other games on this site; leave the rest of `me` alone.
const saved = (() => { try { return JSON.parse(localStorage.me) || {}; } catch { return {}; } })();
$('name').maxLength = NAME_LENGTH;
$('name').value = cleanName(saved.name);

const preset = new URLSearchParams(location.search).get('code');
if (/^\d{4}$/.test(preset || '')) $('code').value = preset;
else if (matchMedia('(min-width: 800px) and (hover: hover)').matches) $('host').focus(); // Enter starts it

$('host').addEventListener('click', async () => {
  $('host').disabled = true;
  try {
    const { startHost } = await import('./host.js?v=8');
    show('table');
    startHost();
    offerFullScreen();
  } catch (err) {
    console.error(err);
    if (window.party) { window.party.exit(); return; }
    show('home');
    $('host').disabled = false;
    $('host-error').textContent = 'This TV’s browser can’t show the table. Try a computer connected to the TV.';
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
    $('join-error').textContent = 'Enter the 4 digits shown on the TV.';
    $('code').focus();
    return;
  }
  const name = cleanName($('name').value);
  if (document.activeElement) document.activeElement.blur();
  try { if (!window.party) localStorage.me = JSON.stringify({ ...saved, name }); } catch { /* storage blocked */ }
  $('join-error').textContent = '';
  $('join-button').disabled = true;
  $('join-button').textContent = 'Joining';
  const { startPhone } = await import('./phone.js?v=8');
  startPhone(code, name, {
    joined: () => show('hand'),
    ended(why) {
      if (window.party) { window.party.exit(why); return; }
      show('home');
      $('join-button').disabled = false;
      $('join-button').textContent = 'Join';
      $('join-error').textContent = errors[why];
    },
  });
});

function show(id) {
  for (const section of ['home', 'table', 'hand']) $(section).hidden = section !== id;
  document.body.dataset.view = id;
}

// In a party everyone has already joined, so go straight in.
if (window.party) {
  if (window.party.tv) $('host').click();
  else {
    $('code').value = window.party.code;
    $('name').value = window.party.name;
    $('join').dispatchEvent(new Event('submit', { cancelable: true }));
  }
} else openAlone($('host'));
