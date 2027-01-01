# TV Games

Party games for one TV, with phones as the controllers. Plain HTML, CSS and JavaScript modules, hosted on GitHub Pages. There is no build step and nothing to install, and whatever is on `main` is the live site.

`README.md` has each game's rules, how the party works, and a table of what every file does. Read the parts about the game you're changing, and update them when you change how it plays or add files.

## Commands

- `npm test` runs every test. For one game: `node --test bingo/tests/*.test.js`
- `npm start` serves the site at http://localhost:8080
- To join without the public PeerJS server, run `npx -p peer peerjs --host 127.0.0.1 --port 9000` and add `?broker=9000` to the address on both the TV page and the phone page. It only works on localhost. `&relay=9001` does the same for a stand-in relay helper.

## How it fits together

- `index.html` and `party/` are the front page. Everyone joins one party with one code, then picks a game. Never make players join again for each game.
- Each game has its own folder and its own page, which the party opens in a frame. `party/bridge.js` swaps in the party's connection. A game must also work opened directly, such as at `/bingo/`, with its own code.
- The TV runs the game and holds its state. Phones send input and show what the TV tells them.
- In a game's `js/` folder, `host.js` is the TV, `phone.js` the phone (`controller.js` in Canadian Driver) and `net.js` the rooms. Rules live in `rules.js`, `moves.js` or `sim/`, with no display or network code, so they can be tested in Node.
- Not Uno is in `cards/`.
- `karaoke/` is its own app, not a party game: it has its own code and isn't in `party/games.js`. Its song list comes from a second Cloudflare Worker, `karaoke/helper/`. The README's "Karaoke" section has YouTube's rules, which changes must keep to.
- To add a game, follow "Adding a game" in the README.

## The relay

When a phone and the TV can't connect directly, the party's connection goes through Cloudflare's relay. The README's "Relay" section has the setup.

- `relay/` is a Cloudflare Worker, `annie-games-relay`, that hands out relay logins. Its address is `RELAY` in `party/net.js`.
- Every merge to `main` redeploys the Worker, whatever the merge changed. Afterwards, check that it still hands out logins: `curl -i -H 'Origin: https://annie.games' <the RELAY address>` should say 200. A 502 means Cloudflare refused, most likely over the key. Don't paste the answer anywhere, because it holds a working login.
- `TURN_KEY_ID` and `TURN_KEY_SECRET` are set in Cloudflare with the type Secret. Plain Text values are wiped by each deploy. Never put them in this repository, even if Cloudflare suggests adding them to the Wrangler file.
- Joining must still work when the helper is down.

## Raise the version when you change files

TVs hold on to old files and have no hard refresh, so every link and import carries `?v=N`. After changing anything in a game's folder, raise N throughout that folder and set the same `v` in `party/games.js`. A test compares `v` with the game's `index.html`, but doesn't catch an import you missed.

For example, Bingo from 3 to 4, leaving the shared files' own numbers alone:

```sh
sed -i -E '/vendor\/|bridge\.js/!s/\?v=3/?v=4/g' bingo/index.html $(find bingo/js bingo/css -type f)
```

- `party/` files share one number, used in `index.html` and `party/*.js`. Raise it when you change any of them.
- `party/bridge.js` has its own number, in each game's `index.html`.
- `vendor/` numbers change only when those files do.

## Code the TV loads must run in Chrome 69

The TV is a Samsung with an old built-in browser. This covers everything except the files only phones load, which are named at the top of each `main.js`.

- JavaScript: no `?.`, `??`, `.at()`, `replaceChildren()` or `Object.fromEntries()`.
- CSS: no `clamp()`, `min()`, `max()`, `inset`, `:focus-visible`, container units, or `gap` in flex layouts. Use grid for gaps, or give a fallback first.
- Answer a phone only once its connection is open. In old Chrome the first message can arrive before the `open` event.
- A TV has no developer tools, so script errors have to show on the screen. Keep the `window.onerror` script in a page's `index.html`, and give new games one.
- The party's TV screens must work with a remote's arrow keys, OK and Back.

## Rules to keep

- The repository and site are public. Use only original or openly licensed names, art, music and fonts, and keep the license file beside anything borrowed. Don't commit personal details or anyone's songs.
- Camera video never leaves the phone. Only body points go to the TV.
- A song a player picks goes from their phone to the TV over the party's connection, which is encrypted even through the relay. It is never saved.
- Keep MediaPipe on 0.10.35. From 1.0 it sends usage reports to Google.
- Game cards in the picker stay the same height, with posters and text lined up. `party/tv.js` does this in script because old TVs have no subgrid.
- Text on screen is short, plain and in American spelling.

## Before you open a pull request

- Run `npm test`, and add tests for any rules you change.
- Try the change in a browser with a TV page and at least one phone page, both in a party and with the game opened directly.
- Phones share motion and camera data only with HTTPS pages (or localhost), so those need trying on the published site. Say in the pull request what you couldn't test on a real TV or phone.
