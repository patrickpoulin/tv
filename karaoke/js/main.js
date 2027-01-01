// Front page: either become the TV, or join one with its code.
// Everything the TV loads (all but phone.js, catalog.js, songs.js and starter.js) must run in the old
// Chrome built into Samsung TVs, back to version 69: no ?. or ??, .at(), replaceChildren() or Object.fromEntries().
import { NAME_LENGTH, cleanName } from './net.js?v=3';
import { offerFullScreen, openAlone } from '../../party/alone.js?v=1';

const $ = (id) => document.getElementById(id);
const errors = {
  'no-room': 'No karaoke night has that code. Check the TV and try again.',
  full: 'That karaoke night is full.',
  silent: 'The TV didn’t answer. Check that it still shows the code, and try again.',
  blocked: 'Found the TV, but couldn’t connect to it. Put this phone on the same Wi-Fi.',
  offline: 'Couldn’t reach the join service. Check your internet connection and try again.',
  left: '',
};

// The name is shared with the games on this site; leave the rest of `me` alone.
const saved = (() => { try { return JSON.parse(localStorage.me) || {}; } catch (err) { return {}; } })();
$('name').maxLength = NAME_LENGTH;
$('name').value = cleanName(saved.name);

const preset = new URLSearchParams(location.search).get('code');
if (/^\d{4}$/.test(preset || '')) { $('code').value = preset; document.body.dataset.invited = ''; }
else if (matchMedia('(min-width: 800px) and (hover: hover)').matches) $('host').focus(); // Enter starts it

$('host').addEventListener('click', async () => {
  $('host').disabled = true;
  try {
    const { startHost } = await import('./host.js?v=3');
    show('tv');
    startHost();
    offerFullScreen();
  } catch (err) {
    console.error(err);
    if (window.party) { window.party.exit(); return; }
    show('home');
    $('host').disabled = false;
    $('host-error').textContent = `This TV’s browser can’t run karaoke. Try a computer connected to the TV. (${err.message})`;
  }
});

$('code').addEventListener('input', () => {
  $('code').value = $('code').value.replace(/\D/g, '').slice(0, 4);
  $('join-error').textContent = '';
});

$('join').addEventListener('submit', async (event) => {
  event.preventDefault();
  const code = $('code').value, name = cleanName($('name').value);
  const wrong = code.length !== 4 ? ['code', 'Enter the 4 digits shown on the TV.'] : !name ? ['name', 'Add your name, so the TV can call you up.'] : null;
  if (wrong) { $('join-error').textContent = wrong[1]; $(wrong[0]).focus(); return; }
  if (document.activeElement) document.activeElement.blur();
  try { if (!window.party) localStorage.me = JSON.stringify(Object.assign({}, saved, { name })); } catch (err) { /* storage blocked */ }
  $('join-error').textContent = '';
  const ready = (on) => { $('join-button').disabled = !on; $('join-button').textContent = on ? 'Join' : 'Joining'; };
  ready(false);
  try {
    const { startPhone } = await import('./phone.js?v=3');
    startPhone(code, name, {
      joined: () => show('phone'),
      ended(why) {
        if (window.party) { window.party.exit(why); return; }
        show('home');
        ready(true);
        $('join-error').textContent = errors[why];
      },
    });
  } catch (err) {
    console.error(err);
    if (window.party) { window.party.exit(); return; }
    ready(true);
    $('join-error').textContent = 'Something didn’t load. Check your internet connection and try again.';
  }
});

function show(id) {
  for (const section of ['home', 'tv', 'phone']) $(section).hidden = section !== id;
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
