// Loaded by every game. Inside a party, `window.party` tells the game who's playing and swaps in
// the party's connection. On its own, a game page has no `party` and works with its own code.
(function () {
  var shell = null;
  try { shell = window.parent !== window && window.parent.partyShell; } catch (err) { /* framed by some other site */ }
  window.party = shell ? shell() : null;
  if (!window.party) return;
  window.Peer = window.party.Peer;
  // The party page looks after full screen, or the game would cover the party's own buttons.
  Element.prototype.requestFullscreen = function () { return Promise.reject(new Error('The party handles full screen')); };
  // The game starts by itself, so don't flash its front page.
  document.getElementById('home').style.visibility = 'hidden';
})();
