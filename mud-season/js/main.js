// Front page: either become the big screen, or join one with its code.
// Everything the TV loads (all but phone.js and tilt.js) must run in the old Chrome built into
// Samsung TVs, back to version 69: no ?. or ??, .at(), replaceChildren() or Object.fromEntries().
import { askForMotion } from './tilt.js?v=3';
import { COLORS, NAME_LENGTH, cleanName } from './players.js?v=3';
import { offerFullScreen, openAlone } from '../../party/alone.js?v=1';

const $ = (id) => document.getElementById(id);
const errors = {
  'no-room': 'No race has that code. Check the TV and try again.',
  full: 'That race already has four riders.',
  blocked: 'Found the race, but couldn’t connect to it. Put this phone on the same Wi-Fi as the TV.',
  offline: 'Couldn’t reach the join service. Check your internet connection and try again.',
};

// Name and colour are shared with the other games on this site; leave the rest of `me` alone.
const read = (key) => { try { return localStorage[key]; } catch (err) { return undefined; } };
const saved = (() => { try { return JSON.parse(read('me')) || {}; } catch (err) { return {}; } })();
$('name').maxLength = NAME_LENGTH;
$('name').value = cleanName(saved.name);
const firstPick = COLORS[saved.color] ? saved.color : Math.floor(Math.random() * COLORS.length);
$('colors').append(...COLORS.map((c, i) => {
  const label = document.createElement('label'), input = document.createElement('input'), dot = document.createElement('span');
  Object.assign(input, { type: 'radio', name: 'color', value: i, checked: i === firstPick });
  input.setAttribute('aria-label', c.name);
  dot.style.background = c.color;
  label.append(input, dot);
  return label;
}));
if (read('mudBalance') === 'buttons') $('by-buttons').checked = true;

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
  const form = new FormData($('join')), balance = form.get('balance');
  const me = { name: cleanName($('name').value), color: Number(form.get('color')) };
  // Before anything else, while the tap still counts. No need to ask someone who wants buttons.
  const motion = balance === 'tilt' ? askForMotion() : Promise.resolve(false);
  if (document.activeElement) document.activeElement.blur();
  try { if (!window.party) localStorage.me = JSON.stringify(Object.assign({}, saved, me)); localStorage.mudBalance = balance; } catch (err) { /* storage blocked */ }
  $('join-error').textContent = '';
  $('join-button').disabled = true;
  $('join-button').textContent = 'Joining';
  const allowed = await motion;
  const { startPhone } = await import('./phone.js?v=3');
  startPhone(code, me, balance, allowed, {
    joined: () => show('pad'),
    failed(why) {
      if (window.party) { window.party.exit(why); return; }
      show('home');
      $('join-button').disabled = false;
      $('join-button').textContent = 'Join';
      $('join-error').textContent = errors[why];
    },
  });
});

function show(id) {
  for (const section of ['home', 'screen', 'pad']) $(section).hidden = section !== id;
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
