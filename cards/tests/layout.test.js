import test from 'node:test';
import assert from 'node:assert/strict';
import { fitHand } from '../js/layout.js';

test('any likely hand fits on a phone, with cards big enough to tap', () => {
  for (const [w, h] of [[351, 430], [296, 300], [700, 180]]) {
    for (let n = 1; n <= 30; n++) {
      const fit = fitHand(n, w, h);
      assert.ok(fit.width + (fit.perRow - 1) * fit.stepX <= w + 0.01, `${n} cards too wide for ${w}x${h}`);
      assert.ok(fit.total <= h + 0.01, `${n} cards too tall for ${w}x${h}`);
      assert.ok(fit.perRow * fit.rows >= n);
      if (n <= 15) assert.ok(fit.stepX >= 30, `${n} cards: only ${fit.stepX}px each on ${w}x${h}`);
    }
  }
});
