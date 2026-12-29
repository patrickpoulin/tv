// Reads a song file somebody picked and finds its beat. The file never leaves this device from here.
import { findBeat } from './beat.js?v=1';
import { LARGEST, writeAbout } from './share.js?v=1';

const LONGEST = 7 * 60; // seconds
const say = (text) => new Error(text);

export async function readSong(file, progress) {
  if (file.size > LARGEST) throw say('That file is too big. Try an MP3 or M4A under 40 MB.');
  const name = file.name.replace(/\.[^.]*$/, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Your song';
  progress('Reading the song');
  const bytes = new Uint8Array(await new Response(file).arrayBuffer());
  const Context = window.AudioContext || window.webkitAudioContext, ctx = new Context();
  let audio;
  // slice(), because decoding empties the copy it's given. Older Safari only takes callbacks.
  try { audio = await new Promise((done, failed) => { const p = ctx.decodeAudioData(bytes.slice().buffer, done, failed); if (p && p.catch) p.catch(failed); }); } catch (err) {
    throw say('Couldn’t read that file. Try an MP3 or M4A. Songs from Apple Music or Spotify are locked and won’t work.');
  } finally { ctx.close(); }
  if (audio.duration > LONGEST) throw say('That one’s too long. Pick a song under seven minutes.');
  progress('Finding the beat');
  await new Promise((done) => setTimeout(done, 30));
  const channels = Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, i) => audio.getChannelData(i));
  let found;
  try { found = await findBeat(channels, audio.sampleRate, (n) => progress(`Finding the beat, ${Math.round(n * 100)}%`)); } catch (err) {
    throw say(err.name === 'TooShort' ? 'That one’s too short to dance to. Pick a longer song.' : 'Couldn’t find a steady beat in that one. Try another song.');
  }
  return { bytes, about: writeAbout(name, file.type, found), tempo: found.tempo };
}
