# Annie Games

Games for one big screen, with phones as the controllers. They run entirely in the browser and are hosted on GitHub Pages. Everyone joins a party first and then picks games, each in its own folder.

## Starting a party

1. Open the site on a TV, which shows a 4-digit code straight away. A computer could be the big screen or a player, so it asks first: choose **Show the games here**. Phones and tablets go straight to the form for joining. If a screen guesses wrong, add `?tv` to the address to make it the big screen. Press **Full screen and sound** there, because browsers allow both only after a press on the screen itself.
2. On each phone, scan the QR code, or open the same site and type the code. Add a name, pick a color and tap **Join**. Up to twelve can join, at any time, and nobody has to join again for each game. iPhones ask for motion access, which the racing games need; allow it. Road Hockey and Kitchen Party ask for the camera when you play them.
3. When everyone's in, the first player taps **Pick a game**. Then anyone can pick one from their phone, or with the TV's remote.

The game starts on the TV and on every phone. The first player in the party picks its settings. To go back to the games, tap **Change game** on a phone, or press Back on the TV's remote. During a round only the first player has that button, and the racing pads and Goat Rodeo hide it so nobody hits it by mistake.

If the party is too big for a game, whoever has played least gets a place, so people who sit one out go first next time. Anyone who leaves a game stays in the party. Refreshing the TV ends the game but keeps the party and its code.

