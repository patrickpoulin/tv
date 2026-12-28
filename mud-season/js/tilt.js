// Turns accelerometer readings into how far you're leaning, from -1 (forward) to 1 (back).

const FULL_LEAN = 34;  // degrees of tilt for a full lean
const DEAD_ZONE = 3;
const FLAT = 2.2;      // m/s² across the screen; below this the phone is lying flat

// The phone is held sideways and stands in for the bike, which faces right: lift its right end to
// lift the front wheel. Comparing gravity along the two edges gives the angle. Safari reports
// gravity with the opposite sign to Android, and the phone can be held with either end up; both
// cases flip x and y together, so the ratio, and therefore the lean, comes out the same.
export function phoneAngle(ax, ay, last = 0) {
  if (Math.hypot(ax, ay) < FLAT) return last;
  const angle = (Math.atan2(ax < 0 ? ay : -ay, Math.abs(ax)) * 180) / Math.PI;
  // Past a quarter turn that ratio would jump to the other side. Follow the phone round.
  for (const turned of [angle - 180, angle + 180]) {
    if (Math.abs(turned - last) < Math.abs(angle - last) && Math.abs(turned) < 130) return turned;
  }
  return angle;
}

export function leanFromAngle(angle) {
  const size = Math.max(0, Math.abs(angle) - DEAD_ZONE) / (FULL_LEAN - DEAD_ZONE);
  return Math.sign(angle) * Math.min(1, size) ** 1.2; // gentler near level
}

export function createTilt() {
  const tilt = { angle: 0, lean: 0, live: false };
  let fx = null, fy = null, last = 0;
  tilt.read = (event) => {
    const g = event.accelerationIncludingGravity;
    if (!g || g.x === null || g.y === null) return;
    // Smooth out hand shake over about 50 ms, whatever rate the phone reports at.
    const now = event.timeStamp || performance.now();
    const k = fx === null ? 1 : 1 - Math.exp(-Math.min(100, Math.max(1, now - last)) / 50);
    last = now;
    fx = fx === null ? g.x : fx + (g.x - fx) * k;
    fy = fy === null ? g.y : fy + (g.y - fy) * k;
    tilt.angle = phoneAngle(fx, fy, tilt.angle);
    tilt.lean = leanFromAngle(tilt.angle);
    tilt.live = true;
  };
  return tilt;
}

// Must be called straight from a tap: iPhones only show the prompt then.
export async function askForMotion() {
  if (typeof DeviceMotionEvent === 'undefined') return false;
  if (typeof DeviceMotionEvent.requestPermission !== 'function') return true;
  try {
    return (await DeviceMotionEvent.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}
