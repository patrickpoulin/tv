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
