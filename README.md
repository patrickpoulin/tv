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

## Not Uno

A color-matching card game for two to ten, in `cards/`. The TV is the table, and each hand is on its owner's phone.

1. On the TV, pick **Not Uno**, then **Set the table here**. It shows a 4-digit code.
2. On each phone, open the same site, type the code, add a name and tap **Join**. Anyone who joins mid-round is dealt in on the next one.
3. The first player picks what to play to (500, 200 or a single round) and taps **Deal**.

Match the last card by color, or by number or symbol, or play a wild. The tablecloth and every phone turn the color in play, and each color also has its own shape. If you can't or don't want to play, draw a card; if it fits, you may play it straight away.

- Down to one card? Tap **Last card!** as you play your second-to-last card or right after. If someone taps **Catch** first, you draw two.
- **Wild +4** is only allowed when you have no card of the color in play, but nobody stops you bluffing. The next player can challenge: if you were bluffing you draw 4, and if not they draw 6.
- Whoever goes out scores everyone else's cards: face value for numbers, 20 for skip, reverse and +2, and 50 for wilds.

A phone that locks or drops out gets its hand back when it returns. If its turn comes up while it's away, the table waits 15 seconds, then draws for it. Refreshing the TV ends the game.

## Bingo

75-ball bingo for one to twelve, in `bingo/`. The TV is the caller, and each player's card is on their phone.

1. On the TV, pick **Bingo**, then **Call the numbers here**. It shows a 4-digit code.
2. On each phone, open the same site, type the code, add a name and tap **Join**. Pick an ink color if you like. Anyone who joins mid-game gets a card with the numbers so far already marked.
3. The first player picks what wins (any line, four corners, a big X or the full card) Beginner or Advanced, and how fast to call (every 10, 7 or 4 seconds), then taps **Start**. They can also pause.

Tap each number on your card as it's called. Only called numbers can be marked, and nobody points out one you missed. When your card is complete a **Bingo!** button appears; tap it before someone else does. The calling stops, and anyone else who has bingo gets six seconds to share the win.

In Beginner the TV shows every number called so far. In Advanced it shows only the current number, the one before it, and everyone's cards. Either way, a card with one to go starts moving and takes over the middle of the screen for a moment.

The TV calls the numbers out loud, and a bingo gets a party with its own tune. The results screen keeps the code up, so new players can join between games. Click **Sound on** or press M to mute it. A phone that drops out gets its card back when it returns. Refreshing the TV ends the game.

## Clatter

A dice game for one to eight, in `clatter/`. The dice land on the TV, and everyone rolls and scores from their phone.

1. On the TV, pick **Clatter**, then **Roll the dice here**. It shows a 4-digit code.
2. On each phone, open the same site, type the code, add a name and tap **Join**. Pick a color if you like. Anyone who joins in the first round plays at the end of it; after that they wait for the next game.
3. The first player picks a full game (12 turns each) or a quick one (6 turns, so half the boxes stay empty), then taps **Start**.

On your turn, tap **Roll**. Tap any dice you want to keep and roll the rest, up to three rolls in all. Then pick a box on your scorecard. Each box can be used once, and if nothing fits you have to put a zero somewhere.

| Box | Needs | Points |
| --- | --- | --- |
| Ones to Sixes | Any of that number | Their total |
| Trio + Duo | Three alike and a pair (five alike counts) | 25 |
| Quartet | Four alike | 30 |
| Short Riff | Four in a row | 20 |
| Long Riff | Five in a row | 40 |
| Clatter | All five alike | 60 |
| Noise | Anything | Total of all five dice |

Reach 60 in the number boxes and you get an encore, 30 extra points.

If a phone drops out on its turn, the table waits about 20 seconds, then plays that turn for it. If someone takes longer than 45 seconds, the first player can finish the turn for them. The first player can also end the game early. Refreshing the TV ends the game.

## Mud Season

Side-on dirt bike racing for one to four, in `mud-season/`. Each rider gets a strip of the TV, and the phone balances the bike.

