import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Board, D, H, HS, idx, W } from './game';
import { buildScript, Color, type Step } from './script';

const params = new URLSearchParams(location.search);
const INTERVAL = Number(params.get('interval') ?? 5);
const SPEED = Number(params.get('speed') ?? 1);
const START = Number(params.get('start') ?? 0);
const VIEW = params.get('view'); // 'xy' | 'yz' | null (both, side by side)
if (params.has('clean')) document.body.classList.add('clean');

const GRAVITY = 7.5; // cells / s^2
const SPAWN_Y = H + 6;
const CELL = 0.93;

// ---------- renderer & scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.setScissorTest(true);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

scene.background = canvasTexture(4, 256, (g) => {
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#040a1c');
  grad.addColorStop(0.55, '#0a1f3c');
  grad.addColorStop(1, '#0d2a22');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
});

// Depth cue for the flat views: the back of the well sinks into the night.
const DIST = 30;
scene.fog = new THREE.Fog('#0b1d36', DIST - D / 2 - 1, DIST + D / 2 + 24);

scene.add(new THREE.HemisphereLight('#fff1dc', '#1a2a44', 0.9));
const key = new THREE.DirectionalLight('#ffe4bf', 2.4);
key.position.set(9, 20, 9);
key.target.position.set(0, 3, 0);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 });
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.03;
key.shadow.radius = 4;
scene.add(key, key.target);

// ---------- cameras (orthographic, no perspective) ----------
const FRAME = H + 5;
const CY = H / 2 + 1.3;
const camXY = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
camXY.position.set(0, CY, DIST);
camXY.lookAt(0, CY, 0);
const camYZ = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
camYZ.position.set(DIST, CY, 0);
camYZ.lookAt(0, CY, 0);

// ---------- materials ----------
const candy = canvasTexture(128, 128, (g) => {
  g.fillStyle = '#fbf6ec';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#d3243a';
  g.lineWidth = 18;
  for (let i = -128; i < 256; i += 48) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 128, 128);
    g.stroke();
  }
});

const cushion = (color: string, extra: THREE.MeshPhysicalMaterialParameters = {}) =>
  new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.48,
    clearcoat: 0.65,
    clearcoatRoughness: 0.32,
    sheen: 0.9,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color('#fff4e6'),
    ...extra,
  });

const MATERIALS: THREE.MeshPhysicalMaterial[] = [];
MATERIALS[Color.Red] = cushion('#d7263d');
MATERIALS[Color.Gold] = cushion('#f2b84b', { metalness: 0.35, roughness: 0.32 });
MATERIALS[Color.Green] = cushion('#2a9d5c');
MATERIALS[Color.Candy] = cushion('#ffffff', { map: candy });
MATERIALS[Color.Ice] = cushion('#a6d8ec');
MATERIALS[Color.Berry] = cushion('#8e1b2e');
MATERIALS[Color.Silver] = cushion('#d4dbe1', { metalness: 0.45, roughness: 0.3 });
MATERIALS[Color.Holly] = cushion('#6fbf5a');
MATERIALS[Color.Pine] = cushion('#145a3a');
MATERIALS[Color.Fir] = cushion('#1f7a48');

const cubeGeo = new RoundedBoxGeometry(CELL, CELL, CELL, 5, 0.28);

// ---------- set dressing ----------
const floor = new THREE.Mesh(
  new RoundedBoxGeometry(W + 0.9, 0.7, D + 0.9, 4, 0.3),
  new THREE.MeshPhysicalMaterial({ color: '#eef3f7', roughness: 0.92, sheen: 1, sheenColor: new THREE.Color('#ffffff') }),
);
floor.position.y = -0.35;
floor.receiveShadow = true;
scene.add(floor);

const frame = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(W, H, D)),
  new THREE.LineBasicMaterial({ color: '#e8c36a', transparent: true, opacity: 0.55 }),
);
frame.position.y = H / 2;
scene.add(frame);

function wallGrid(axis: 'x' | 'z') {
  const pts: number[] = [];
  const push = (a: number, y: number, b: number, y2: number) =>
    axis === 'z' ? pts.push(a, y, -D / 2, b, y2, -D / 2) : pts.push(-W / 2, y, a, -W / 2, y2, b);
  for (let i = 0; i <= 10; i++) push(i - 5, 0, i - 5, H);
  for (let y = 0; y <= H; y++) push(-5, y, 5, y);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#9fc0e8', transparent: true, opacity: 0.08 }));
}
scene.add(wallGrid('z'), wallGrid('x'));

