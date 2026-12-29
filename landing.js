// The first digit of a code says which game it belongs to. Each game only hands out
// codes from its own range. Anything not listed goes to Canadian Driver (1000 to 4999).
const GAMES = { 0: 'bingo/', 5: 'cards/', 6: 'cards/', 7: 'goat-rodeo/', 8: 'mud-season/', 9: 'clatter/' };

const code = document.getElementById('code');
const error = document.getElementById('join-error');

code.addEventListener('input', () => {
  code.value = code.value.replace(/\D/g, '').slice(0, 4);
  error.textContent = '';
});

document.getElementById('join').addEventListener('submit', (event) => {
  if (code.value.length === 4) { // the form takes the code to the game's page
    event.target.action = GAMES[code.value[0]] || 'canadian-driver/';
    return;
  }
  event.preventDefault();
  error.textContent = 'Enter the 4 digits shown on the big screen.';
  code.focus();
});

// Lets a TV remote just press OK.
if (matchMedia('(min-width: 800px) and (hover: hover)').matches) {
  document.querySelector('.game').focus({ preventScroll: true });
}

// Keep the words under every poster the same height, however they wrap, so the
// posters and their borders line up. In script because older TVs have no subgrid.
const about = Array.from(document.querySelectorAll('.about'));
function lineUp() {
  about.forEach((el) => { el.style.minHeight = ''; });
  const tallest = Math.max(...about.map((el) => el.getBoundingClientRect().height));
  about.forEach((el) => { el.style.minHeight = `${tallest}px`; });
}
lineUp();
addEventListener('resize', lineUp);
if (document.fonts) document.fonts.ready.then(lineUp);
