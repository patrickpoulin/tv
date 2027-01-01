// Front page: either become the big screen, or join one with its code.
// Everything the TV loads (all but phone.js) must run in the old Chrome built into Samsung TVs,
// back to version 69: no ?. or ??, .at(), replaceChildren() or Object.fromEntries().
import { NAME_LENGTH, cleanName } from './net.js?v=2';
import { logo } from './art.js?v=2';
import { offerFullScreen, openAlone } from '../../party/alone.js?v=1';

const $ = (id) => document.getElementById(id);
const errors = {
  'no-room': 'No Hopscotch game has that code. Check the TV and try again.',
  full: 'That game already has eight players.',
  blocked: 'Found the game, but couldn’t connect to it. Put this phone on the same Wi-Fi as the TV.',
  offline: 'Couldn’t reach the join service. Check your internet connection and try again.',
  left: '',
};

$('logo').innerHTML = logo();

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
    const { startHost } = await import('./host.js?v=2');
    show('hall');
    startHost();
    offerFullScreen();
  } catch (err) {
    console.error(err);
    if (window.party) { window.party.exit(); return; }
    show('home');
    $('host').disabled = false;
    $('host-error').textContent = `This TV’s browser can’t run the game. Try a computer connected to the TV. (${err.message})`;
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
  const { startPhone } = await import('./phone.js?v=2');
  startPhone(code, name, {
    joined: () => show('phone'),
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
  for (const section of ['home', 'hall', 'phone']) $(section).hidden = section !== id;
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
