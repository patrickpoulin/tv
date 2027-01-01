// The song list. YouTube gives only a video's title, and every channel writes those its own way,
// so this works out the artist and the song, and puts versions of the same song together.
// Only phones load this. Nothing here touches the screen or the network, so it can be tested in Node.

export const CHANNELS = {
  stingray: 'Stingray Karaoke',
  zoom: 'Zoom Karaoke',
  party: 'Party Tyme',
  star: 'Vocal-Star',
  karafun: 'KaraFun',
  cc: 'CC Karaoke',
};
const LETTERS = '#ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// Not one song to sing: someone already singing, or a pile of songs.
const SKIP = /vocal versions?\b|(with|includes?) (lead|guide) vocals?|(with )?vocal guide|guide vocals?|lead vocal version|non-?stop|playlist|\bhours?\b|\btop \d+|#shorts?\b|\bsongs\b.*\bkaraoke\b|\bkaraoke\b.*\bsongs\b|compilation|\bmashup\b/i;
const NO_LEAD = /\(?\bno lead vocals?\b\)?/gi;
// Worth telling the singer, but not part of the song's name.
const NOTE = /semitone|(higher|lower|original|female|male) key|\bkey\b|backing vocals?|\bduet\b|remake|acoustic|piano version|\blive\b|\bsolo\b|shorte[nr]|radio edit/i;
// Only says that it's karaoke.
const NOISE = /karaoke|instrumental|lyrics|\buvr\b|\bsam\b|on screen|\bhd\b|\b4k\b|studio version|minus one|backing track/i;
const tidy = (text) => text.replace(/\s+/g, ' ').replace(/^[\s\-–—:|•,]+|[\s\-–—:|•,]+$/g, '').trim();
const unquote = (text) => text.replace(/^["“”'‘’]+(?=\S.*["“”'‘’]$)|["“”]+$/g, '').trim();

export function readTitle(raw, channel) {
  let title = String(raw).replace(NO_LEAD, ' ');
  if (SKIP.test(title)) return null;
  let artist = '', song = '';
  const notes = [];
  title = title.replace(/@\w+/g, ' ').replace(/^party tyme karaoke\s*-\s*/i, '');

  const style = title.match(/^(.*?)\s+in the style of\s+["“]([^"”]+)["”]/i);
  if (style) { song = style[1]; artist = style[2]; title = song; }

  title = title.replace(/[([]([^()[\]]*(?:\([^()]*\)[^()[\]]*)?)[)\]]/g, (whole, inside) => {
    const by = inside.match(/^\s*(?:made (?:popular|famous) by|originally performed by|in the style of)\s+(.+)$/i);
    if (by) { artist = by[1]; return ' '; }
    if (NOISE.test(inside) && !NOTE.test(inside)) return ' ';
    if (NOTE.test(inside)) { notes.push(tidy(inside.replace(/karaoke( version)?|instrumental/gi, ''))); return ' '; }
    return whole;
  });
  title = title.split('|')[0]
    .replace(/\s[-–]\s*karaoke version\b.*$/i, '')
    .replace(/\s(?:with lyrics|karaoke version|karaoke with|karaoke video|karaoke lyrics|from zoom karaoke)\b.*$/i, '')
    .replace(/\skaraoke\s*$/i, '');

  if (artist) song = title;
  else {
    const parts = title.split(channel === 'cc' ? /\s*•\s*/ : /\s+[-–—]\s+/);
    if (parts.length > 1 && channel === 'karafun') { artist = parts.pop(); song = parts.join(' - '); }
    else if (parts.length > 1) { artist = parts.shift(); song = parts.join(' - '); }
    else {
      const colon = title.match(/^(.+?)\s+:\s+(.+)$/);
      if (!colon) return null;
      song = colon[1]; artist = colon[2];
    }
  }
  const guest = artist.match(/^(.+?)\s+(?:ft|feat|featuring)\.?\s+(.+)$/i);
  if (guest) { artist = guest[1]; song = `${song} (ft. ${tidy(guest[2])})`; }
  artist = unquote(tidy(artist));
  song = unquote(tidy(song));
  if (!artist || !song || /^karaoke$/i.test(artist)) return null;
  return { artist, song, note: notes.filter(Boolean).join(', ') };
}

// For comparing and searching: no accents, capitals or punctuation.
export function plain(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ø/g, 'o').replace(/ß/g, 'ss')
    .replace(/&/g, ' and ').replace(/['’‘`.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
const sortKey = (text) => plain(text).replace(/^(the|a|an) (?=.)/, '') || text.toLowerCase();
const songKey = (song) => sortKey(song.replace(/\(ft\. [^)]*\)/i, ''));
const letterOf = (key) => (/^[a-z]/.test(key) ? key[0].toUpperCase() : '#');

// Rows are { id, by, seconds, views, title }. Gives back { songs, artists }, both in order.
export function buildList(rows) {
  const songs = new Map(), artists = new Map(), seen = new Set();
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    const read = readTitle(row.title, row.by);
    if (!read) continue;
    const who = sortKey(read.artist), key = `${who}/${songKey(read.song)}`;
    let artist = artists.get(who);
    if (!artist) artists.set(who, artist = { key: who, letter: letterOf(who), name: '', spelled: {}, songs: [] });
    artist.spelled[read.artist] = (artist.spelled[read.artist] || 0) + 1;
    let song = songs.get(key);
    if (!song) {
      songs.set(key, song = { key, sort: songKey(read.song), artist, song: read.song, views: 0, takes: [] });
      artist.songs.push(song);
    }
    song.takes.push({ id: row.id, by: row.by, note: read.note, seconds: row.seconds, views: row.views || 0 });
    song.views = Math.max(song.views, row.views || 0);
  }
  const abc = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  // Channels spell some names differently. The usual spelling wins.
  for (const artist of artists.values()) artist.name = Object.entries(artist.spelled).reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  const all = Array.from(songs.values());
  for (const song of all) {
    // The one most people will want comes first: the usual key, then the most watched.
    song.takes.sort((a, b) => !!a.note - !!b.note || b.views - a.views);
    song.letter = letterOf(song.sort);
    song.find = ` ${plain(song.artist.name)} ${plain(song.song)}`;
  }
  all.sort((a, b) => abc(a.sort, b.sort) || abc(a.artist.key, b.artist.key));
  const names = Array.from(artists.values()).sort((a, b) => abc(a.key, b.key));
  for (const artist of names) artist.songs.sort((a, b) => abc(a.sort, b.sort));
  return { songs: all, artists: names };
}

// Every word typed has to start a word in the artist or song.
export function search(list, typed, most = 60) {
  const words = plain(typed).split(' ').filter(Boolean);
  if (!words.length) return [];
  const whole = ` ${words.join(' ')}`;
  return list.songs.filter((s) => words.every((w) => s.find.includes(` ${w}`)))
    .map((s) => ({ s, rank: (` ${s.sort}` === whole || ` ${s.artist.key}` === whole ? 2 : 0) + (s.find.includes(whole) ? 1 : 0) }))
    .sort((a, b) => b.rank - a.rank || b.s.views - a.s.views)
    .slice(0, most).map((x) => x.s);
}
export const popular = (list, most = 100) => list.songs.filter((s) => s.views).sort((a, b) => b.views - a.views).slice(0, most);
export function lettersIn(items) {
  const has = new Set(items.map((i) => i.letter));
  return Array.from(LETTERS).filter((l) => has.has(l));
}

// The helper sends a line per video: id, seconds, views, title, with tabs between.
export function readPart(text, by) {
  return text.split('\n').filter(Boolean).map((line) => {
    const [id, seconds, views, ...title] = line.split('\t');
    return { id, by, seconds: Number(seconds), views: Number(views), title: title.join(' ') };
  });
}

// The video in a pasted link, or null.
export function videoIn(text) {
  const found = String(text).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:\S*&)?v=|shorts\/|live\/|embed\/))([\w-]{11})(?![\w-])/i);
  return found ? found[1] : null;
}
export const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`;