const dot = canvasTexture(64, 64, (g) => {
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
});

// Fairy-light garlands scalloped along the sky line, one on the front edge of each view.
const BULB_COLORS = ['#ff3b4e', '#ffd166', '#5ee08a', '#7fc8ff', '#fff6e0'];
const bulbs: { halo: THREE.Sprite; phase: number; rate: number }[] = [];
function garland(from: THREE.Vector3, to: THREE.Vector3, layer: number) {
  const wire: THREE.Vector3[] = [];
  const add = (o: THREE.Object3D) => {
    o.layers.set(layer);
    scene.add(o);
  };
  for (let i = 0; i <= 40; i++) {
    const s = i / 40;
    const p = from.clone().lerp(to, s);
    p.y += 0.25 - 0.55 * Math.abs(Math.sin(2 * Math.PI * s));
    wire.push(p);
    if (i % 2 === 0) continue;
    const n = bulbs.length;
    const color = BULB_COLORS[n % BULB_COLORS.length];
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshBasicMaterial({ color, fog: false }));
    bulb.position.copy(p).y -= 0.06;
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: dot, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
    );
    halo.position.copy(bulb.position);
    add(bulb);
    add(halo);
    bulbs.push({ halo, phase: n * 2.399, rate: 1.2 + (n % 7) * 0.23 });
  }
  add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(wire), new THREE.LineBasicMaterial({ color: '#1d4a2c' })));
}
garland(new THREE.Vector3(-W / 2, H, D / 2), new THREE.Vector3(W / 2, H, D / 2), 1);
garland(new THREE.Vector3(W / 2, H, D / 2), new THREE.Vector3(W / 2, H, -D / 2), 2);
camXY.layers.enable(1);
camYZ.layers.enable(2);

// ---------- particles: snow + sparkles ----------
interface Snow { points: THREE.Points; speed: Float32Array; phase: Float32Array; scale: number }
function makeSnow(count: number, scale: number, opacity: number): Snow {
  const pos = new Float32Array(count * 3);
  const speed = new Float32Array(count);
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 24;
    pos[i * 3 + 1] = Math.random() * 20 - 2;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 24;
    speed[i] = 0.4 + Math.random() * 0.6;
    phase[i] = Math.random() * 100;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const points = new THREE.Points(
    g,
    new THREE.PointsMaterial({ map: dot, color: '#ffffff', transparent: true, opacity, depthWrite: false }),
  );
  scene.add(points);
  return { points, speed, phase, scale };
}
const snows = [makeSnow(700, 1, 0.75), makeSnow(260, 1.9, 0.9)];

const SPARKS = 900;
const spark = {
  pos: new Float32Array(SPARKS * 3),
  col: new Float32Array(SPARKS * 3),
  vel: new Float32Array(SPARKS * 3),
  life: new Float32Array(SPARKS),
  base: new Float32Array(SPARKS * 3),
  next: 0,
};
const sparkGeo = new THREE.BufferGeometry();
sparkGeo.setAttribute('position', new THREE.BufferAttribute(spark.pos, 3));
sparkGeo.setAttribute('color', new THREE.BufferAttribute(spark.col, 3));
const sparkMat = new THREE.PointsMaterial({
  map: dot,
  vertexColors: true,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  fog: false,
});
scene.add(new THREE.Points(sparkGeo, sparkMat));
const SPARK_COLORS = ['#ffd166', '#fff3d6', '#ff5a6e', '#8ff0b0'].map((c) => new THREE.Color(c));

function burst(x: number, y: number, z: number, count: number, spread: number) {
  for (let n = 0; n < count; n++) {
    const i = spark.next++ % SPARKS;
    const a = Math.random() * Math.PI * 2;
    const v = 1.5 + Math.random() * 3;
    spark.pos.set([x + (Math.random() - 0.5) * spread, y, z + (Math.random() - 0.5) * spread], i * 3);
    spark.vel.set([Math.cos(a) * v, 1.5 + Math.random() * 3.5, Math.sin(a) * v], i * 3);
    const c = SPARK_COLORS[n % SPARK_COLORS.length];
    spark.base.set([c.r, c.g, c.b], i * 3);
    spark.life[i] = 0.8 + Math.random() * 0.9;
  }
}

