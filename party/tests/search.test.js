import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { GAMES } from '../games.js';

const SITE = 'https://annie.games/';
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const pages = ['', ...GAMES.map((g) => `${g.key}/`)];

test('the domain matches the one GitHub Pages serves', () => {
  assert.equal(`https://${read('CNAME').trim()}/`, SITE);
  assert.match(read('robots.txt'), new RegExp(`^Sitemap: ${SITE}sitemap.xml$`, 'm'));
});

test('the sitemap lists every page and nothing else', () => {
  const listed = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(listed.sort(), pages.map((p) => SITE + p).sort());
});

test('every page has its own tags, and a share picture that exists', () => {
  const titles = new Set(), descriptions = new Set();
  for (const p of pages) {
    const page = read(`${p}index.html`), get = (re) => (page.match(re) || [])[1];
    titles.add(get(/<title>(.+?)<\/title>/));
    const description = get(/<meta name="description" content="(.+?)">/);
    assert.ok(description.length <= 165, p);
    descriptions.add(description);
    assert.equal(get(/<link rel="canonical" href="(.+?)">/), SITE + p);
    assert.equal(get(/<meta property="og:url" content="(.+?)">/), SITE + p);
    assert.equal(get(/<meta property="og:image" content="(.+?)">/), `${SITE}${p}share.jpg`);
    assert.ok(existsSync(new URL(`../../${p}share.jpg`, import.meta.url)), p);
    assert.ok(JSON.parse(get(/<script type="application\/ld\+json">([^]+?)<\/script>/))['@graph'].length);
  }
  assert.equal(titles.size, pages.length);
  assert.equal(descriptions.size, pages.length);
});

test('every game is on the front page and in the files for AI assistants, with the right numbers', () => {
  const home = read('index.html'), short = read('llms.txt'), full = read('llms-full.txt');
  for (const g of GAMES) {
    assert.ok(home.includes(`<a href="${g.key}/">`), g.name);
    assert.ok(short.includes(`[${g.name}](${SITE}${g.key}/)`), g.name);
    assert.ok(full.includes(`## ${g.name}\n\n${SITE}${g.key}/\n`), g.name);
    const page = read(`${g.key}/index.html`);
    assert.match(page, new RegExp(`"minValue": ${g.min},\\s*"maxValue": ${g.max}\\b`), g.name);
    assert.ok(page.includes(`<h2>About ${g.name}</h2>`), g.name);
  }
});
