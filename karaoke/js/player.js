// YouTube's own player on the TV. Its rules: nothing may cover it, and it only plays while it's showing.
// The TV loads this, so no ?. or ??.
const SLOW = 15000; // ms without a picture before offering help

// A song is lined up while its singer gets ready, because YouTube says then if it can't play here.
// Asked to play one straight away, it may say nothing.
// Events: ready(), playing(), paused(), ended(), refused(code), stuck(), missing()
export function createPlayer(box, events) {
  let player = null, ready = false, wanted = null, going = false, began = false, timer = null;

  function load() {
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => { script.remove(); events.missing(); setTimeout(load, 5000); };
    document.head.append(script);
  }
  window.onYouTubeIframeAPIReady = () => {
    const spot = document.createElement('div');
    box.append(spot);
    player = new window.YT.Player(spot, {
      width: '100%', height: '100%',
      playerVars: { playsinline: 1, rel: 0, iv_load_policy: 3, origin: location.origin },
      events: {
        onReady() { ready = true; events.ready(); if (wanted) { player.cueVideoById(wanted); if (going) play(wanted); } },
        onStateChange(e) {
          if (!wanted || !going) return;
          if (e.data === 1) { began = true; clearTimeout(timer); events.playing(); }
          // The last video can still report in after a new one is asked for, so wait for this one to begin.
          else if (e.data === 2 && began) events.paused();
          else if (e.data === 0 && began) { wanted = null; going = false; events.ended(); }
        },
        onError(e) { if (wanted) { clearTimeout(timer); events.refused(e.data); } },
        onAutoplayBlocked() { if (going && !began) events.stuck(); },
      },
    });
  };
  load();

  function cue(id) {
    clearTimeout(timer);
    wanted = id;
    going = began = false;
    if (ready) player.cueVideoById(id);
  }
  function play(id) {
    if (wanted !== id) cue(id);
    going = true;
    if (!ready) return;
    clearTimeout(timer);
    timer = setTimeout(events.stuck, SLOW);
    player.playVideo();
  }
  return {
    cue,
    play,
    stop() { wanted = null; going = false; clearTimeout(timer); if (ready) player.stopVideo(); },
    pause() { if (ready) player.pauseVideo(); },
    resume() { if (ready) player.playVideo(); },
    again() { if (ready && began) { player.seekTo(0, true); player.playVideo(); } },
    get began() { return began; },
  };
}
