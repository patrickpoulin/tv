import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { CHANNELS, collect, playable } from '../worker.js';

function storage() {
  const held = new Map();
  return { held, async get(key, type) { const v = held.get(key); return v === undefined ? null : type === 'json' ? JSON.parse(v) : v; }, async put(key, value, options) { assert.ok(options.expirationTtl <= 30 * 86400); held.set(key, value); } };
}
const env = () => ({ YOUTUBE_KEY: 'shh', SONGS: storage() });
const ask = (e, path, origin = 'https://annie.games') => worker.fetch(new Request(`https://songs.example${path}`, { headers: { Origin: origin } }), e);
const fine = { status: { embeddable: true, privacyStatus: 'public' }, contentDetails: { duration: 'PT3M20S' } };

// Every channel has 600 videos, twelve pages of them. Every tenth can't play on other sites.
function youtube(t) {
  return t.mock.method(globalThis, 'fetch', async (address) => {
    const url = new URL(address), q = url.searchParams;
    assert.equal(q.get('key'), 'shh');
    if (url.pathname.endsWith('/playlistItems')) {
      const page = Number(q.get('pageToken') || 0), by = q.get('playlistId').slice(2, 6);
      return Response.json({ nextPageToken: page < 11 ? String(page + 1) : undefined, items: Array.from({ length: 50 }, (_, i) => ({ snippet: { title: `Artist ${by} - Song\t${page * 50 + i}`, resourceId: { videoId: `${by}${String(page * 50 + i).padStart(7, '0')}` } } })) });
    }
    return Response.json({ items: q.get('id').split(',').map((id) => ({ id, ...fine, status: { ...fine.status, embeddable: !id.endsWith('0') }, statistics: { viewCount: '12' } })) });
  });
}

test('the list is read a bit at a time, then rests, then is made again', async (t) => {
  const e = env(), calls = youtube(t);
  await collect(e, 1e12);
  assert.ok(calls.mock.callCount() <= 50);
  const early = await (await ask(e, '/')).json();
  assert.equal(early.done, false);
  assert.equal(early.parts[0].count, 450);
  let runs = 1;
  while (await collect(e, 1e12) === 'read') runs++;
  assert.equal(runs, Object.keys(CHANNELS).length * 2);
  const index = await (await ask(e, '/')).json();
  assert.equal(index.done, true);
  assert.equal(index.parts.reduce((n, p) => n + p.count, 0), 540 * Object.keys(CHANNELS).length);
  const text = await (await ask(e, `/part/${index.parts[0].key}`)).text();
  assert.equal(text.trim().split('\n').length, index.parts[0].count);
  assert.match(text, /^[\w-]{11}\t200\t12\tArtist \w+ - Song 1\n/);
  assert.equal(await collect(e, 1e12 + 13 * 864e5), 'resting');
  assert.equal(await collect(e, 1e12 + 15 * 864e5), 'read');
  assert.deepEqual((await (await ask(e, '/')).json()).parts, index.parts); // the old list stays up meanwhile
});

test('running out of requests loses nothing, and a missing channel is passed over', async (t) => {
  const e = env();
  const no = (status, reason) => async () => Response.json({ error: { errors: [{ reason }] } }, { status });
  const api = t.mock.method(globalThis, 'fetch', no(403, 'quotaExceeded'));
  await assert.rejects(collect(e, 1e12), /quotaExceeded/);
  assert.ok((await e.SONGS.get('state', 'json')).work.channels.every((c) => !c.done));
  api.mock.mockImplementation(no(404, 'playlistNotFound'));
  await collect(e, 1e12);
  assert.equal((await e.SONGS.get('state', 'json')).work.channels.filter((c) => c.done).length, 1);
});

test('only videos that can play here count', () => {
  assert.ok(playable(fine));
  const but = (contentDetails) => playable({ ...fine, contentDetails });
  assert.ok(!but({ regionRestriction: { blocked: ['US'] } }));
  assert.ok(!but({ regionRestriction: { allowed: ['GB'] } }));
  assert.ok(but({ regionRestriction: { blocked: ['DE'] } }));
  assert.ok(!but({ contentRating: { ytRating: 'ytAgeRestricted' } }));
});

test('a pasted video is looked up, and other sites are turned away', async (t) => {
  const e = env();
  const api = t.mock.method(globalThis, 'fetch', async () => Response.json({ items: [{ ...fine, status: { ...fine.status, embeddable: false }, snippet: { title: 'A - B', channelTitle: 'Sing King' } }] }));
  assert.equal((await ask(e, '/video/gzsSSqAN-jI', 'https://example.com')).status, 403);
  assert.equal(api.mock.callCount(), 0);
  const res = await ask(e, '/video/gzsSSqAN-jI'), text = await res.text();
  assert.deepEqual(JSON.parse(text), { found: true, plays: false, title: 'A - B', channel: 'Sing King', seconds: 200 });
  assert.ok(!text.includes('shh'));
  t.mock.method(console, 'error', () => {});
  api.mock.mockImplementation(async () => new Response('no', { status: 403 }));
  assert.equal((await ask(e, '/video/gzsSSqAN-jI')).status, 502);
  assert.equal((await ask(e, '/part/state')).status, 404);
  assert.deepEqual(await (await ask(env(), '/')).json(), { done: false, parts: [] });
});
