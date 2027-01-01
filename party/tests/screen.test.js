import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAMES } from '../games.js';
import { screenKind } from '../screen.js';

const kind = (userAgent, maxTouchPoints = 0, coarse = maxTouchPoints > 0) => screenKind({ userAgent, maxTouchPoints }, coarse);
const CHROME = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0';

test('TVs and the boxes plugged into them start a party', () => {
  for (const agent of [
    'Mozilla/5.0 (SMART-TV; Linux; Tizen 5.5) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/3.0 Chrome/69.0.3497.106 TV Safari/537.36',
    'Mozilla/5.0 (Linux; Tizen 2.3) AppleWebKit/538.1 (KHTML, like Gecko) Version/2.3 TV Safari/538.1',
    `Mozilla/5.0 (Web0S; Linux/SmartTV) ${CHROME} Safari/537.36`,
    `Mozilla/5.0 (Linux; Android 9; AFTKA) ${CHROME} Mobile Safari/537.36`,
    `Mozilla/5.0 (Linux; Android 12; BRAVIA VH1) ${CHROME} Safari/537.36`,
    `Mozilla/5.0 (Linux; Android 11; TCL TV Build/RP1A) ${CHROME} Safari/537.36`,
    `Mozilla/5.0 (Linux; Android 14; Google TV Streamer) ${CHROME} Safari/537.36`,
    `Mozilla/5.0 (Linux; Android 10; MIBOX4) ${CHROME} Safari/537.36`,
    'Mozilla/5.0 (PlayStation; PlayStation 5/13.00) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
  ]) assert.equal(kind(agent), 'tv', agent);
});

test('phones and tablets go straight to the code', () => {
  for (const agent of [
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', // an iPad
    `Mozilla/5.0 (Linux; Android 10; K) ${CHROME} Mobile Safari/537.36`,
    `Mozilla/5.0 (Linux; Android 10; K) ${CHROME} Safari/537.36`, // a tablet
    `Mozilla/5.0 (Linux; Android 11; KFTRWI) ${CHROME} Safari/537.36`, // a Fire tablet
    `Mozilla/5.0 (X11; Linux x86_64) ${CHROME} Safari/537.36`, // "desktop site" on Android
  ]) assert.equal(kind(agent, 5), 'phone', agent);
});

test('computers are asked, even with a touch screen', () => {
  const windows = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME} Safari/537.36`;
  assert.equal(kind(windows), 'computer');
  assert.equal(kind(windows, 10, false), 'computer');
  assert.equal(kind(windows, 10, true), 'computer');
  assert.equal(kind(`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${CHROME} Safari/537.36`), 'computer');
  assert.equal(kind(`Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) ${CHROME} Safari/537.36`, 10, false), 'computer');
  assert.equal(kind(`Mozilla/5.0 (X11; Linux x86_64) ${CHROME} Safari/537.36`), 'computer');
});

test('every game’s own page starts on a TV and offers full screen', () => {
  for (const g of GAMES) {
    const main = readFileSync(new URL(`../../${g.key}/js/main.js`, import.meta.url), 'utf8');
    assert.match(main, /startHost\(\);\n    offerFullScreen\(\);/, g.name);
    assert.match(main, /\} else openAlone\(\$\('host'\)\);\n$/, g.name);
  }
});
