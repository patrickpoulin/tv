// Draws a race with three.js. Reads the race, never changes it.
import * as THREE from '../vendor/three.min.js';
import { COLORS } from './players.js';
import { MAX_PLAYERS } from './net.js';

const C = {
  sky: '#ffd9a8', skyTop: '#4fa3c7', sea: '#2f8fa8', sand: '#f0d3a0', grass: '#7fae4a', verge: '#93c055',
  road: '#4a4358', dash: '#f7ecd8', cream: '#fff3dc', coral: '#ff5a43', trunk: '#8a5a3c',
  leaf: ['#3f7d3a', '#4f9142', '#2f6b45'], dust: '#e9dcc2', spark: ['#e9dcc2', '#5fc8ff', '#ff9a2e'],
};

const DUST = 220;

export function createRenderer(canvas, track) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.sky);
  scene.fog = new THREE.Fog(C.sky, 110, 420);
  scene.add(new THREE.HemisphereLight('#fff1dc', '#6d8a4a', 1.9));
  const sun = new THREE.DirectionalLight('#ffe2b0', 2.2);
  sun.position.set(-80, 90, -60);
  scene.add(sun);

  buildWorld(scene, track);
  const dust = createDust(scene);
  const seats = Array.from({ length: MAX_PLAYERS }, (_, i) => i);
  const karts = seats.map(() => {
    const model = buildKart();
    model.root.visible = false;
    scene.add(model.root);
    return model;
  });
  const cameras = seats.map(() => new THREE.PerspectiveCamera(60, 1, 0.3, 700));
  const chase = seats.map(() => ({ yaw: null, zoom: 0 }));

  let quality = Math.min(window.devicePixelRatio || 1, 1.5), slow = 0, clock = 0;

  function resize() {
    gl.setPixelRatio(quality);
    gl.setSize(canvas.clientWidth, canvas.clientHeight, false);
  }
  addEventListener('resize', resize);
  resize();

  // If the screen's browser can't keep up, drop the resolution, not the frame rate.
  function keepPace(dt) {
    slow = Math.max(0, slow + (dt > 0.024 ? 1 : -0.5));
    if (slow > 45 && quality > 0.5) { quality *= 0.8; slow = 0; resize(); }
  }

  function poseKarts(race, dt) {
    for (const m of karts) m.root.visible = false;
    for (const k of race.karts) {
      const m = karts[k.slot];
      const lead = k.speed * race.leftover; // smooths over the gap between physics steps
      m.root.visible = true;
      dress(m, race.looks[k.slot]);
      if (k.driftDir && !m.wasDrifting) m.hop = 0.22;
      m.wasDrifting = !!k.driftDir;
      m.hop = Math.max(0, m.hop - dt);
      m.root.position.set(
        k.x + Math.sin(k.yaw) * lead,
        Math.sin((m.hop / 0.22) * Math.PI) * 0.45 + (k.offRoad ? Math.abs(Math.sin(k.distance * 1.7)) * 0.1 : 0),
        k.z + Math.cos(k.yaw) * lead,
      );
      m.root.rotation.y = k.yaw + k.slip;
      const load = k.steer * Math.min(1, Math.abs(k.speed) / 20);
      m.body.rotation.z = load * 0.09;
      m.driver.rotation.z = -load * 0.22;
      for (const w of m.front) w.rotation.y = -k.steer * 0.45;
      m.steeringWheel.rotation.z = k.steer * 1.2;
      for (const w of m.wheels) w.rotation.x += (k.speed * dt) / 0.42;
      m.flame.visible = k.boost > 0;
      m.flame.scale.setScalar(0.8 + Math.random() * 0.5);

      if (dt > 0 && k.speed > 8 && (k.driftDir || k.offRoad) && Math.random() < dt * 70) {
        const colour = k.offRoad ? C.verge : C.spark[k.driftLevel];
        for (const side of [-0.8, 0.8]) {
          const yaw = k.yaw + k.slip;
          dust.puff(
            m.root.position.x - Math.sin(yaw) * 1.1 + Math.cos(yaw) * side, 0.2,
            m.root.position.z - Math.cos(yaw) * 1.1 - Math.sin(yaw) * side, colour, k.driftLevel > 0,
          );
        }
      }
    }
    dust.step(dt);
  }

  function follow(camera, state, k, race, dt) {
    if (state.yaw === null) state.yaw = k.yaw;
    let d = (k.yaw + k.slip * 0.25 - state.yaw) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    state.yaw += d * Math.min(1, dt * 7);
    state.zoom += ((k.boost > 0 ? 1 : 0) - state.zoom) * Math.min(1, dt * 6);
    const p = karts[k.slot].root.position;
    const sx = Math.sin(state.yaw), sz = Math.cos(state.yaw);
    const back = 6.6 + state.zoom * 0.8;
    camera.position.set(p.x - sx * back, 3.3, p.z - sz * back);
    camera.lookAt(p.x + sx * 6, 0.9, p.z + sz * 6);
    camera.fov = (camera.aspect < 1.2 ? 66 : 56) + state.zoom * 9;
  }

  // The grid seen from the front.
  function lobbyShot(camera) {
    const spot = track.place(track.length - 13, 0);
    const f = { x: Math.sin(spot.yaw), z: Math.cos(spot.yaw) }, r = { x: -f.z, z: f.x };
    const sway = Math.sin(clock * 0.25) * 2;
    camera.position.set(spot.x + f.x * 17 + r.x * (-7 + sway), 5.4, spot.z + f.z * 17 + r.z * (-7 + sway));
    camera.lookAt(spot.x, 1, spot.z);
    camera.fov = 44;
  }

  // mode: 'lobby', 'race' or 'results'. panes: [{ slot, x, y, w, h }] as fractions of the screen.
  function draw(race, mode, panes, dt) {
    clock += dt;
    keepPace(dt);
    poseKarts(race, mode === 'lobby' ? 0 : dt);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    gl.setScissorTest(true);
    const list = mode === 'lobby' ? [{ slot: 0, x: 0.42, y: 0, w: 0.58, h: 1 }] : panes;
    for (const pane of list) {
      const camera = cameras[pane.slot];
      camera.aspect = (pane.w * w) / (pane.h * h);
      const kart = race.karts.find((k) => k.slot === pane.slot);
      if (mode === 'lobby') lobbyShot(camera);
      else follow(camera, chase[pane.slot], kart, race, dt);
      camera.updateProjectionMatrix();
      // Don't let a kart tailgating this one fill the view.
      for (const k of race.karts) {
        const m = karts[k.slot].root;
        const away = m.position.distanceTo(camera.position);
        m.visible = k === kart || mode === 'lobby' || away > 4.6;
        // Names stay readable at a distance. Nobody needs one over their own kart.
        const { tag } = karts[k.slot];
        tag.visible = away < 130 && (k !== kart || mode !== 'race');
        const size = Math.max(0.75, away * (pane.h < 1 ? 0.075 : 0.05));
        tag.scale.set(size * TAG_SHAPE, size, 1);
        tag.position.y = 2.35 + size / 2;
      }
      const box = [pane.x * w, (1 - pane.y - pane.h) * h, pane.w * w, pane.h * h];
      gl.setViewport(...box);
      gl.setScissor(...box);
      gl.render(scene, camera);
    }
  }

  return { draw, resetCameras() { for (const c of chase) c.yaw = null; } };
}