// ---------- cushions ----------
interface Spring { t0: number; amp: number; delay: number; sink: number }
interface Cube {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  phase: number;
  springs: Spring[];
  fall?: { from: number; t0: number; dur: number };
  pop?: { t0: number };
}

const toWorld = (x: number, y: number, z: number, out = new THREE.Vector3()) =>
  out.set(x - W / 2 + 0.5, y + 0.5, z - D / 2 + 0.5);

const board = new Board();
let grid: (Cube | null)[] = new Array(W * HS * D).fill(null);
const popping: Cube[] = [];

function newMesh(color: number) {
  const mesh = new THREE.Mesh(cubeGeo, MATERIALS[color]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

/** Damped spring: starts by compressing, overshoots once or twice, settles. */
function springValue(s: Spring, t: number) {
  const e = t - s.t0 - s.delay;
  if (e <= 0) return 0;
  return -s.amp * Math.exp(-4.2 * e) * Math.sin(11 * e);
}

function updateCube(c: Cube, t: number) {
  let y = c.y;
  if (c.fall) {
    const e = (t - c.fall.t0) / c.fall.dur;
    if (e >= 1) {
      c.fall = undefined;
      c.springs.push({ t0: t, amp: 0.2, delay: 0, sink: 0.45 });
    } else y = c.fall.from + (c.y - c.fall.from) * e * e;
  }
  let d = 0;
  let sink = 0;
  c.springs = c.springs.filter((s) => t - s.t0 - s.delay < 2);
  for (const s of c.springs) {
    const v = springValue(s, t);
    d += v;
    sink += v * s.sink;
  }
  const breathe = 1 + 0.014 * Math.sin(t * 1.6 + c.phase);
  let sy = (1 + d) * breathe;
  let sxz = (1 - d * 0.5) * breathe;
  if (c.pop && t >= c.pop.t0) {
    const e = (t - c.pop.t0) / 0.7;
    const s = e < 0.3 ? 1 + 0.3 * Math.sin((e / 0.3) * Math.PI * 0.5) : 1.3 * Math.max(0, 1 - (e - 0.3) / 0.7) ** 2;
    sy = sxz = Math.max(0, s);
    (c.mesh.material as THREE.MeshPhysicalMaterial).emissiveIntensity = Math.max(0, 1 - Math.abs(e - 0.3) * 2) * 1.6;
  }
  toWorld(c.x, y, c.z, c.mesh.position);
  c.mesh.position.y += sink - (1 - sy) * CELL * 0.5;
  c.mesh.scale.set(sxz, sy, sxz);
}

function popCube(c: Cube, t: number, delay = 0) {
  const m = (c.mesh.material as THREE.MeshPhysicalMaterial).clone();
  m.emissive.set('#fff1c9');
  m.emissiveIntensity = 0;
  c.mesh.material = m;
  c.pop = { t0: t + delay };
  popping.push(c);
}

// ---------- the run ----------
const script = buildScript();
type Phase = 'play' | 'over';
let phase: Phase = 'play';
let stepIndex = 0;
let nextSpawn = 0.6;
let overAt = 0;

interface Falling { step: Step; meshes: THREE.Mesh[]; t0: number; v0: number }
/** In spawn order; pieces land in that order so plane clears match the script. */
const falling: Falling[] = [];

function spawn(t: number) {
  const step = script[stepIndex++];
  const meshes = step.shape.map(() => newMesh(step.color));
  falling.push({ step, meshes, t0: t, v0: 0.6 });
}

function updateFalling(t: number) {
  for (const f of [...falling]) {
    const { step, meshes, t0, v0 } = f;
    const e = t - t0;
    const drop = v0 * e + 0.5 * GRAVITY * e * e;
    const y = Math.max(step.y, SPAWN_Y - drop);
    step.shape.forEach(([cx, cy, cz], i) => toWorld(step.x + cx, y + cy, step.z + cz, meshes[i].position));
    if (y <= step.y && f === falling[0]) land(t, v0 + GRAVITY * e);
  }
}

function land(t: number, speed: number) {
  const { step, meshes } = falling.shift()!;
  const amp = Math.min(0.32, 0.08 + speed * 0.018);
  board.place(step.shape, step.x, step.y, step.z, step.color);
  step.shape.forEach(([cx, cy, cz], i) => {
    const c: Cube = {
      mesh: meshes[i],
      x: step.x + cx,
      y: step.y + cy,
      z: step.z + cz,
      phase: Math.random() * 6.28,
      springs: [{ t0: t, amp, delay: 0, sink: 0.6 }],
    };
    grid[idx(c.x, c.y, c.z)] = c;
  });
  // The impact travels down into the cushions underneath and fades with depth.
  const columns = new Map<string, number>();
  for (const [cx, cy, cz] of step.shape) {
    const k = `${step.x + cx},${step.z + cz}`;
    columns.set(k, Math.min(columns.get(k) ?? Infinity, step.y + cy));
  }
  for (const [k, bottom] of columns) {
    const [x, z] = k.split(',').map(Number);
    for (let y = bottom - 1, depth = 1; y >= 0; y--, depth++) {
      const c = grid[idx(x, y, z)];
      if (!c) break;
      c.springs.push({ t0: t, amp: amp * 0.7 ** depth, delay: depth * 0.035, sink: 0.4 });
    }
  }

  const full = board.fullPlanes();
  if (full.length) {
    const tClear = t + 0.45;
    for (const y of full)
      for (let z = 0; z < D; z++)
        for (let x = 0; x < W; x++) {
          const c = grid[idx(x, y, z)]!;
          const r = Math.hypot(x - 4.5, z - 4.5);
          popCube(c, tClear, r * 0.03);
          grid[idx(x, y, z)] = null;
        }
    for (const y of full) burst(0, y + 0.5, 0, 260, 10);
    board.removePlanes(full);
    const next: (Cube | null)[] = new Array(W * HS * D).fill(null);
    for (const c of grid) {
      if (!c) continue;
      const drop = full.filter((y) => y < c.y).length;
      if (drop) {
        c.fall = { from: c.y, t0: tClear + 0.55, dur: Math.sqrt((2 * drop) / GRAVITY) };
        c.y -= drop;
      }
      next[idx(c.x, c.y, c.z)] = c;
    }
    grid = next;
  }

  if (Math.max(...board.heights()) > H) {
    phase = 'over';
    overAt = t + 4;
  }
}

function restart(t: number) {
  const cubes = grid.filter((c): c is Cube => !!c);
  for (const c of cubes) popCube(c, t, (HS - c.y) * 0.12 + Math.random() * 0.25);
  for (let y = 0; y < H + 2; y += 2) burst(0, y, 0, 70, 9);
  grid = new Array(W * HS * D).fill(null);
  board.clear();
  stepIndex = 0;
  phase = 'play';
  nextSpawn = t + 3.5;
}

function reset(t: number) {
  for (const f of falling.splice(0)) for (const m of f.meshes) scene.remove(m);
  restart(t);
}

/** Jumps ahead in the run by placing the first steps instantly. */
function skipTo(n: number) {
  for (stepIndex = 0; stepIndex < Math.min(n, script.length - 1); stepIndex++) {
    const step = script[stepIndex];
    board.place(step.shape, step.x, step.y, step.z, step.color);
    board.removePlanes(board.fullPlanes());
  }
  for (let y = 0; y < HS; y++)
    for (let z = 0; z < D; z++)
      for (let x = 0; x < W; x++) {
        const color = board.get(x, y, z);
        if (!color) continue;
        grid[idx(x, y, z)] = { mesh: newMesh(color - 1), x, y, z, phase: Math.random() * 6.28, springs: [] };
      }
}
skipTo(START);

// ---------- loop ----------
interface View { cam: THREE.OrthographicCamera; x: number; y: number; w: number; h: number }
let views: View[] = [];
const hud = document.getElementById('hud')!;

function layout() {
  const w = innerWidth;
  const h = innerHeight;
  renderer.setSize(w, h);
  hud.querySelectorAll('.label').forEach((l) => l.remove());
  if (VIEW === 'xy' || VIEW === 'yz') views = [{ cam: VIEW === 'xy' ? camXY : camYZ, x: 0, y: 0, w, h }];
  else {
    const s = Math.min(w / 2, h);
    const x0 = (w - 2 * s) / 2;
    const y0 = (h - s) / 2;
    views = [
      { cam: camXY, x: x0, y: y0, w: s, h: s },
      { cam: camYZ, x: x0 + s, y: y0, w: s, h: s },
    ];
  }
  for (const v of views) {
    const a = v.w / v.h;
    const half = FRAME / 2;
    Object.assign(v.cam, { left: -half * Math.max(1, a), right: half * Math.max(1, a), top: half / Math.min(1, a), bottom: -half / Math.min(1, a) });
    v.cam.updateProjectionMatrix();
    const label = document.createElement('div');
    label.className = 'label';
    label.textContent = v.cam === camXY ? 'X · Y' : 'Z · Y';
    label.style.left = `${v.x}px`;
    label.style.top = `${h - v.y - v.h}px`;
    hud.appendChild(label);
  }
  const px = Math.min(...views.map((v) => Math.min(v.w, v.h))) * renderer.getPixelRatio();
  for (const s of snows) (s.points.material as THREE.PointsMaterial).size = (px / 260) * s.scale;
  sparkMat.size = px / 150;
}
addEventListener('resize', layout);
layout();

let paused = false;
addEventListener('keydown', (e) => {
  if (e.key === ' ') paused = !paused;
  else if (e.key === 'r' || e.key === 'R') reset(gameTime);
  else if (e.key === 'f' || e.key === 'F') {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  } else if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('clean');
});

const clock = new THREE.Clock();
let gameTime = 0;

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!paused) gameTime += dt * SPEED;
  const t = gameTime;

  if (!paused) {
    if (phase === 'play' && t >= nextSpawn && stepIndex < script.length) {
      spawn(t);
      nextSpawn = t + INTERVAL;
    }
    updateFalling(t);
    if (phase === 'over' && t >= overAt) restart(t);

    for (const c of grid) if (c) updateCube(c, t);
    for (let i = popping.length - 1; i >= 0; i--) {
      const c = popping[i];
      updateCube(c, t);
      if (t - c.pop!.t0 > 0.7) {
        scene.remove(c.mesh);
        (c.mesh.material as THREE.Material).dispose();
        popping.splice(i, 1);
      }
    }

    for (const s of snows) {
      const p = s.points.geometry.attributes.position as THREE.BufferAttribute;
      const a = p.array as Float32Array;
      for (let i = 0; i < s.speed.length; i++) {
        a[i * 3 + 1] -= s.speed[i] * dt * SPEED;
        a[i * 3] += Math.sin(t * 0.7 + s.phase[i]) * 0.004;
        if (a[i * 3 + 1] < -1.5) a[i * 3 + 1] += 21;
      }
      p.needsUpdate = true;
    }

    for (let i = 0; i < SPARKS; i++) {
      if (spark.life[i] <= 0) {
        spark.col.fill(0, i * 3, i * 3 + 3);
        continue;
      }
      spark.life[i] -= dt * SPEED;
      spark.vel[i * 3 + 1] -= 4 * dt * SPEED;
      for (let k = 0; k < 3; k++) {
        spark.pos[i * 3 + k] += spark.vel[i * 3 + k] * dt * SPEED;
        spark.vel[i * 3 + k] *= 0.985;
      }
      const f = Math.min(1, spark.life[i]);
      for (let k = 0; k < 3; k++) spark.col[i * 3 + k] = spark.base[i * 3 + k] * f * (0.7 + 0.3 * Math.sin(t * 30 + i));
    }
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.color.needsUpdate = true;
  }

  for (const b of bulbs) {
    const tw = 0.5 + 0.5 * Math.sin(t * b.rate + b.phase);
    (b.halo.material as THREE.SpriteMaterial).opacity = 0.25 + 0.75 * tw * tw;
    b.halo.scale.setScalar(0.55 + 0.35 * tw);
  }

  renderer.shadowMap.needsUpdate = true;
  for (const v of views) {
    renderer.setViewport(v.x, v.y, v.w, v.h);
    renderer.setScissor(v.x, v.y, v.w, v.h);
    renderer.render(scene, v.cam);
  }
  requestAnimationFrame(tick);
}
tick();
