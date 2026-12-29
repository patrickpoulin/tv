import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD, MOVES, beatAt, bodyOf, cardAt, dancerAt, judge, makeRoutine, ratingOf, starsOf, totalOf, RATINGS, mirrorPose } from '../js/moves.js';

const beats = Array.from({ length: 260 }, (_, i) => 0.3 + i * 0.46);
const song = { beats, length: 122, phrases: Array.from({ length: 16 }, (_, i) => ({ beat: i * 16, kind: [0, 1, 1, 2, 3][i % 5], energy: [0.6, 0.9, 0.9, 0.7, 0.95][i % 5] })) };
const routine = makeRoutine(song);

let seed = 7;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
// One card of every move.
const each = Object.keys(MOVES).filter((k) => k !== 'ready').map((move) => ({ move, beat: 32, scored: true }));
const alone = (card) => ({ beats, cards: [card] });

test('a routine fills every phrase, repeats itself when the song does, and ends with the finish', () => {
  assert.equal(routine.cards.length, 32);
  routine.cards.forEach((c, i) => { assert.ok(MOVES[c.move], c.move); assert.equal(c.beat, i * CARD); });
  assert.equal(routine.cards[0].scored, false);
  assert.deepEqual(routine.cards.slice(12, 14).map((c) => c.move), routine.cards.slice(2, 4).map((c) => c.move));
  assert.equal(routine.cards[31].move, 'bow');
  assert.ok(new Set(routine.cards.map((c) => c.move)).size >= 9);
  const short = makeRoutine(song, 60);
  assert.ok(short.end > 50 && short.end < 70, String(short.end));
});

test('beats are found from the time, and the dancer hits each pose on its beat', () => {
  assert.ok(Math.abs(beatAt(beats, beats[10] + 0.23) - 10.5) < 1e-6);
  assert.ok(beatAt(beats, 0) < 0);
  assert.equal(cardAt(routine, 9), 1);
  assert.equal(cardAt(routine, 9999), -1);
  const card = routine.cards[3];
  assert.deepEqual(dancerAt(routine, card.beat + 1).R, MOVES[card.move].poses[1].R);
});

test('following along scores well, even late, small, shaky and off to one side', () => {
  for (const card of each) {
    const r = alone(card);
    for (const late of [0, 0.2, 0.45]) {
      const seen = [];
      for (let time = beats[32] - 0.3; time < beats[40] + 0.6; time += 0.06) {
        const body = bodyOf(dancerAt(r, beatAt(beats, time - late)));
        for (const k of Object.keys(body)) { body[k].x = body[k].x * 0.85 + 0.5 + (random() - 0.5) * 0.14; body[k].y = body[k].y * 0.85 + (random() - 0.5) * 0.14; }
        seen.push({ time, body });
      }
      const score = judge(r, card, seen);
      assert.ok(score > RATINGS[2].from, `${card.move} ${late} late: ${score.toFixed(2)}`);
    }
  }
});

test('standing still, dancing something else or the wrong way round does not', () => {
  for (const card of each) {
    const r = alone(card), dance = (from) => {
      const seen = [];
      for (let time = beats[32] - 0.3; time < beats[40] + 0.6; time += 0.06) seen.push({ time, body: bodyOf(from(beatAt(beats, time - 0.2))) });
      return judge(r, card, seen);
    };
    const still = dance(() => dancerAt({ beats, cards: [] }, 0));
    assert.ok(still < RATINGS[1].from, `${card.move} still: ${still.toFixed(2)}`);
    const others = each.filter((o) => o.move !== card.move && !MOVES[o.move].extra).map((o) => dance((b) => dancerAt(alone(o), b)));
    const high = others.filter((s) => s > RATINGS[2].from).length;
    assert.ok(high <= 2, `${card.move}: ${high} other moves pass for it`);
    if (['fly', 'rope', 'lamp'].includes(card.move)) { const wrong = dance((b) => mirrorPose(dancerAt(r, b))); assert.ok(wrong < RATINGS[1].from, `${card.move} wrong way: ${wrong.toFixed(2)}`); }
  }
});

test('too little to go on is not judged', () => {
  const card = { move: 'shelf', beat: 32, scored: true };
  assert.equal(judge(alone(card), card, []), null);
  assert.equal(ratingOf(null).key, 'cold');
});

test('a perfect dance is the top score and five stars', () => {
  const scored = routine.cards.filter((c) => c.scored);
  assert.equal(totalOf(scored.map(() => RATINGS[3]), routine), 10000);
  assert.equal(starsOf(10000), 5);
  assert.equal(starsOf(0), 0);
});
