// The song list helper, a Cloudflare Worker. It copies the titles of every video on the karaoke
// channels below that YouTube lets other sites play, so phones can browse them. It needs a YouTube
// key, which can't be in a public page: YOUTUBE_KEY is set as a secret in Cloudflare, never here.
//
// YouTube lets a site keep what it sends for up to 30 days. So the whole list is fetched again every
// two weeks, and each piece deletes itself after 29 days if that stops working.
// The free plan allows little work per run, so each run reads a few pages and the next carries on.

const PAGES = ['https://annie.games'];
const API = 'https://www.googleapis.com/youtube/v3/';
// A channel's uploads are a playlist: its id with UU at the front instead of UC.
export const CHANNELS = {
  stingray: 'UUYi9TC1HC_U2kaRAK6I4FSQ',
  zoom: 'UUrk8mp-ugqtAbjif6JARjlw',
  party: 'UUWLqO9ztz16a_Ko4YB9PnFQ',
  star: 'UUgTrJ_j4rlHyBUlAnU1cHYg',
  karafun: 'UUbqcG1rdt9LMwOJN4PyGTKg',
  cc: 'UUwXOPyNfdUIhsM4NykfhPFw',
};
const DAY = 86400000;
const AGAIN = 14 * DAY;
const KEEP = 29 * 86400; // seconds
const PAGES_A_RUN = 10; // 50 videos each, and two requests each; a run may make 50 requests
const PART = 4000; // videos in one stored piece
const SHORTEST = 60, LONGEST = 660; // seconds; longer ones are usually many songs in a row
const COUNTRIES = ['US', 'CA'];

class Refused extends Error {
  constructor(status, reason) { super(`YouTube said ${status} ${reason}`); this.reason = reason; }
}
async function youtube(env, what, params) {
  const res = await fetch(`${API}${what}?${new URLSearchParams({ ...params, key: env.YOUTUBE_KEY })}`);
  if (res.ok) return res.json();
  const said = await res.json().catch(() => ({}));
  throw new Refused(res.status, said.error?.errors?.[0]?.reason || '');
}

const seconds = (iso) => {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || '');
  return m ? (m[1] || 0) * 3600 + (m[2] || 0) * 60 + Number(m[3] || 0) : 0;
};
export function playable({ status, contentDetails: d = {} }) {
  const only = d.regionRestriction?.allowed, not = d.regionRestriction?.blocked || [];
  return !!status && status.embeddable && status.privacyStatus === 'public'
    && d.contentRating?.ytRating !== 'ytAgeRestricted'
    && COUNTRIES.every((c) => !not.includes(c) && (!only || only.includes(c)));
}
const DETAILS = 'status(embeddable,privacyStatus),contentDetails(duration,regionRestriction,contentRating/ytRating)';

async function readPage(env, playlistId, pageToken) {
  const page = await youtube(env, 'playlistItems', {
    part: 'snippet', maxResults: 50, playlistId, fields: 'nextPageToken,items/snippet(title,resourceId/videoId)', ...(pageToken && { pageToken }),
  });
  const titles = new Map((page.items || []).map(({ snippet }) => [snippet.resourceId.videoId, snippet.title]));
  const lines = [];
  if (titles.size) {
    const { items = [] } = await youtube(env, 'videos', {
      part: 'status,contentDetails,statistics', id: [...titles.keys()].join(','), fields: `items(id,${DETAILS},statistics/viewCount)`,
    });
    for (const v of items) {
      const long = seconds(v.contentDetails?.duration);
      if (!playable(v) || long < SHORTEST || long > LONGEST) continue;
      lines.push([v.id, long, v.statistics?.viewCount || 0, titles.get(v.id).replace(/\s+/g, ' ')].join('\t'));
    }
  }
  return { lines, next: page.nextPageToken || null };
}

// state: { live, since, work }. `live` is the finished list's pieces. `work` is the one being made.
const fresh = (now) => ({ began: now, parts: [], channels: Object.keys(CHANNELS).map((by) => ({ by, next: '', done: false })), turn: 0 });

