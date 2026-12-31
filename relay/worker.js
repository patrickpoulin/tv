// The relay helper, a Cloudflare Worker. When a phone and the TV can't connect directly, Cloudflare's
// TURN service passes their messages along. It needs a login that changes daily, and making one takes
// a secret that can't be in a public page, so this makes them. No game traffic comes through here.
// TURN_KEY_ID and TURN_KEY_SECRET are set as secrets in Cloudflare, never in this repository.

const PAGES = ['https://annie.games'];
const LASTS = 86400; // seconds; party/net.js asks again well before this
// Cloudflare lists more, but browsers slow down with many. These cover open, picky and strict networks.
const WANTED = ['stun:stun.cloudflare.com:3478', 'turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:80?transport=tcp', 'turns:turn.cloudflare.com:443?transport=tcp'];

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    // Keeps other sites' pages from using it. It can't stop someone who fakes the header.
    if (!PAGES.includes(origin)) return new Response('Not for this site', { status: 403 });
    const headers = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Cache-Control': 'no-store' };
    if (request.method !== 'GET') return new Response('Only GET', { status: 405, headers });
    try {
      const answer = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.TURN_KEY_SECRET}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl: LASTS }),
      });
      if (!answer.ok) throw new Error(`Cloudflare said ${answer.status}`);
      const { iceServers } = await answer.json();
      const trimmed = iceServers
        .map((s) => ({ ...s, urls: [].concat(s.urls).filter((url) => WANTED.includes(url)) }))
        .filter((s) => s.urls.length);
      if (!trimmed.some((s) => s.credential)) throw new Error('No relay in the answer');
      return Response.json({ iceServers: trimmed }, { headers });
    } catch (err) {
      console.error(err.message);
      return new Response('No relay right now', { status: 502, headers });
    }
  },
};
