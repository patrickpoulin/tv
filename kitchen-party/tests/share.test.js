import test from 'node:test';
import assert from 'node:assert/strict';
import { readAbout, receiveSong, sendSong } from '../js/share.js';

const about = { name: 'Mine', type: 'audio/mpeg', length: 60, beats: Array.from({ length: 100 }, (_, i) => i / 2), phrases: [[0, 0, 0.5], [16, 1, 0.9]] };

test('a song arrives whole, even when pieces go missing or arrive out of order', async () => {
  const bytes = new Uint8Array(200000).map((_, i) => (i * 31) % 251);
  let sender = null, n = 0;
  const got = await new Promise((done, failed) => {
    const tv = receiveSong((msg) => setTimeout(() => sender.got(msg), 1), { progress() {}, done: (info, blob) => done({ info, blob }) });
    const post = (msg) => { assert.ok(JSON.stringify(msg).length < 16000); if (++n % 9 === 0) return; setTimeout(() => tv.receive(msg), n % 5); };
    sender = sendSong(post, bytes, about, { progress() {}, done() {} });
    setTimeout(() => failed(new Error('never arrived')), 20000).unref();
  });
  assert.equal(got.info.name, 'Mine');
  assert.deepEqual(got.info.phrases[1], { beat: 16, kind: 1, energy: 0.9 });
  assert.deepEqual(new Uint8Array(await got.blob.arrayBuffer()), bytes);
  sender.stop();
});

test('nonsense from a phone is refused', () => {
  assert.ok(readAbout(about));
  assert.equal(readAbout({ ...about, beats: [3, 2, 1] }), null);
  assert.equal(readAbout({ ...about, phrases: [[5000, 0, 1]] }), null);
});