1. On the TV, pick **Mud Season**, then **Show the race here**. It shows a 4-digit code.
2. On each phone, open the same site, type the code, add a name, pick a bike color and choose how to balance: **Tilt** or **Buttons**. Then tap **Join**. iPhones ask for motion access for tilt; allow it. You can switch between races.
3. The first player picks one of three tracks, says whether computer riders fill the empty places, and taps **Start race**. Two laps.

Hold the phone sideways. **Gas** goes, and **Turbo** goes faster but heats the engine; fill the heat bar and it cuts out for a few seconds. **Up a lane** and **Down a lane** steer round trouble.

Leaning is the balance. With tilt, the phone is the bike: lift its right end to lean back, drop it to lean forward. With buttons, use **Back** and **Forward**.

- On the ground, leaning back lifts the front wheel. You need it up to cross a log. Hold it too long and you go over backwards.
- In the air, leaning turns the bike. Land matching the slope and you get a push of speed; land badly and you crash. A full flip gives a bigger push and cools the engine.
- Mud slows you down, and blue meltwater cools the engine at once.
- After a crash, tap **Gas** quickly to get up sooner.

The race ends when every player has finished, 45 seconds after the first one does, or after four minutes. On a computer, the arrow keys balance and change lanes, Space is gas and Shift is turbo.

## Goat Rodeo

A maze battle for one to four, in `goat-rodeo/`. Everyone is a goat in the same hedge maze on the TV, and the last one standing wins the round.

1. On the TV, pick **Goat Rodeo**, then **Open the garden**. It shows a 4-digit code.
2. On each phone, open the same site, type the code, add a name, pick a color and tap **Join**. Anyone who joins during a game takes over a computer goat at the next round.
3. The first player picks how many rounds it takes to win (2, 3 or 5), says whether computer goats fill the empty places, and taps **Start**. Someone playing alone always gets at least one.

Hold the phone sideways. Slide your thumb anywhere on the left to turn; your goat keeps going until it meets a hedge. Tap the right to charge.

- Three cabbages earn one charge: a fast dash in a straight line. It breaks through one hedge, which stays broken, and leaves a goat it hits dizzy.
- The hat makes you huge for eight seconds. Touch another goat and it's out. A goat that charges you knocks the hat off instead.
- Touching a goose puts you out, unless you're charging or wearing the hat. More geese arrive as the round goes on, and after 70 seconds they get fast.
- Goats that are evenly matched just bounce off each other.

Every round grows a new maze. If only computer goats are left, the round speeds up. If a phone drops out, its goat looks after itself until the phone returns. On a computer, use the arrow keys and Space.

## Adding a game