// ---- World ----

const flat = (opts) => new THREE.MeshLambertMaterial({ flatShading: true, ...opts });

// A band following the track between two sideways offsets (and heights).
function ribbon(track, a, b, colourAt, every = 1) {
  const pos = [], col = [], colour = new THREE.Color();
  const n = track.count;
  const edge = (i, [side, y]) => {
    const p = track.points[i % n];
    return [p.x - p.tz * side, y, p.z + p.tx * side];
  };
  for (let i = 0; i < n; i++) {
    const c = colourAt(Math.floor(i / every));
    if (!c) continue;
    const A = edge(i, a), B = edge(i, b), A2 = edge(i + 1, a), B2 = edge(i + 1, b);
    pos.push(...A, ...B, ...A2, ...B, ...B2, ...A2);
    colour.set(c);
    for (let k = 0; k < 6; k++) col.push(colour.r, colour.g, colour.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

function buildWorld(scene, track) {
  // Sky
  const dome = new THREE.SphereGeometry(600, 24, 12);
  const low = new THREE.Color(C.sky), high = new THREE.Color(C.skyTop), mix = new THREE.Color();
  const skyColours = [];
  const dp = dome.attributes.position;
  for (let i = 0; i < dp.count; i++) {
    mix.copy(low).lerp(high, Math.min(1, Math.max(0, dp.getY(i) / 330)));
    skyColours.push(mix.r, mix.g, mix.b);
  }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(skyColours, 3));
  scene.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));

  // Island
  const xs = track.points.map((p) => p.x), zs = track.points.map((p) => p.z);
  const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 };
  const reach = { x: (Math.max(...xs) - Math.min(...xs)) / 2 + 75, z: (Math.max(...zs) - Math.min(...zs)) / 2 + 75 };
  const disc = (colour, y, grow) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshLambertMaterial({ color: colour }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(mid.x, y, mid.z);
    m.scale.set(reach.x + grow, reach.z + grow, 1);
    scene.add(m);
  };
  disc(C.sea, -0.9, 600);
  disc(C.sand, -0.5, 16);
  disc(C.grass, -0.2, 0);

  // Road, from the ground up
  const R = track.roadHalf, W = track.wallHalf;
  scene.add(ribbon(track, [-W, -0.06], [W, -0.06], () => C.verge));
  scene.add(ribbon(track, [-R, 0], [R, 0], () => C.road));
  scene.add(ribbon(track, [-0.16, 0.03], [0.16, 0.03], (i) => (i % 3 === 0 ? C.dash : null), 2));
  for (const s of [-1, 1]) {
    scene.add(ribbon(track, [s * (R - 0.5), 0.04], [s * (R + 0.5), 0.04], (i) => (i % 2 ? C.cream : C.coral), 2));
    scene.add(ribbon(track, [s * W, -0.2], [s * W, 0.95], (i) => (i % 2 ? C.cream : '#e8d9bd'), 3));
    scene.add(ribbon(track, [s * W, 0.95], [s * (W + 0.45), 0.95], () => C.coral));
    scene.add(ribbon(track, [s * (W + 0.45), 0.95], [s * (W + 0.45), -0.2], () => C.cream));
  }

  startLine(scene, track);
  cornerBoards(scene, track);
  trees(scene, track, mid, reach);
}