Phones and the big screen should be on the same Wi-Fi. They talk directly to each other over WebRTC; [PeerJS](https://peerjs.com)'s free public server is only used to introduce them.

## Canadian Driver

A kart race with phones as the steering wheels, in `canadian-driver/`.

The first player taps **Start race**. Up to four can play. Three laps. If someone already has your color, you get the next free one.

Hold the phone sideways and turn it like a wheel. Hold **Gas** to go; **Brake** slows you, then reverses. Hold **Drift** while turning to slide round tight corners. Hold it long enough for the sparks to turn blue, then orange, and letting go gives a short burst of speed.

Two water crossings cut the whole track, each with a ramp on half the road. Follow the yellow arrows. Miss the ramp, or take it too slowly, and you get a soaking, then restart just before it.

Sound plays from the big screen. Click **Sound on** or press M there to turn off the music, and again to turn off everything.

Phones without a motion sensor get steering buttons. On a computer, the arrow keys drive and Space drifts.

## Not Uno

A color-matching card game for two to ten, in `cards/`. The TV is the table, and each hand is on its owner's phone.

Anyone who joins mid-round is dealt in on the next one. The first player picks what to play to (500, 200 or a single round) and taps **Deal**.

Match the last card by color, or by number or symbol, or play a wild. The tablecloth and every phone turn the color in play, and each color also has its own shape. If you can't or don't want to play, draw a card; if it fits, you may play it straight away.

- Down to one card? Tap **Last card!** as you play your second-to-last card or right after. If someone taps **Catch** first, you draw two.
- **Wild +4** is only allowed when you have no card of the color in play, but nobody stops you bluffing. The next player can challenge: if you were bluffing you draw 4, and if not they draw 6.
- Whoever goes out scores everyone else's cards: face value for numbers, 20 for skip, reverse and +2, and 50 for wilds.

A phone that locks or drops out gets its hand back when it returns. If its turn comes up while it's away, the table waits 15 seconds, then draws for it. Refreshing the TV ends the game.

## Bingo

75-ball bingo for one to twelve, in `bingo/`. The TV is the caller, and each player's card is on their phone.

Pick an ink color if you like. Anyone who joins mid-game gets a card with the numbers so far already marked. The first player picks what wins (any line, four corners, a big X or the full card) Beginner or Advanced, and how fast to call (every 10, 7 or 4 seconds), then taps **Start**. They can also pause.

Tap each number on your card as it's called. Only called numbers can be marked, and nobody points out one you missed. When your card is complete a **Bingo!** button appears; tap it before someone else does. The calling stops, and anyone else who has bingo gets six seconds to share the win.

In Beginner the TV shows every number called so far. In Advanced it shows only the current number, the one before it, and everyone's cards. Either way, a card with one to go starts moving and takes over the middle of the screen for a moment.

The TV calls the numbers out loud, and a bingo gets a party with its own tune. The results screen keeps the code up, so new players can join between games. Click **Sound on** or press M to mute it. A phone that drops out gets its card back when it returns. Refreshing the TV ends the game.

## Clatter

A dice game for one to eight, in `clatter/`. The dice land on the TV, and everyone rolls and scores from their phone.

Pick a color if you like. Anyone who joins in the first round plays at the end of it; after that they wait for the next game. The first player picks a full game (12 turns each) or a quick one (6 turns, so half the boxes stay empty), then taps **Start**.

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

Before a race, choose how to balance: **Tilt** or **Buttons**. The first player picks one of three tracks, says whether computer riders fill the empty places, and taps **Start race**. Two laps.

Hold the phone sideways. **Gas** goes, and **Turbo** goes faster but heats the engine; fill the heat bar and it cuts out for a few seconds. **Up a lane** and **Down a lane** steer round trouble.

Leaning is the balance. With tilt, the phone is the bike: lift its right end to lean back, drop it to lean forward. With buttons, use **Back** and **Forward**.

- On the ground, leaning back lifts the front wheel. You need it up to cross a log. Hold it too long and you go over backwards.
- In the air, leaning turns the bike. Land matching the slope and you get a push of speed; land badly and you crash. A full flip gives a bigger push and cools the engine.
- Mud slows you down, and blue meltwater cools the engine at once.
- After a crash, tap **Gas** quickly to get up sooner.

The race ends when every player has finished, 45 seconds after the first one does, or after four minutes. On a computer, the arrow keys balance and change lanes, Space is gas and Shift is turbo.

## Goat Rodeo

A maze battle for one to four, in `goat-rodeo/`. Everyone is a goat in the same hedge maze on the TV, and the last one standing wins the round.

Anyone who joins during a game takes over a computer goat at the next round. The first player picks how many rounds it takes to win (2, 3 or 5), says whether computer goats fill the empty places, and taps **Start**. Someone playing alone always gets at least one.

Hold the phone sideways. Slide your thumb anywhere on the left to turn; your goat keeps going until it meets a hedge. Tap the right to charge.

- Three cabbages earn one charge: a fast dash in a straight line. It breaks through one hedge, which stays broken, and leaves a goat it hits dizzy.
- The hat makes you huge for eight seconds. Touch another goat and it's out. A goat that charges you knocks the hat off instead.
- Touching a goose puts you out, unless you're charging or wearing the hat. More geese arrive as the round goes on, and after 70 seconds they get fast.
- Goats that are evenly matched just bounce off each other.

Every round grows a new maze. If only computer goats are left, the round speeds up. If a phone drops out, its goat looks after itself until the phone returns. On a computer, use the arrow keys and Space.

## Hopscotch

A word game for one to eight, in `hopscotch/`. Sixteen letters are chalked on the TV and on every phone, and everyone plays at once.

The first player taps **Start**. Anyone who joins during a round is in from the next one.

Spell words by moving from letter to touching letter: beside, above, below or corner to corner. A word can't use the same square twice. Slide a finger along the word and let go, or tap the letters and then **Enter**. Going back a square undoes it.

A round is three minutes. Words need at least three letters, and Qu is one square but two letters. When time's up, any word that more than one player found is crossed out. The rest score by length, and the highest total wins.

| Letters | 3 | 4 | 5 | 6 | 7 | 8 or more |
| --- | --- | --- | --- | --- | --- | --- |
| Points | 1 | 1 | 2 | 3 | 5 | 11 |

The first player can end a round early. A phone that drops out gets its words back when it returns. Refreshing the TV ends the game.

## Road Hockey

A test of using a phone's camera as the controller, for one at a time, in `road-hockey/`. You're the goalie: the phone watches you move, and the TV shows you in the net.

1. Tap **Turn on camera** on the phone and allow it. The first time, it loads about 9 MB.
2. Stand the phone on its side by the TV, about waist high, with its screen facing you.
3. Step back until the TV can see all of you, then raise both hands to start.

A ring shows where each shot is going. Get a hand, a foot or anything else there before the ball. There are five shots at each of four speeds, with a car to let past between them. If the camera loses you, the shot is taken again. Raise both hands to play again, or change game to give someone else a turn.

The corner of the TV shows how many times a second the phone finds you, and the lag: how old your position is when the TV draws it. That covers the phone's tracking, the Wi-Fi and the wait for the next picture. It can't include the TV's own delay, and on some phones it leaves out the camera's. Saves are judged by where you were when the ball arrived, so lag doesn't cost you a save, though it can make you react late.

If tracking is slow or never finds you, tap **Try the other chip** on the phone. It switches between the graphics chip and the processor.

The video never leaves the phone. Only 13 points go to the TV: nose, shoulders, elbows, wrists, hips, knees and ankles.

## Kitchen Party

A dance game for one or two, in `kitchen-party/`. Copy Dot, the dancer on the TV, as if she's your mirror. Each player's phone watches them dance.

1. The first player picks the song on their phone: the house tune, or **Use a song from this phone** for a file you own (MP3, M4A and most others, under seven minutes). Songs from streaming apps are locked and won't work. If the big screen is a computer, it can also use a file of its own.
2. Everyone taps **Turn on camera**, stands their phone on its side by the TV, about waist high, and steps back until it can see all of them. With two, stand side by side, each in front of your own phone.
3. Raise both hands to start. The same starts another go afterwards.

The cards on the fridge show this move and the next ones. Each move lasts eight beats and is rated Cold, Warm, Hot or Sizzling. A perfect dance is 10,000 points and five stars. Being a bit late costs nothing: up to about half a second behind Dot is allowed for, which covers following along and the TV's delay. Standing still scores nothing. Long songs have a short version of about a minute and a half.

The phone works out the song's beat and which parts sound alike, and the routine is built from that, so the chorus gets the same moves each time. The file goes straight from the phone to the TV and is forgotten when the game closes. It's never uploaded. The video never leaves the phone either.

## Karaoke

In `karaoke/`. Pick it in a party like any game, or open [annie.games/karaoke](https://annie.games/karaoke/) for a karaoke night with its own code. The TV plays karaoke videos in YouTube's own player, and phones are the songbook.

1. Open the page on the TV, or on a computer and press **Start karaoke here**. Phones scan the QR code or type the code. Up to 30 can join, at any time. In a party everyone's already in, and the limit is the party's twelve.
2. On a phone, browse by artist, song or what's popular, search, or paste a YouTube link. If a song has several versions, pick one, then tap **Add to the line**.
3. The TV calls each singer up by name. They tap **Start** on their phone when they're ready. They can also pause, start over or skip, and so can the first person who joined, or anyone with the TV's remote.
4. After each song there are ten seconds for everyone to clap from their phones.

Singers take turns: whoever sang longest ago goes next, so adding five songs doesn't get you five in a row. Each person can have ten waiting.

Some channels, Sing King among them, don't let their videos play on other sites. YouTube says so when a song is lined up, so the TV moves on to another version before the singer starts, or tells them there isn't one.

YouTube's rules, which changes have to keep to: nothing may cover the player, it may only play while it's showing, ads can't be blocked, videos can't be downloaded, and the page must link to YouTube's terms and a privacy page (`privacy.html`).

### The song list

`karaoke/helper/` is a Cloudflare Worker, `annie-karaoke-songs`, that lists the videos on six karaoke channels that YouTube lets other sites play. Its address is `HELPER` in `js/catalog.js`, and the channels are `CHANNELS` in `worker.js`, with their display names in `js/songs.js`. Until it's set up, or if it's down, phones show the short list in `js/starter.js`, and pasted links still work.

It reads 500 videos every three minutes until it has them all, then starts again every two weeks, because YouTube's rules let a site keep its data for only 30 days. The phone works out artists and songs from the titles. To set it up:

1. In [Google Cloud](https://console.cloud.google.com/), make a project, turn on **YouTube Data API v3**, and create an API key. Restrict the key to that API. It's free.
2. In Cloudflare, under Workers & Pages, create an application from this repository. Name it `annie-karaoke-songs`, with the deploy command `npx wrangler deploy --config karaoke/helper/wrangler.jsonc`. Cloudflare makes its storage by itself.
3. In the Worker's settings, add the key as `YOUTUBE_KEY`, with the type Secret. Never put it in this repository.

`karaoke/tv-test.html` checks whether YouTube's player works in a TV's browser. It plays a few seconds of four songs and lists what worked.

## Adding a game

1. Give it its own folder with an `index.html`. Libraries and fonts are in `vendor/`.
2. Add it to `GAMES` in `party/games.js`, with a 2000×1125 `poster.webp` and a 1200-wide `poster-small.webp` in its folder.
3. Copy the way an existing game joins: `party/bridge.js` loaded right after PeerJS, the `window.party` block at the end of `js/main.js`, with `openAlone` and `offerFullScreen` from `party/alone.js`, the `window.party` lines in `js/net.js` and `showCode`, and a call to `window.party.playing(true or false)` on the phone as rounds start and end.
4. Add its page to search: copy the tags in the `<head>` and the “About” section from another game's `index.html`, make a 1200×630 `share.jpg`, and add the game to the list on the front page, `sitemap.xml`, `llms.txt` and `llms-full.txt`. A test checks all of these.

Inside a party a game runs in a frame. It still thinks it opens its own PeerJS room, but the party hands it a stand-in that uses the connection each phone already has. Opened directly, such as at `/bingo/`, a game still works alone with its own code: a TV starts it by itself, phones get only the form for joining, and computers choose. That is handy for testing.

## Hosting

There is no build step. In the repository, go to Settings → Pages, choose **Deploy from a branch**, and pick the branch and the `/ (root)` folder.

The site is at [annie.games](https://annie.games). The `CNAME` file sets that, so keep it.

## Relay

Some networks don't let a phone and the TV connect directly: mobile data, guest Wi-Fi, a VPN, some routers. A relay passes their messages along instead. The party uses [Cloudflare's](https://developers.cloudflare.com/realtime/turn/), which is free for the first 1,000 GB a month and then $0.05 per GB. It only carries a connection when the direct one fails, and what it carries stays encrypted. A game opened on its own doesn't use it.

Its login changes daily, so a small Cloudflare Worker in `relay/`, called `annie-games-relay`, hands it out. `RELAY` in `party/net.js` has its address; empty turns the relay off. Cloudflare deploys the Worker from this repository whenever `main` changes. To set it up again:

1. In the [Cloudflare dashboard](https://dash.cloudflare.com/?to=/:account/realtime/turn), under Realtime → TURN Server, create a key. Keep the page open: the secret is shown only once.
2. Under Workers & Pages, create an application from this repository. Name it `annie-games-relay`, with the deploy command `npx wrangler deploy --config relay/wrangler.jsonc`.
3. In the Worker's settings, add two secrets: `TURN_KEY_ID`, the Turn Token ID, and `TURN_KEY_SECRET`, the API token. The type must be Secret, because each deploy wipes plain Text values. Never put the secret in this repository.
4. Put the Worker's `workers.dev` address in `RELAY`, and raise the party's version number.

The Worker answers only pages on annie.games, but someone determined could fake that and use up the free amount. If that happens, delete the TURN key.

## Search

Each page has its own title, description, share picture and [schema.org](https://schema.org) data in its `<head>`, and an “About” section below its join form with the rules. `sitemap.xml` lists the pages for search engines; change a page's `lastmod` when its text changes. `llms.txt` and `llms-full.txt` give the same facts as plain text for AI assistants. When a game's rules change, update its “About” section and `llms-full.txt` too.

## Code

| Path | What it does |
| --- | --- |
| `party/main.js`, `party/tv.js`, `party/phone.js` | The front page: deciding which kind of screen this is, then the party on the TV and on the phone |
| `party/screen.js` | Telling a TV, a phone and a computer apart |
| `party/alone.js` | What a game's own page does on a TV or a phone when there's no party |
| `party/games.js` | The list of games, who sits out, and the party's colors |
| `party/net.js` | The party's room and code |
| `karaoke/js/line.js`, `karaoke/js/songs.js` | Karaoke's rules: whose turn is next, and reading artists and songs out of video titles |
| `karaoke/js/host.js`, `karaoke/js/player.js` | The karaoke TV, and YouTube's player on it |
| `karaoke/js/phone.js`, `karaoke/js/catalog.js` | The karaoke phone, and fetching the song list |
| `karaoke/helper/` | The Cloudflare Worker that lists the songs |
| `relay/` | The Cloudflare Worker that hands out logins for the relay |
| `party/guide.css` | The “About” section on each game's page |
| `party/wire.js`, `party/bridge.js` | How a game in a frame borrows the party's connection |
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
| `hopscotch/js/rules.js` | Hopscotch's rules: the letters, paths, checking and scoring. How common each letter is is the `BAG` list. No display or network code. |
| `hopscotch/words/words.txt` | The word list: ENABLE (public domain) plus the everyday words from [SCOWL](http://wordlist.aspell.net/), with American, British and Canadian spellings. To change what counts, add or delete a line and raise the version. |
| `hopscotch/js/host.js`, `hopscotch/js/sound.js` | The TV: the clock, checking words, the scores, and the sounds (all generated, no audio files) |
| `hopscotch/js/phone.js` | Sliding and tapping words on the phone |
| `hopscotch/js/art.js`, `hopscotch/art/` | The chalk squares and pavement. The title font is Cabin Sketch (OFL), in `hopscotch/fonts/`. |
| `hopscotch/js/net.js` | Hopscotch's rooms and codes |
| `road-hockey/js/rules.js` | Where the player stands, the shots, what counts as a save, and measuring the lag. Speeds are in `LEVELS`, everything else in `TUNING`. No display or network code. |
| `road-hockey/js/camera.js` | The camera and MediaPipe's body tracking, on the phone |
| `road-hockey/js/body.js` | The 13 points the phone sends, and turning them the right way up |
| `road-hockey/js/host.js`, `road-hockey/js/render.js`, `road-hockey/js/sound.js` | The TV: running the game, drawing it, and its sounds (all generated, no audio files). The title font is Changa One (OFL), in `road-hockey/fonts/`. |
| `road-hockey/js/phone.js` | The phone |
| `road-hockey/js/net.js` | Road Hockey's rooms and codes |
| `kitchen-party/js/beat.js`, `kitchen-party/js/pick.js` | Reading a song file, and finding its beat and the parts that sound alike |
| `kitchen-party/js/moves.js` | The moves, the routine and the scoring. Moves are the `MOVES` list; how strict it is, is `RATINGS`. No display or network code. |
| `kitchen-party/js/share.js` | Sending a song from the phone to the TV |
| `kitchen-party/js/tune.js`, `kitchen-party/js/song.js` | The house tune, written out as notes, and playing it or a brought song |
| `kitchen-party/js/host.js`, `kitchen-party/js/render.js` | The TV: running the dance, and drawing it. The title font is Spicy Rice (OFL), in `kitchen-party/fonts/`. |
| `kitchen-party/js/phone.js`, `kitchen-party/js/camera.js`, `kitchen-party/js/body.js` | The phone: picking a song, and tracking the player |
| `kitchen-party/js/net.js` | Kitchen Party's rooms and codes |
| `vendor/mediapipe/` | MediaPipe Tasks Vision 0.10.35 and its lite pose model (Apache 2.0). Don't move to 1.0 or later without checking: from 1.0 it sends usage reports to Google. |
| `vendor/` | Shared by all the games: three.js 0.188, PeerJS 1.5.5 (converted with `esbuild --target=chrome69` for older TVs), qrcode-generator 2.0.4 (all MIT) and Barlow Condensed (OFL) |

Browsers keep files for about ten minutes, and TVs have no hard refresh. When you change a game, raise its number in every `?v=` in its folder and its `v` in `party/games.js`. For Bingo, which is on 4: `sed -i -E '/vendor\/|\.\.\/party\//!s/\?v=4/?v=5/g' bingo/index.html $(find bingo/js bingo/css -type f)`, then set `v: 5`. A test checks that the two match. Leave the `vendor/` numbers alone unless those files change. The party's own files are on 9: raise the number in `index.html` and `party/*.js`. `bridge.js` has its own number, in each game's `index.html`, and is on 1, and so do `guide.css` and `alone.js`. The “About” text in a game's `index.html` isn't used in a party, so changing only that needs no new number.

Run the tests with `npm test`. To work on it, `npm start` serves it on port 8080. Phones only share motion data with HTTPS pages, so test tilt on the published site. To test the card game with several players on one computer, open each in a separate private window or browser, because a browser keeps one seat.
