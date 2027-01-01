// For a game's own page, opened without a party: a TV starts the game by itself, and a phone isn't
// asked whether it's the big screen. Computers and tablets keep both choices.
// The TV loads this, so no ?. or ??, .at(), replaceChildren() or Object.fromEntries().
import { screenKind } from './screen.js?v=9';

let unpressed = false; // the game started without anyone pressing anything

// `hostButton` starts the game on this screen. Phones hide the part of the page it's in, and the
// form's "Playing on this phone?".
export function openAlone(hostButton) {
  const kind = screenKind(navigator, matchMedia('(pointer: coarse)').matches);
  if (kind === 'tv') { unpressed = true; hostButton.click(); }
  if (kind === 'phone' && Math.min(screen.width, screen.height) < 600) {
    hostButton.parentElement.hidden = true;
    document.querySelector('#join h2').hidden = true;
  }
}

// Browsers allow full screen and sound only after a press, so a TV that started by itself asks for
// one. Call this once the game is on the screen. It does nothing if someone pressed the button.
export function offerFullScreen() {
  if (!unpressed) return;
  unpressed = false;
  const button = document.createElement('button');
  button.id = 'full-screen';
  button.type = 'button';
  button.textContent = 'Press OK for full screen and sound';
  button.style.cssText = 'position:fixed;z-index:99;top:2vh;left:50%;transform:translateX(-50%);width:auto;margin:0;padding:.5em 1.1em .6em;border:0;border-radius:.5em;background:#ffc52e;color:#241a00;font-size:1.7vw;line-height:1.2;white-space:nowrap;outline:0;box-shadow:0 0 0 .2vw #241a00;cursor:pointer';
  button.addEventListener('click', () => {
    button.remove();
    const page = document.documentElement;
    const full = !document.fullscreenElement && page.requestFullscreen && page.requestFullscreen(); // older browsers return no promise
    if (full) full.catch(() => {});
  });
  document.body.append(button);
  button.focus();
}
