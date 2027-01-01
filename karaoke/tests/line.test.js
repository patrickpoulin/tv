import test from 'node:test';
import assert from 'node:assert/strict';
import { MOST_EACH, add, callNext, createLine, dropSinger, ended, passOver, refused, remove, start, upcoming, video } from '../js/line.js';

const song = (name, takes = ['aaaaaaaaaaa']) => ({ song: name, artist: 'Someone', takes });
const names = (line) => upcoming(line).map((e) => e.song);

test('the first song calls its singer up, and the night runs through its steps', () => {
  const line = createLine();
  assert.equal(add(line, 1, song('A')), 'added');
  assert.equal(line.phase, 'call');
  assert.equal(ended(line), false);
  assert.ok(start(line));
  assert.equal(start(line), false);
  assert.ok(ended(line));
  assert.equal(line.phase, 'clap');
  callNext(line);
  assert.deepEqual([line.phase, line.now], ['idle', null]);
});

test('singers take turns, however many songs someone adds', () => {
  const line = createLine();
  for (const s of ['A1', 'A2', 'A3']) add(line, 1, song(s));
  for (const s of ['B1', 'B2']) add(line, 2, song(s));
  add(line, 3, song('C1'));
  assert.equal(line.now.song, 'A1');
  assert.deepEqual(names(line), ['B1', 'C1', 'A2', 'B2', 'A3']);
  const sung = [line.now.song];
  for (callNext(line); line.now; callNext(line)) sung.push(line.now.song);
  assert.deepEqual(sung, ['A1', 'B1', 'C1', 'A2', 'B2', 'A3']);
});

test('a blocked video falls back to the song’s other versions', () => {
  const line = createLine();
  add(line, 1, song('A', ['aaaaaaaaaaa', 'bbbbbbbbbbb']));
  assert.equal(video(line), 'aaaaaaaaaaa');
  assert.ok(refused(line));
  assert.equal(video(line), 'bbbbbbbbbbb');
  start(line);
  assert.equal(refused(line), false);
  assert.equal(refused(createLine()), false);
});

test('a song that can’t play doesn’t use up the singer’s turn', () => {
  const line = createLine();
  add(line, 1, song('A1')); add(line, 1, song('A2')); add(line, 2, song('B1'));
  callNext(line);
  assert.equal(line.now.song, 'B1');
  add(line, 2, song('B2')); add(line, 1, song('A3'));
  passOver(line);
  assert.equal(line.now.song, 'B2');
});

test('what phones send is checked', () => {
  const line = createLine();
  for (const bad of [{}, song('', ['aaaaaaaaaaa']), song('A', ['"><script>']), song('A', 'aaaaaaaaaaa'), { takes: ['aaaaaaaaaaa'] }]) assert.equal(add(line, 1, bad), null);
  assert.equal(line.phase, 'idle');
  add(line, 1, song('x'.repeat(500)));
  assert.equal(line.now.song.length, 90);
  for (let i = 0; i < MOST_EACH; i++) assert.equal(add(line, 1, song('A')), 'added');
  assert.equal(add(line, 1, song('A')), 'many');
});

test('songs and singers can be taken out', () => {
  const line = createLine();
  add(line, 1, song('A')); add(line, 2, song('B')); add(line, 2, song('C')); add(line, 3, song('D'));
  remove(line, upcoming(line)[0].id);
  assert.deepEqual(names(line), ['C', 'D']);
  dropSinger(line, 1);
  assert.equal(line.now.song, 'C');
  dropSinger(line, 2);
  assert.equal(line.now.song, 'D');
});
