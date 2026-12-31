import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.js';

const env = { TURN_KEY_ID: 'key', TURN_KEY_SECRET: 'shh' };
const ask = (origin, method = 'GET') => worker.fetch(new Request('https://relay.example/', { method, headers: origin ? { Origin: origin } : {} }), env);

test('the relay helper hands out a short list of servers, and never the secret', async (t) => {
  let sent;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    sent = { url, options };
    return Response.json({ iceServers: [
      { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:443'] },
      { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:3478?transport=tcp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u', credential: 'c' },
    ] }, { status: 201 });
  });
  const res = await ask('https://annie.games'), text = await res.text();
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://annie.games');
  assert.match(sent.url, /\/keys\/key\/credentials\/generate-ice-servers$/);
  assert.equal(sent.options.headers.Authorization, 'Bearer shh');
  assert.ok(!text.includes('shh'));
  assert.deepEqual(JSON.parse(text).iceServers, [
    { urls: ['stun:stun.cloudflare.com:3478'] },
    { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u', credential: 'c' },
  ]);
});

test('other sites are turned away, and a Cloudflare failure is reported', async (t) => {
  const cloudflare = t.mock.method(globalThis, 'fetch', async () => new Response('no', { status: 401 }));
  t.mock.method(console, 'error', () => {});
  assert.equal((await ask('https://example.com')).status, 403);
  assert.equal((await ask(null)).status, 403);
  assert.equal(cloudflare.mock.callCount(), 0);
  assert.equal((await ask('https://annie.games')).status, 502);
});
