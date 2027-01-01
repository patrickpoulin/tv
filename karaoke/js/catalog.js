// Fetches the song list from the helper (see helper/worker.js). Only phones load this.
import { buildList, readPart } from './songs.js?v=1';
import { STARTER } from './starter.js?v=1';

// For local testing: ?songs=9002 uses a helper on this computer.
const port = ['localhost', '127.0.0.1'].includes(location.hostname) ? Number(new URLSearchParams(location.search).get('songs')) : 0;
const HELPER = port ? `http://localhost:${port}` : 'https://annie-karaoke-songs.loucheproductions.workers.dev';

async function get(path, how = 'json') {
  const res = await fetch(HELPER + path, { signal: AbortSignal.timeout?.(20000) });
  if (!res.ok) throw new Error(`status ${res.status}`);
  return res[how]();
}

// Gives { songs, artists, starter }. If the helper can't be reached, it's the short starter list.
export async function loadSongs() {
  try {
    const { parts } = await get('/');
    // The count is there so that a piece that has grown isn't taken from the phone's old copy.
    const got = await Promise.allSettled(parts.map(async (p) => readPart(await get(`/part/${p.key}?n=${p.count}`, 'text'), p.by)));
    const rows = got.flatMap((g) => g.value ?? []);
    if (rows.length) return { ...buildList(rows), starter: false };
  } catch (err) { console.warn('No song list:', err.message); }
  return { ...buildList(STARTER), starter: true };
}

// { found, plays, title, channel }, or null if there's no telling.
export const lookUp = (id) => get(`/video/${id}`).catch(() => null);
