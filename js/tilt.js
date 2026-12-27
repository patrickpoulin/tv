// Turns accelerometer readings into a steering value from -1 (left) to 1 (right).

const FULL_LOCK = 32;  // degrees of tilt for full steering
const DEAD_ZONE = 2.5;
const FLAT = 2.2;      // m/s² across the screen; below this the phone is lying flat

// The phone is held sideways like a steering wheel, so its long edge (y) is the
// wheel's horizontal axis and its short edge (x) is vertical. Comparing the two
// gives the wheel's angle. Safari reports gravity with the opposite sign to
// Android, and the phone can be held with either end up; both cases flip x and y
// together, so the ratio, and therefore the steering, comes out the same.
export function wheelAngle(ax, ay, last = 0) {
  if (Math.hypot(ax, ay) < FLAT) return last;
  const angle = (Math.atan2(ax < 0 ? -ay : ay, Math.abs(ax)) * 180) / Math.PI;
  // Past a quarter turn that ratio would jump to the other side. Follow the wheel round.
  for (const turned of [angle - 180, angle + 180]) {
    if (Math.abs(turned - last) < Math.abs(angle - last) && Math.abs(turned) < 130) return turned;
  }
  return angle;
}

export function steerFromAngle(angle) {
  const size = Math.max(0, Math.abs(angle) - DEAD_ZONE) / (FULL_LOCK - DEAD_ZONE);
  return Math.sign(angle) * Math.min(1, size) ** 1.25; // gentler near the middle
}

export function createTilt() {
  const tilt = { angle: 0, steer: 0, live: false };
  let fx = null, fy = null, last = 0;
  tilt.read = (event) => {
    const g = event.accelerationIncludingGravity;
    if (!g || g.x === null || g.y === null) return;
    // Smooth out hand shake over about 60 ms, whatever rate the phone reports at.
    const now = event.timeStamp || performance.now();
    const k = fx === null ? 1 : 1 - Math.exp(-Math.min(100, Math.max(1, now - last)) / 60);
    last = now;
    fx = fx === null ? g.x : fx + (g.x - fx) * k;
    fy = fy === null ? g.y : fy + (g.y - fy) * k;
    tilt.angle = wheelAngle(fx, fy, tilt.angle);
    tilt.steer = steerFromAngle(tilt.angle);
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