function startLine(scene, track) {
  const spot = track.place(0, 0);
  const group = new THREE.Group();
  group.position.set(spot.x, 0, spot.z);
  group.rotation.y = spot.yaw;
  scene.add(group);

  const R = track.roadHalf, size = 1;
  const tile = new THREE.InstancedMesh(new THREE.PlaneGeometry(size, size), new THREE.MeshLambertMaterial(), R * 2 * 3);
  const m = new THREE.Matrix4(), rot = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  let n = 0;
  for (let x = 0; x < R * 2; x++) {
    for (let z = 0; z < 3; z++) {
      m.makeTranslation(x - R + 0.5, 0.06, z - 1).multiply(rot);
      tile.setMatrixAt(n, m);
      tile.setColorAt(n++, new THREE.Color((x + z) % 2 ? '#2a2433' : C.cream));
    }
  }
  group.add(tile);

  const box = (w, h, d, colour, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), flat({ color: colour }));
    mesh.position.set(x, y, z);
    group.add(mesh);
  };
  const side = track.wallHalf + 0.9;
  for (const s of [-1, 1]) box(0.9, 8, 0.9, C.cream, s * side, 4, 0);
  box(side * 2 + 0.9, 1.7, 0.8, C.coral, 0, 7.6, 0);
  for (let i = -5; i <= 5; i++) box(0.9, 0.9, 0.9, i % 2 ? '#2a2433' : C.cream, i * 2.1, 7.6, 0);

  // Grandstand with a crowd
  const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, 0.9, 0.5), flat({}), 4 * 26);
  n = 0;
  for (let row = 0; row < 4; row++) {
    const x = side + 4 + row * 1.6;
    box(1.6, 1 + row * 1.1, 30, '#d8c6a6', x, (1 + row * 1.1) / 2, -14);
    for (let i = 0; i < 26; i++) {
      m.makeTranslation(x, 1.4 + row * 1.1, -28 + i * 1.12);
      crowd.setMatrixAt(n, m);
      crowd.setColorAt(n++, new THREE.Color([...COLORS.map((p) => p.color), C.cream, '#4a4358'][Math.floor(Math.random() * (COLORS.length + 2))]));
    }
  }
  group.add(crowd);
}

