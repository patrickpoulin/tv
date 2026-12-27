# TV Games

Games for one big screen, with phones as the controllers. They run entirely in the browser and are hosted on GitHub Pages. The front page (`index.html`, `landing.css`, `landing.js`) lists the games and takes join codes; each game has its own folder.

## Canadian Driver

A kart race with phones as the steering wheels, in `canadian-driver/`.

1. Open the site on a TV or a computer everyone can see, pick **Canadian Driver**, then **Show the race here**. It shows a 4-digit code.
2. On each phone, open the same site, type the code, add a name, pick a kart color and tap **Join**. If someone already has that color, you get the next free one. iPhones ask for motion access; allow it. Up to four can play.
3. The first player taps **Start race**. Three laps.

Hold the phone sideways and turn it like a wheel. Hold **Gas** to go; **Brake** slows you, then reverses. Hold **Drift** while turning to slide round tight corners. Hold it long enough for the sparks to turn blue, then orange, and letting go gives a short burst of speed.

Two water crossings cut the whole track, each with a ramp on half the road. Follow the yellow arrows. Miss the ramp, or take it too slowly, and you get a soaking, then restart just before it.

Sound plays from the big screen. Click **Sound on** or press M there to turn off the music, and again to turn off everything.

Phones without a motion sensor get steering buttons. On a computer, the arrow keys drive and Space drifts.

Phones and the big screen should be on the same Wi-Fi. They talk directly to each other over WebRTC; [PeerJS](https://peerjs.com)'s free public server is only used to introduce them.

## Adding a game

1. Give it its own folder with an `index.html`. Libraries and fonts are in `vendor/`.
2. Copy the `<a class="game">` block in the front page's `index.html`, with a 2000×1125 poster in the game's folder.
3. If it uses 4-digit codes, pick a first digit nobody else uses, hand out only codes starting with it, and add it to `GAMES` in `landing.js`. The front page then opens `your-game/?code=1234`. Canadian Driver uses 1 to 4.

## Hosting

There is no build step. In the repository, go to Settings → Pages, choose **Deploy from a branch**, and pick the branch and the `/ (root)` folder.

## Code

| Path | What it does |
| --- | --- |
| `canadian-driver/js/sim/` | Track, kart handling and race rules. No display code. Handling numbers are in `TUNING` in `kart.js`; the track is the `CORNERS` list in `track.js`, and the jumps are `JUMPS` there. |
| `canadian-driver/js/host.js`, `canadian-driver/js/render.js`, `canadian-driver/js/sound.js` | The big screen: running the race, drawing it, and its sounds (all generated, no audio files) |
| `canadian-driver/js/music.js` | The race and menu tunes, written out as notes |
| `canadian-driver/js/controller.js`, `canadian-driver/js/tilt.js` | The phone |
| `canadian-driver/js/net.js` | Rooms and codes |
| `vendor/` | Shared by all the games: three.js 0.188, PeerJS 1.5.5, qrcode-generator 2.0.4 (all MIT) and Barlow Condensed (OFL) |

Run the tests with `npm test`. To work on it, `npm start` serves it on port 8080. Phones only share motion data with HTTPS pages, so test tilt on the published site.
