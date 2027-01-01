import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER } from '../js/starter.js';
import { CHANNELS, buildList, clock, lettersIn, popular, readPart, readTitle, search, videoIn } from '../js/songs.js';

test('each channel’s way of writing titles is understood', () => {
  const cases = [
    ['zoom', 'Queen - Bohemian Rhapsody (Karaoke Version)', 'Queen', 'Bohemian Rhapsody', ''],
    ['zoom', 'Sombr - Undressed (Karaoke Version) with Lyrics On Screen', 'Sombr', 'Undressed', ''],
    ['zoom', 'Mamma Mia 2 - The Name Of The Game - Karaoke Version from Zoom Karaoke', 'Mamma Mia 2', 'The Name Of The Game', ''],
    ['zoom', 'Dion - Runaround Sue (Four Semitones Down) (Karaoke Version)', 'Dion', 'Runaround Sue', 'Four Semitones Down'],
    ['star', 'Neil Diamond - Sweet Caroline (Karaoke Studio Version) (No Backing Vocals) with Lyrics On Screen', 'Neil Diamond', 'Sweet Caroline', 'No Backing Vocals'],
    ['stingray', 'Whitney Houston - I Will Always Love You (Karaoke With Lyrics) @StingrayKaraoke', 'Whitney Houston', 'I Will Always Love You', ''],
    ['stingray', 'Friends In Low Places (Studio Version) in the Style of "Garth Brooks" karaoke lyrics (no lead vocal)', 'Garth Brooks', 'Friends In Low Places', ''],
    ['karafun', 'Un poco loco (French version) - Coco | Karaoke Version | KaraFun', 'Coco', 'Un poco loco (French version)', ''],
    ['party', 'Party Tyme Karaoke - Santa Tell Me (Made Popular By Ariana Grande) [Karaoke Version]', 'Ariana Grande', 'Santa Tell Me', ''],
    ['party', 'Katy Perry - Last Friday Night (T.G.I.F.) (Karaoke Version)', 'Katy Perry', 'Last Friday Night (T.G.I.F.)', ''],
    ['cc', 'Green Day • Boulevard Of Broken Dreams (CC Karaoke / Instrumental) [UVR/SAM]', 'Green Day', 'Boulevard Of Broken Dreams', ''],
    ['zoom', 'Justin Bieber ft. Ludacris - Baby (Karaoke Version)', 'Justin Bieber', 'Baby (ft. Ludacris)', ''],
  ];
  for (const [by, title, artist, song, note] of cases) assert.deepEqual(readTitle(title, by), { artist, song, note }, title);
});

test('videos with someone singing, or with many songs, are left out', () => {
  for (const title of [
    'Friends In Low Places (Studio Version) : Garth Brooks | Karaoke with Lyrics (with lead vocal)',
    'Neil Diamond - Sweet Caroline (Karaoke Studio Version) (With Vocal Guide) with Lyrics On Screen',
    'You Belong With Me (Made Popular By Taylor Swift) [Vocal Version]',
    'NEW YEAR\'S EVE PARTY NONSTOP PLAYLIST 2026-2027 | KARAOKE BY',
    '1 HOUR CHRISTMAS DAY KARAOKE SONGS WITH LYRICS BY MARIAH CAREY',
    'TIKTOK MASHUP 2026 (KARAOKE SONGS WITH LYRICS) ADÉLA, SLAYYYTER',
    'Welcome to our channel',
  ]) assert.equal(readTitle(title, 'stingray'), null, title);
});

const row = (id, by, title, views = 0) => ({ id, by, title, views, seconds: 200 });
test('versions of one song are put together, plainest first', () => {
  const list = buildList([
    row('a', 'star', 'Abba - Mamma Mia (No Backing Vocals) (Karaoke Version)', 900),
    row('b', 'zoom', 'ABBA - Mamma Mia (Karaoke Version)', 5),
    row('c', 'stingray', 'ABBA - Mamma Mia (Karaoke With Lyrics)', 50),
    row('c', 'stingray', 'ABBA - Mamma Mia (Karaoke With Lyrics)', 50),
    row('d', 'zoom', 'The Beatles - Help! (Karaoke Version)', 7),
    row('e', 'zoom', '4 Non Blondes - What\'s Up (Karaoke Version)', 7),
  ]);
  assert.deepEqual(list.songs.map((s) => s.song), ['Help!', 'Mamma Mia', "What's Up"]);
  assert.deepEqual(list.songs[1].takes.map((t) => t.id), ['c', 'b', 'a']);
  assert.equal(list.songs[1].artist.name, 'ABBA');
  assert.deepEqual(list.artists.map((a) => [a.letter, a.name]), [['#', '4 Non Blondes'], ['A', 'ABBA'], ['B', 'The Beatles']]);
  assert.deepEqual(lettersIn(list.artists), ['#', 'A', 'B']);
  assert.equal(popular(list)[0].song, 'Mamma Mia');
});

test('search takes half-typed words, in any order, without accents', () => {
  const list = buildList([row('a', 'zoom', 'Céline Dion - My Heart Will Go On (Karaoke Version)'), row('b', 'zoom', "Journey - Don't Stop Believin' (Karaoke Version)", 9), row('c', 'zoom', "Fleetwood Mac - Don't Stop (Karaoke Version)", 1)]);
  const found = (text) => search(list, text).map((s) => s.takes[0].id).join('');
  assert.equal(found('celine hea'), 'a');
  assert.equal(found('heart dion'), 'a');
  assert.equal(found('dont stop'), 'cb'); // the whole title beats the more popular song
  assert.equal(found('  '), '');
  assert.equal(found('top'), '');
});

test('links are recognized however they were copied', () => {
  for (const link of ['https://youtu.be/gzsSSqAN-jI?si=abc', 'https://www.youtube.com/watch?v=gzsSSqAN-jI&t=3', 'm.youtube.com/watch?app=desktop&v=gzsSSqAN-jI', 'Listen: https://music.youtube.com/watch?v=gzsSSqAN-jI']) assert.equal(videoIn(link), 'gzsSSqAN-jI', link);
  for (const text of ['journey', 'https://youtube.com/@zoom', 'https://example.com/watch?v=gzsSSqAN-jI']) assert.equal(videoIn(text), null, text);
  assert.equal(clock(65), '1:05');
});

test('the starter list is all readable, and the helper’s lines are too', () => {
  const list = buildList(STARTER);
  assert.equal(list.songs.reduce((n, s) => n + s.takes.length, 0), STARTER.length);
  assert.ok(STARTER.every((s) => CHANNELS[s.by] && /^[\w-]{11}$/.test(s.id)));
  assert.deepEqual(readPart('gzsSSqAN-jI\t250\t99\tJourney - X\n', 'zoom'), [{ id: 'gzsSSqAN-jI', by: 'zoom', seconds: 250, views: 99, title: 'Journey - X' }]);
});
