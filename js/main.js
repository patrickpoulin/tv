// Front page: either become the big screen, or join one with its code.
import { askForMotion } from './tilt.js';

const $ = (id) => document.getElementById(id);
const errors = {
  'no-room': 'No race has that code. Check the big screen and try again.',
  full: 'That race already has four players.',
  blocked: 'Found the race, but couldn’t connect to it. Put this phone on the same Wi-Fi as the big screen.',
  offline: 'Couldn’t reach the join service. Check your internet connection and try again.',
};

const preset = new URLSearchParams(location.search).get('code');
if (/^\d{4}$/.test(preset || '')) $('code').value = preset;
else if (matchMedia('(min-width: 800px) and (hover: hover)').matches) $('host').focus(); // lets a TV remote just press OK

$('host').addEventListener('click', async () => {
  $('host').disabled = true;
  try {
    const { startHost } = await import('./host.js');
    show('screen');
    startHost();
  } catch (err) {
    console.error(err);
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
  const motion = askForMotion(); // before anything else, while the tap still counts
  $('code').blur();
  $('join-button').disabled = true;
  $('join-button').textContent = 'Joining';
  const reset = (message) => {
    $('join-button').disabled = false;
    $('join-button').textContent = 'Join';
    $('join-error').textContent = message;
  };
  const allowed = await motion;
  const { startController } = await import('./controller.js');
  startController(code, allowed, {
    joined: () => show('controller'),
    failed: (why) => { show('home'); reset(errors[why]); },
  });
});

function show(id) {
  for (const section of ['home', 'screen', 'controller']) $(section).hidden = section !== id;
  document.body.dataset.view = id;
}