export async function collect(env, now = Date.now()) {
  if (!env.YOUTUBE_KEY) return 'no key';
  const state = (await env.SONGS.get('state', 'json')) || { live: [], since: 0, work: null };
  if (!state.work) {
    if (now - state.since < AGAIN) return 'resting';
    state.work = fresh(now);
  }
  const { work } = state;
  // Channels take turns, so the first list has some of everyone early on.
  const left = work.channels.filter((c) => !c.done), channel = left[work.turn++ % left.length];
  const lines = [];
  let wrong = null;
  for (let n = 0; n < PAGES_A_RUN && !channel.done; n++) {
    try {
      const page = await readPage(env, CHANNELS[channel.by], channel.next);
      lines.push(...page.lines);
      channel.next = page.next || '';
      channel.done = !page.next;
    } catch (err) {
      // A channel that has gone, or lost its place, shouldn't hold up the others. Anything else is
      // worth another go next time, such as a wrong key or the day's requests running out.
      if (['playlistNotFound', 'invalidPageToken'].includes(err.reason)) channel.done = true;
      else wrong = err;
      break;
    }
  }
  if (lines.length) {
    let part = work.parts.find((p) => p.by === channel.by && p.count < PART), text = '';
    if (part) text = (await env.SONGS.get(part.key)) || '';
    else work.parts.push(part = { key: `${work.began}-${channel.by}-${work.parts.length}`, by: channel.by, count: 0 });
    part.count += lines.length;
    await env.SONGS.put(part.key, `${text}${lines.join('\n')}\n`, { expirationTtl: KEEP });
  }
  if (work.channels.every((c) => c.done)) {
    // Keep the old list if the new one came back empty.
    if (work.parts.length) state.live = work.parts;
    state.since = work.began;
    state.work = null;
  }
  await env.SONGS.put('state', JSON.stringify(state), { expirationTtl: KEEP });
  if (wrong) throw wrong;
  return 'read';
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(collect(env)); },

  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin');
    // Keeps other sites' pages from using it. It can't stop someone who fakes the header.
    if (!PAGES.includes(origin)) return new Response('Not for this site', { status: 403 });
    const headers = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
    const say = (body, age, status = 200) => Response.json(body, { status, headers: { ...headers, 'Cache-Control': age ? `public, max-age=${age}` : 'no-store' } });
    if (request.method !== 'GET') return say({ error: 'Only GET' }, 0, 405);
    const path = new URL(request.url).pathname;
    try {
      // Which pieces there are. Until the first list is finished, whatever's been read so far.
      if (path === '/') {
        const state = await env.SONGS.get('state', 'json');
        const done = !!state?.live.length, parts = (done ? state.live : state?.work?.parts) || [];
        return say({ done, parts: parts.map(({ key, by, count }) => ({ key, by, count })) }, done ? 3600 : 60);
      }
      const piece = /^\/part\/(\d+-[a-z]+-\d+)$/.exec(path);
      if (piece) {
        const text = await env.SONGS.get(piece[1], 'stream');
        if (!text) return say({ error: 'Gone' }, 0, 404);
        return new Response(text, { headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=86400' } });
      }
      // One pasted video: what it's called, and whether it can play here.
      const one = /^\/video\/([\w-]{11})$/.exec(path);
      if (one) {
        const { items = [] } = await youtube(env, 'videos', { part: 'snippet,status,contentDetails', id: one[1], fields: `items(snippet(title,channelTitle),${DETAILS})` });
        if (!items.length) return say({ found: false }, 3600);
        return say({ found: true, plays: !!playable(items[0]), title: items[0].snippet.title, channel: items[0].snippet.channelTitle, seconds: seconds(items[0].contentDetails?.duration) }, 86400);
      }
      return say({ error: 'Nothing here' }, 0, 404);
    } catch (err) {
      console.error(err.message);
      return say({ error: 'Not right now' }, 0, 502);
    }
  },
};
