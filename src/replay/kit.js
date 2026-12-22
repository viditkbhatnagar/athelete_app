// The racket, the ball and the trail it leaves.
import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RingGeometry,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { painted, shade } from './paint.js';

/* 68.5 cm long; its own origin is where the hand holds it, up runs along the shaft */
let strings;
export function racket(frame = '#20242c', accent = '#e0472e') {
  const g = new Group(),
    A = 0.128, // half the width of the head
    B = 0.168,
    at = 0.42,
    paint = new MeshPhysicalMaterial({ color: frame, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    bright = new MeshPhysicalMaterial({ color: accent, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    tape = new MeshStandardMaterial({ color: '#17181b', roughness: 0.9 }),
    N = 64,
    M = 10,
    pos = [],
    idx = [],
    parts = [];
  /* the head: a flat oval beam bent round an egg-shaped ring */
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2,
      low = Math.sin(a) < 0 ? 1.03 : 1,
      x = A * Math.cos(a) * (1 - 0.05 * Math.sin(a)),
      y = B * low * Math.sin(a),
      nx = Math.cos(a) / A,
      ny = Math.sin(a) / B,
      n = Math.hypot(nx, ny);
    for (let j = 0; j < M; j++) {
      const b = (j / M) * Math.PI * 2;
      pos.push(x + (nx / n) * 0.0065 * Math.cos(b), y + at + (ny / n) * 0.0065 * Math.cos(b), 0.0115 * Math.sin(b));
      if (i < N) {
        const p = i * M + j,
          q = i * M + ((j + 1) % M);
        idx.push(p, p + M, q, q, p + M, q + M);
      }
    }
  }
  const head = new BufferGeometry();
  head.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  head.setIndex(idx);
  head.computeVertexNormals();
  parts.push([head, paint]);
  for (const s of [-1, 1]) {
    const arm = new CatmullRomCurve3([
      new Vector3(s * 0.009, 0.135, 0),
      new Vector3(s * 0.017, 0.19, 0),
      new Vector3(s * 0.045, 0.245, 0),
      new Vector3(s * 0.088, 0.298, 0),
    ]);
    parts.push([new TubeGeometry(arm, 14, 0.0082, 8), bright]);
  }
  const bridge = new CatmullRomCurve3([new Vector3(-0.07, 0.277, 0), new Vector3(0, 0.247, 0), new Vector3(0.07, 0.277, 0)]);
  parts.push([new TubeGeometry(bridge, 14, 0.0065, 8), paint]);
  const handle = new CylinderGeometry(0.0155, 0.0165, 0.215, 8);
  handle.translate(0, 0.03, 0);
  parts.push([handle, tape]);
  const butt = new CylinderGeometry(0.0172, 0.0182, 0.014, 8);
  butt.translate(0, -0.083, 0);
  parts.push([butt, tape]);
  for (const [geo, mat] of parts) {
    const m = new Mesh(geo, mat);
    m.castShadow = true;
    g.add(m);
  }
  strings ||= painted(512, 640, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = 'rgba(244,244,236,.95)';
    c.lineWidth = 4.5;
    for (let i = 1; i < 16; i++) (c.beginPath(), c.moveTo((i / 16) * w, 0), c.lineTo((i / 16) * w, h), c.stroke());
    for (let i = 1; i < 19; i++) (c.beginPath(), c.moveTo(0, (i / 19) * h), c.lineTo(w, (i / 19) * h), c.stroke());
  });
  const bed = new Mesh(
    new CircleGeometry(1, 40),
    new MeshBasicMaterial({ map: strings, transparent: true, side: DoubleSide, depthWrite: false, color: '#f3f1e6' }),
  );
  bed.scale.set(A - 0.004, B, 1);
  bed.position.y = at;
  g.add(bed);
  return g;
}

/* the same racket, seen through: only its frame, for the blur of a fast swing */
export function ghost(frame, faint) {
  const g = racket(frame, frame);
  for (const m of g.children) {
    m.castShadow = false;
    m.material = m.material.isMeshBasicMaterial
      ? new MeshBasicMaterial({
          map: strings,
          color: '#f3f1e6',
          transparent: true,
          opacity: faint * 0.55,
          side: DoubleSide,
          depthWrite: false,
        })
      : new MeshStandardMaterial({ color: frame, transparent: true, opacity: faint, depthWrite: false });
    m.renderOrder = 3;
  }
  g.visible = false;
  return g;
}
/* a plain sports watch. Its origin is the middle of the wrist, y runs along the arm toward the hand, z out of the back of the hand */
export function watch() {
  const g = new Group(),
    band = new MeshStandardMaterial({ color: '#1b1d21', roughness: 0.8 }),
    steel = new MeshPhysicalMaterial({ color: '#3a3d42', roughness: 0.32, metalness: 0.8 }),
    glass = new MeshPhysicalMaterial({ color: '#050608', roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04 }),
    strap = new CylinderGeometry(0.0305, 0.0305, 0.021, 32, 1, true),
    add = (geo, m) => {
      const x = new Mesh(geo, m);
      x.castShadow = true;
      g.add(x);
      return x;
    };
  strap.scale(1.06, 1, 0.94);
  band.side = DoubleSide;
  add(strap, band);
  /* the case: a box with round corners */
  const w = 0.0175,
    h = 0.0205,
    r = 0.007,
    pts = [];
  for (let q = 0; q < 4; q++)
    for (let i = 0; i <= 5; i++) {
      const a = ((q + i / 5) * Math.PI) / 2,
        sx = q === 0 || q === 3 ? 1 : -1,
        sy = q < 2 ? 1 : -1;
      pts.push([sx * (w - r) + Math.cos(a) * r, sy * (h - r) + Math.sin(a) * r]);
    }
  const n = pts.length,
    slab = (k, z0, z1, m) => {
      const pos = [],
        idx = [];
      for (const z of [z0, z1]) for (const [x, y] of pts) pos.push(x * k, y * k, z);
      pos.push(0, 0, z1);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        idx.push(i, j, n + j, i, n + j, n + i, n + i, n + j, 2 * n);
      }
      const b = new BufferGeometry();
      b.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
      b.setIndex(idx);
      const flat = b.toNonIndexed();
      flat.computeVertexNormals();
      b.dispose();
      return add(flat, m);
    };
  slab(1, 0.024, 0.0345, steel);
  slab(0.88, 0.0345, 0.0352, glass);
  return g;
}
/* the dark patch under a foot or a ball: {mesh, put(x, z, turn, long, wide, how dark)} */
export function patch(map) {
  const m = new Mesh(
    new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({
      map,
      color: '#000000',
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  m.renderOrder = 1;
  return {
    mesh: m,
    put(x, z, turn, long, wide, dark) {
      m.visible = dark > 0.01;
      m.position.set(x, 0.007, z);
      m.rotation.set(0, turn, 0);
      m.scale.set(wide, 1, long);
      m.material.opacity = dark;
    },
  };
}
export { shade };

export function tennisBall() {
  const felt = painted(256, 128, (c, w, h) => {
    c.fillStyle = '#d3ec3a';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = `rgba(${i % 2 ? '255,255,190' : '120,150,20'},.16)`;
      c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    c.strokeStyle = '#f7f7ea';
    c.lineWidth = 6;
    c.beginPath();
    for (let x = 0; x <= w; x++) c.lineTo(x, h / 2 + Math.sin((x / w) * Math.PI * 4) * h * 0.27);
    c.stroke();
  });
  const m = new Mesh(
    new SphereGeometry(0.0335, 24, 16),
    new MeshStandardMaterial({ map: felt, roughness: 0.9, emissive: new Color('#a9c218'), emissiveIntensity: 0.16 }),
  );
  m.castShadow = true;
  return m;
}

/* a ribbon through the places the ball has just been, always turned to the camera */
export class Trail {
  constructor(scene, colour = '#eefb8a', n = 30) {
    this.n = n;
    const g = new BufferGeometry(),
      c = new Color(colour);
    this.at = new BufferAttribute(new Float32Array(n * 2 * 3), 3).setUsage(DynamicDrawUsage);
    const paint = new Float32Array(n * 2 * 4),
      idx = [];
    for (let i = 0; i < n; i++) {
      for (const s of [0, 1]) paint.set([c.r, c.g, c.b, (1 - i / (n - 1)) ** 1.6 * 0.5], (i * 2 + s) * 4);
      if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    }
    g.setAttribute('position', this.at);
    g.setAttribute('color', new BufferAttribute(paint, 4));
    g.setIndex(idx);
    this.mesh = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, side: DoubleSide, depthWrite: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    scene.add(this.mesh);
  }
  /* places: newest first */
  draw(places, eye, wide) {
    const { n, at } = this,
      a = new Vector3(),
      b = new Vector3();
    for (let i = 0; i < n; i++) {
      const p = places[Math.min(i, places.length - 1)],
        q = places[Math.min(i + 1, places.length - 1)],
        o = places[Math.max(0, Math.min(i - 1, places.length - 1))];
      a.copy(q).sub(o);
      b.copy(eye).sub(p).cross(a);
      const l = b.length(),
        w = (wide * (1 - i / n)) / (l > 1e-7 ? l : 1e9);
      at.setXYZ(i * 2, p.x + b.x * w, p.y + b.y * w, p.z + b.z * w);
      at.setXYZ(i * 2 + 1, p.x - b.x * w, p.y - b.y * w, p.z - b.z * w);
    }
    at.needsUpdate = true;
  }
}
/* where a ball came down */
export function mark(colour) {
  const m = new Mesh(
    new RingGeometry(0.1, 0.15, 40),
    new MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.9, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.012;
  m.renderOrder = 2;
  m.visible = false;
  return m;
}