1. Give it its own folder with an `index.html`. Libraries and fonts are in `vendor/`.
2. Copy the `<a class="game">` block in the front page's `index.html`, with a 2000×1125 poster in the game's folder.
3. If it uses 4-digit codes, pick a first digit nobody else uses, hand out only codes starting with it, and add it to `GAMES` in `landing.js`. The front page then opens `your-game/?code=1234`. Bingo uses 0, Canadian Driver 1 to 4, Not Uno 5 and 6, Goat Rodeo 7, Mud Season 8 and Clatter 9, so the next game needs some of theirs.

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
| `cards/js/rules.js` | The card game's rules. No display or network code. |
| `cards/js/host.js`, `cards/js/sound.js` | The TV: runs the game, draws the table, and sends each phone only its own cards |
| `cards/js/phone.js`, `cards/js/layout.js` | The hand on the phone |
| `cards/js/art.js` | The card faces, drawn as SVG. The card game's title font is Bagel Fat One (OFL), in `cards/fonts/`. |
| `cards/js/net.js` | The card game's rooms and codes |
| `bingo/js/rules.js` | Bingo's rules: cards, patterns, calling and claiming. No display or network code. |
| `bingo/js/host.js`, `bingo/js/sound.js` | The TV: calls the numbers, checks claims, and draws the board |
| `bingo/js/party.js` | The winner's song, written out as notes |
| `bingo/voice/caller.mp3`, `bingo/js/clips.js` | The caller's voice, all in one file, and where each phrase is in it. It's synthetic, made with [Chatterbox](https://github.com/resemble-ai/chatterbox) (MIT) and its built-in voice. |
| `bingo/js/phone.js` | The card on the phone |
| `bingo/js/art.js` | Balls, cards and ink colors. The title font is Alfa Slab One (OFL), in `bingo/fonts/`. |
| `bingo/js/net.js` | Bingo's rooms and codes |
| `clatter/js/rules.js` | Clatter's rules: rolling, scoring and turns. The boxes and their points are the `BOXES` list. No display or network code. |
| `clatter/js/host.js`, `clatter/js/sound.js` | The TV: rolls the dice, keeps score, and draws the table |
| `clatter/js/phone.js` | The dice and scorecard on the phone |
| `clatter/js/art.js` | Dice and player colors. The title font is Bowlby One (OFL), in `clatter/fonts/`. |
| `clatter/js/net.js` | Clatter's rooms and codes |
| `mud-season/js/sim/` | Tracks, bike handling, race rules and computer riders. No display code. Handling numbers are in `TUNING` in `bike.js`; the tracks are the `TRACKS` lists in `track.js`. |
| `mud-season/js/host.js`, `mud-season/js/render.js`, `mud-season/js/sound.js` | The TV: running the race, drawing it, and its sounds (all generated, no audio files) |
| `mud-season/js/art.js` | Bikes, riders and scenery, drawn in code. The title font is Shrikhand (OFL), in `mud-season/fonts/`. |
| `mud-season/js/music.js` | The race and menu tunes, written out as notes |
| `mud-season/js/phone.js`, `mud-season/js/tilt.js` | The phone |
| `mud-season/js/net.js` | Mud Season's rooms and codes |
| `goat-rodeo/js/sim/` | The maze, the round's rules and the computer goats. No display code. Speeds and timings are in `TUNING` in `round.js`. |
| `goat-rodeo/js/host.js`, `goat-rodeo/js/render.js`, `goat-rodeo/js/sound.js` | The TV: running the rounds, drawing them, and the sounds (all generated, no audio files) |
| `goat-rodeo/js/art.js` | Goats, geese, hedges and the hat, drawn in code. The title font is Rammetto One (OFL), in `goat-rodeo/fonts/`. |
| `goat-rodeo/js/music.js` | The chase and menu tunes, written out as notes |
| `goat-rodeo/js/phone.js` | The phone |
| `goat-rodeo/js/net.js` | Goat Rodeo's rooms and codes |
| `vendor/` | Shared by all the games: three.js 0.188, PeerJS 1.5.5 (converted with `esbuild --target=chrome69` for older TVs), qrcode-generator 2.0.4 (all MIT) and Barlow Condensed (OFL) |

Browsers keep files for about ten minutes, and TVs have no hard refresh. When you change the card game, raise the number in every `?v=`: `sed -i 's/?v=6/?v=7/' index.html cards/index.html cards/js/*.js cards/css/style.css`. For Bingo: `sed -i 's/?v=2/?v=3/' bingo/index.html bingo/js/*.js` and `sed -i 's|bingo/?v=2|bingo/?v=3|' index.html`, and the same with `clatter` for Clatter, which is on 1. Mud Season is also on 1, with files one folder deeper: `sed -i 's/?v=1/?v=2/' mud-season/index.html mud-season/js/*.js mud-season/js/sim/*.js` and `sed -i 's|mud-season/?v=1|mud-season/?v=2|' index.html`. Goat Rodeo is on 1 too and works the same way, with `goat-rodeo` in place of `mud-season`.

Run the tests with `npm test`. To work on it, `npm start` serves it on port 8080. Phones only share motion data with HTTPS pages, so test tilt on the published site. To test the card game with several players on one computer, open each in a separate private window or browser, because a browser keeps one seat.