// Chevron boards on the outside of the tight corners, pointing the way round.
function cornerBoards(scene, track) {
  const arrow = new THREE.Shape([[-0.9, -0.9], [0, -0.9], [0.9, 0], [0, 0.9], [-0.9, 0.9], [0, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  const arrowGeo = new THREE.ShapeGeometry(arrow), boardGeo = new THREE.BoxGeometry(2.6, 2.4, 0.2);
  const arrowMat = new THREE.MeshBasicMaterial({ color: C.cream }), boardMat = flat({ color: C.coral });
  const gap = 7;
  for (let i = 0; i < track.count; i += gap) {
    const p = track.points[i], q = track.points[track.wrap(i + 8)];
    const bend = p.tx * q.tz - p.tz * q.tx; // positive turns right
    if (Math.abs(bend) < 0.36) continue;
    const s = -Math.sign(bend) * (track.wallHalf + 1.4);
    const g = new THREE.Group();
    g.position.set(p.x - p.tz * s, 1.9, p.z + p.tx * s);
    g.rotation.y = Math.atan2(-p.tx, -p.tz); // face oncoming karts
    const face = new THREE.Mesh(arrowGeo, arrowMat);
    face.position.z = 0.12;
    if (bend < 0) face.rotation.z = Math.PI;
    g.add(new THREE.Mesh(boardGeo, boardMat), face);
    scene.add(g);
  }
}

function trees(scene, track, mid, reach) {
  const spots = [];
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; // same island every time
  const clear = (track.wallHalf + 4) ** 2;
  const line = track.place(-14, -(track.wallHalf + 8)), stand = track.place(-14, track.wallHalf + 8);
  while (spots.length < 300) {
    const a = random() * Math.PI * 2, r = Math.sqrt(random()) * 0.97;
    const x = mid.x + Math.cos(a) * r * reach.x, z = mid.z + Math.sin(a) * r * reach.z;
    if (Math.hypot(x - stand.x, z - stand.z) < 20 || Math.hypot(x - line.x, z - line.z) < 20) continue;
    if (track.points.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > clear)) spots.push([x, z, 0.8 + random() * 0.9, random()]);
  }
  const parts = [
    { geo: new THREE.CylinderGeometry(0.3, 0.42, 2, 6).translate(0, 1, 0), colour: () => C.trunk },
    { geo: new THREE.ConeGeometry(2.1, 3.4, 7).translate(0, 3.4, 0), colour: (t) => C.leaf[Math.floor(t * 3)] },
    { geo: new THREE.ConeGeometry(1.5, 2.8, 7).translate(0, 5.2, 0), colour: (t) => C.leaf[Math.floor(t * 3)] },
  ];
  const o = new THREE.Object3D();
  for (const part of parts) {
    const mesh = new THREE.InstancedMesh(part.geo, flat({}), spots.length);
    spots.forEach(([x, z, size, t], i) => {
      o.position.set(x, -0.2, z);
      o.rotation.y = t * 6;
      o.scale.setScalar(size);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, new THREE.Color(part.colour(t)));
    });
    scene.add(mesh);
  }
}

// ---- Karts ----

const TAG_SHAPE = 4; // width over height

function createTag() {
  const canvas = document.createElement('canvas');
  canvas.height = 96;
  canvas.width = 96 * TAG_SHAPE;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, fog: false, depthWrite: false }));
}

// Paint a kart and its name tag, but only when something has changed.
function dress(model, look) {
  if (model.look === look) return;
  model.look = look;
  model.paint.color.set(look.color);
  const texture = model.tag.material.map, canvas = texture.image, ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = "italic 800 74px 'Barlow Condensed', 'Arial Narrow', sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#2a2433';
  ctx.fillStyle = look.color;
  ctx.strokeText(look.name, canvas.width / 2, 50, canvas.width - 20);
  ctx.fillText(look.name, canvas.width / 2, 50, canvas.width - 20);
  texture.needsUpdate = true;
}

