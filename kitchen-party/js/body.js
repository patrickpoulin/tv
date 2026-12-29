// A body as the phone sends it and the TV reads it: 13 points, and nothing else about the picture.
// Runs on the TV too, so no ?. or ??.

// Where each point is in MediaPipe's list of 33.
export const POINTS = { nose: 0, shoulderL: 11, shoulderR: 12, elbowL: 13, elbowR: 14, wristL: 15, wristR: 16, hipL: 23, hipR: 24, kneeL: 25, kneeR: 26, ankleL: 27, ankleR: 28 };
const NAMES = Object.keys(POINTS);
export const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

// How many quarter turns put this body the right way up, for a phone whose picture arrives sideways.
export function uprightTurns(marks, aspect) {
  const sh = middle(marks[11], marks[12]), hip = middle(marks[23], marks[24]);
  const x = (hip.x - sh.x) * aspect, y = hip.y - sh.y;
  if (Math.abs(y) >= Math.abs(x)) return y >= 0 ? 0 : 2;
  return x > 0 ? 1 : 3;
}

// Turn one point of a picture `aspect` wide and 1 high by quarter turns, so that `turns` as
// worked out above leaves the body upright. The result is in units of the turned picture's height.
function turned(p, aspect, turns) {
  const x = p.x * aspect, y = p.y;
  if (turns === 1) return { x: (1 - y) / aspect, y: x / aspect };
  if (turns === 3) return { x: y / aspect, y: (aspect - x) / aspect };
  if (turns === 2) return { x: aspect - x, y: 1 - y };
  return { x, y };
}
export const turnedAspect = (aspect, turns) => (turns % 2 ? 1 / aspect : aspect);

// The phone faces the player, so flip the picture: their right hand belongs on the TV's right.
export function pack(marks, aspect, turns) {
  const wide = turnedAspect(aspect, turns), out = [];
  for (const name of NAMES) {
    const m = marks[POINTS[name]], p = turned(m, aspect, turns);
    out.push(Math.round((wide - p.x) * 1000), Math.round(p.y * 1000), Math.round((m.visibility === undefined ? 1 : m.visibility) * 100));
  }
  return out;
}

export function unpack(list) {
  if (!Array.isArray(list) || list.length !== NAMES.length * 3 || !list.every(Number.isFinite)) return null;
  const body = {};
  NAMES.forEach((name, i) => { body[name] = { x: list[i * 3] / 1000, y: list[i * 3 + 1] / 1000, v: list[i * 3 + 2] / 100 }; });
  return body;
}

// MediaPipe always returns every point, even for a coat on a chair, so only believe a clear, big enough torso.
export function believable(marks) {
  const sure = [11, 12, 23, 24].reduce((sum, i) => sum + (marks[i].visibility === undefined ? 1 : marks[i].visibility), 0) / 4;
  const sh = middle(marks[11], marks[12]), hip = middle(marks[23], marks[24]);
  return sure > 0.5 && Math.hypot(hip.x - sh.x, hip.y - sh.y) > 0.06;
}

// ---- On the TV ----

export const torsoOf = (b) => { const s = middle(b.shoulderL, b.shoulderR), h = middle(b.hipL, b.hipR); return Math.hypot(h.x - s.x, h.y - s.y); };

// In torsos, x to the right of the picture's middle and y up from the hips when standing. `fit` is { torso, hip }:
// how long the player's torso is in the picture and how high their hips are, both followed slowly.
export function follow(fit, body, amount) {
  const torso = torsoOf(body), hip = middle(body.hipL, body.hipR).y;
  return fit ? { torso: fit.torso + (torso - fit.torso) * amount, hip: fit.hip + (hip - fit.hip) * amount } : { torso, hip };
}
export function toFloor(body, aspect, fit) {
  const out = {};
  for (const name of Object.keys(body)) out[name] = { x: (body[name].x - aspect / 2) / fit.torso, y: (fit.hip - body[name].y) / fit.torso, v: body[name].v };
  // Points out of the picture are guesses. Hang the legs straight down instead.
  for (const s of ['L', 'R']) {
    if (out[`knee${s}`].v < 0.3) out[`knee${s}`] = { x: out[`hip${s}`].x, y: out[`hip${s}`].y - 0.84, v: 0 };
    if (out[`ankle${s}`].v < 0.3) out[`ankle${s}`] = { x: out[`knee${s}`].x, y: out[`knee${s}`].y - 0.84, v: 0 };
  }
  return out;
}

// Is the player somewhere they can dance? Returns 'ok' or what they should do.
export function placeOf(body, aspect, fit) {
  if (!body) return 'none';
  const x = (middle(body.hipL, body.hipR).x - aspect / 2) / fit.torso, room = aspect / 2 / fit.torso;
  if (body.nose.y < 0.03 || torsoOf(body) > 0.34 || Math.min(body.kneeL.v, body.kneeR.v) < 0.4 || Math.max(body.kneeL.y, body.kneeR.y) > 0.99) return 'back';
  if (torsoOf(body) < 0.09) return 'closer';
  if (room < 1.45) return 'narrow';
  if (Math.abs(x) > Math.max(0.4, room - 1.5)) return x > 0 ? 'left' : 'right';
  return 'ok';
}
export const handsUp = (body) => !!body && Math.max(body.wristL.y, body.wristR.y) < body.nose.y && Math.min(body.wristL.v, body.wristR.v) > 0.3;

// How old a body is when its message arrives: `a` is the phone's own work since the camera saw it.
// For the trip, the phone echoes the TV's clock, and half the quickest recent round trip is it.
export function createTiming() {
  let trips = [];
  return {
    arrive(now, msg) {
      if (Number.isFinite(msg.e) && Number.isFinite(msg.h)) trips.push({ now, trip: Math.max(0, now - msg.e - msg.h) });
      trips = trips.filter((t) => now - t.now < 2000);
      const quickest = trips.length ? Math.min(...trips.map((t) => t.trip)) : 0;
      return now - Math.min(1000, quickest) / 2 - Math.max(0, Math.min(1000, Number(msg.a) || 0));
    },
  };
}