function buildKart() {
  const root = new THREE.Group(), body = new THREE.Group(), driver = new THREE.Group();
  root.add(body);
  const paint = flat({}), dark = flat({ color: '#2a2433' }), cream = flat({ color: C.cream });
  const add = (parent, geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  add(body, box(1.25, 0.3, 2.5), dark, 0, 0.38, 0);
  const nose = add(body, new THREE.CylinderGeometry(0.42, 0.68, 1.2, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI / 2), paint, 0, 0.6, 1.05);
  nose.scale.y = 0.62;
  add(body, box(1.9, 0.14, 0.42), paint, 0, 0.36, 1.72);
  for (const s of [-1, 1]) add(body, box(0.36, 0.42, 1.25), paint, s * 0.78, 0.52, -0.05);
  add(body, box(1, 0.8, 0.28), dark, 0, 0.95, -0.72).rotation.x = -0.2;
  add(body, box(1.1, 0.5, 0.6), cream, 0, 0.72, -1.15);
  for (const s of [-1, 1]) add(body, new THREE.CylinderGeometry(0.12, 0.12, 0.5, 8).rotateX(Math.PI / 2), dark, s * 0.32, 0.72, -1.6);
  add(body, box(1.7, 0.1, 0.4), paint, 0, 1.3, -1.4);
  for (const s of [-1, 1]) add(body, box(0.08, 0.5, 0.3), dark, s * 0.6, 1.05, -1.4);

  body.add(driver);
  driver.position.set(0, 0.75, -0.3);
  add(driver, box(0.72, 0.75, 0.5), cream, 0, 0.35, 0);
  add(driver, new THREE.IcosahedronGeometry(0.46, 1), paint, 0, 1.02, 0.02);
  add(driver, box(0.66, 0.24, 0.2), dark, 0, 1.04, 0.37);
  for (const s of [-1, 1]) add(driver, box(0.18, 0.18, 0.75), cream, s * 0.36, 0.45, 0.4);

  const steeringWheel = add(body, new THREE.TorusGeometry(0.27, 0.06, 6, 12), dark, 0, 1.15, 0.5);

  const tyre = new THREE.CylinderGeometry(0.42, 0.42, 0.4, 12).rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.2, 0.2, 0.42, 6).rotateZ(Math.PI / 2);
  const wheels = [], front = [];
  for (const [x, z] of [[-0.95, 1.05], [0.95, 1.05], [-0.98, -1], [0.98, -1]]) {
    const pivot = new THREE.Group(), spin = new THREE.Group();
    pivot.position.set(x, 0.42, z);
    spin.add(new THREE.Mesh(tyre, dark), new THREE.Mesh(hub, cream));
    pivot.add(spin);
    root.add(pivot);
    wheels.push(spin);
    if (z > 0) front.push(pivot);
  }

  const flame = new THREE.Group();
  for (const s of [-1, 1]) add(flame, new THREE.ConeGeometry(0.2, 1.1, 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffb02e' }), s * 0.32, 0, -0.5);
  flame.position.set(0, 0.72, -1.8);
  flame.visible = false;
  body.add(flame);

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: '#1c1626', transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(1.35, 1.95, 1);
  shadow.position.y = 0.08;
  root.add(shadow);

  const tag = createTag();
  root.add(tag);

  return { root, body, driver, paint, tag, look: null, front, wheels, steeringWheel, flame, hop: 0, wasDrifting: false };
}

function createDust(scene) {
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshBasicMaterial(), DUST);
  mesh.frustumCulled = false;
  const bits = Array.from({ length: DUST }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spark: false }));
  const o = new THREE.Object3D(), colour = new THREE.Color();
  bits.forEach((_, i) => mesh.setColorAt(i, colour));
  scene.add(mesh);
  let next = 0;
  return {
    puff(x, y, z, c, spark) {
      const v = spark ? 4 : 1.4, i = next;
      next = (next + 1) % DUST;
      Object.assign(bits[i], { life: spark ? 0.35 : 0.4, x, y, z, vx: (Math.random() - 0.5) * v, vy: 1 + Math.random() * v, vz: (Math.random() - 0.5) * v, spark });
      mesh.setColorAt(i, colour.set(c));
      mesh.instanceColor.needsUpdate = true;
    },
    step(dt) {
      bits.forEach((b, i) => {
        b.life = Math.max(0, b.life - dt);
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        if (b.spark) b.vy -= 12 * dt;
        o.position.set(b.x, b.y, b.z);
        o.scale.setScalar(b.life === 0 ? 0 : b.spark ? 0.45 : 0.25 + (0.4 - b.life) * 1.3);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
