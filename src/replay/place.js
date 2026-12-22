// What stands round the courts: two towers, the walk with its lamps, hedges, trees and the city in the haze. Drawn after the look of the
// place where he plays, with plain made-up parts: nothing here is a copy of a picture, and no sign or name appears.
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Sprite,
  SpriteMaterial,
} from 'three';
import { Bricks } from './bricks.js';
import { roomsLit } from './light.js';
import {
  farTower,
  frond,
  halo,
  lattice,
  leaves,
  panes,
  paving,
  railing,
  stripes,
  tiger,
  villa,
  vines,
  wall,
  wallBumps,
  weather,
} from './paint.js';
import { seeded } from './rally.js';

/* the fence round both courts; his court is in the middle of the scene, the other one lies `gap` metres to the west */
export const YARD = { east: -9.5, west: 26.3, south: -16.9, north: 17.3, gap: 15, high: 3 };
const F = 3, // one floor
  BASE = 0.5; // the ground floor stands a step above the courts

/* ---- the tower at the far end ---- */
const X = 2.8,
  FACE = -19.6;
function farEnd(b, rnd, room) {
  const floors = 20,
    top = BASE + floors * F,
    half = 8.2,
    bay = 3.45,
    pane = (turn, at, u0, u1, y0, y1, kind) => room(b, turn, at, u0, u1, y0, y1, kind);
  for (const s of [-1, 1]) {
    const lo = s < 0 ? X - half : X + bay,
      hi = s < 0 ? X - bay : X + half;
    b.face('plaster', 0, FACE, lo, hi, -0.2, top);
    /* the sides of the block, back to the wings */
    b.face('plaster', s < 0 ? 3 : 1, X + s * half, s < 0 ? FACE - 13 : -FACE, s < 0 ? FACE : -(FACE - 13), -0.2, top, { tint: 0.96 });
    /* the wings, whiter and further back, with balconies on their outer edge */
    const out = X + s * (s < 0 ? 17.7 : 16.9);
    b.face('white', 0, FACE - 13, Math.min(X + s * half, out), Math.max(X + s * half, out), -0.2, top);
    b.face('white', s < 0 ? 3 : 1, out, s < 0 ? FACE - 26 : -(FACE - 13), s < 0 ? FACE - 13 : -(FACE - 26), -0.2, top, { tint: 0.9 });
    /* niches of the balconies: their outer wall */
    b.face('plaster', s < 0 ? 1 : 3, X + s * bay, s < 0 ? -FACE : FACE - 1, s < 0 ? -(FACE - 1) : FACE, 0, top, { tint: 0.72 });
  }
  b.box('plaster', X - 0.13, X + 0.13, 0, top, FACE - 1, FACE + 0.5, { skip: 'Zb', tint: 0.98 });
  /* joints in the plaster every third floor */
  for (let y = 6.3; y < top; y += 9)
    for (const [a, z] of [
      [y, 0.004],
      [y + 0.46, 0.004],
    ])
      for (const s of [-1, 1])
        b.face('plaster', 0, FACE + z, s < 0 ? X - half : X + bay, s < 0 ? X - bay : X + half, a, a + 0.035, { tint: 0.62 });

  for (let n = 0; n < floors; n++) {
    const y = BASE + n * F;
    for (const s of [-1, 1]) {
      const u0 = s < 0 ? X - bay : X + 0.13,
        u1 = s < 0 ? X - 0.13 : X + bay;
      /* the wall at the back of the balcony, darker under the ceiling */
      b.face('plaster', 0, FACE - 1, u0, u1, y, y + F - 0.4, { tint: [0.84, 0.84, 0.6, 0.6] });
      if (n) {
        b.box('plaster', u0, u1, y - 0.44, y, FACE - 1, FACE + 0.95, { skip: 'Z', under: 0.5, over: 0.8, tint: 0.97 + rnd() * 0.06 });
        b.face('rail', 0, FACE + 0.9, u0 + (s < 0 ? -0.02 : 0.05), u1 + (s < 0 ? -0.05 : 0.02), y, y + 1.02, {
          uv: [0, 0, (u1 - u0) / 1.35, 1],
        });
        const end = s < 0 ? u0 : u1;
        b.face('rail', s < 0 ? 3 : 1, end, s < 0 ? FACE : -(FACE + 0.9), s < 0 ? FACE + 0.9 : -FACE, y, y + 1.02, { uv: [0, 0, 0.66, 1] });
        const door = u0 + (s < 0 ? 1.15 : 0.75) + rnd() * 0.25;
        pane(0, FACE - 0.97, door, door + 1.6, y + 0.03, y + 2.16, 'door');
        if (rnd() < 0.62) unit(b, s < 0 ? u0 + 0.75 : u0 + 0.6, y + 1.85, FACE - 0.78, 0);
        if (rnd() < 0.42) laundry(b, rnd, u0 + 0.3, u1 - 0.3, y, FACE + 0.35);
        if (rnd() < 0.3) pots(b, rnd, u0 + 0.3, u1 - 0.3, y, FACE + 0.72);
      } else {
        b.box('plaster', u0, u1, 0, y, FACE - 1, FACE - 0.6, { skip: 'Z', tint: 0.8 });
        pane(0, FACE - 0.97, u0 + 0.85, u0 + 2.45, y + 0.35, y + 1.95, 'wide');
      }
      /* the small windows under their hoods */
      const c = X + s * 6.5;
      pane(0, FACE + 0.012, c - 0.36, c + 0.36, y + 0.72, y + 1.74, 'small');
      b.box('plaster', c - 0.66, c + 0.66, y + 1.96, y + 2.07, FACE, FACE + 0.48, { skip: 'Z', tint: 0.8, over: 0.62, under: 0.42 });
      b.box('plaster', c - 0.42, c + 0.42, y + 0.63, y + 0.7, FACE, FACE + 0.07, { skip: 'Z', tint: 0.9 });
      /* balconies on the sides of the block and of the wings */
      if (n) {
        side(b, rnd, pane, s, X + s * half, FACE - 1.4, FACE - 4.5, y, 'plaster');
        if (rnd() < 0.6) unit(b, X + s * (half + 0.2), y + 1.3, FACE - 0.75, s < 0 ? 3 : 1);
        side(b, rnd, pane, s, X + s * (s < 0 ? 17.7 : 16.9), FACE - 13.4, FACE - 16.6, y, 'white');
      }
    }
  }
  /* striped panels in raised frames, three floors to a group */
  const panels = (key, x0, z, from, tall, rows) => {
    const w = 1.2;
    b.box(key, x0, x0 + 0.13, from, from + tall, z, z + 0.13, { skip: 'Zb', tint: 1.03 });
    b.box(key, x0 + w - 0.13, x0 + w, from, from + tall, z, z + 0.13, { skip: 'Zb', tint: 1.03 });
    b.box(key, x0, x0 + w, from - 0.1, from + 0.06, z, z + 0.17, { skip: 'Z', tint: 1.03, under: 0.5 });
    b.box(key, x0, x0 + w, from + tall - 0.08, from + tall + 0.05, z, z + 0.15, { skip: 'Z', tint: 1.03 });
    for (const [lo, hi, pale] of rows) {
      const at = rnd() * 0.5;
      b.face(pale ? 'pale' : 'stripes', 0, z + 0.03, x0 + 0.13, x0 + w - 0.13, from + lo, from + hi, {
        uv: [0, at, 1, at + (hi - lo) / 4.4],
      });
    }
  };
  const THREE = [
    [0.28, 1.6],
    [1.95, 4.25],
    [4.6, 6.8],
  ];
  for (const x of [X - 4.72, X + 3.52]) {
    panels('plaster', x, FACE, 1.2, 4.4, [
      [0.3, 1.7, x < X],
      [2.05, 4.15],
    ]);
    for (let y = 7.3; y < top - 6; y += 9) panels('plaster', x, FACE, y, 7.1, THREE);
  }
  for (let y = 1; y < top - 6; y += 9) panels('white', X + 10.7, FACE - 13, y, 7.1, THREE);
}
/* a balcony standing out from a side wall */
function side(b, rnd, pane, s, wall, z1, z0, y, key) {
  const out = wall + s * 1.45,
    x0 = Math.min(wall, out),
    x1 = Math.max(wall, out),
    turn = s < 0 ? 3 : 1,
    along = (lo, hi) => (s < 0 ? [lo, hi] : [-hi, -lo]);
  b.box(key, x0, x1, y - 0.42, y, z0, z1, { skip: s < 0 ? 'x' : 'X', under: 0.5, over: 0.8 });
  b.face('rail', 0, z1 - 0.03, x0 + 0.02, x1 - 0.02, y, y + 1.02, { uv: [0, 0, 1.05, 1] });
  b.face('rail', turn, out - s * 0.03, ...along(z0, z1), y, y + 1.02, { uv: [0, 0, 2.3, 1] });
  pane(turn, wall + s * 0.012, ...along(z0 + 0.7, z0 + 2.3), y + 0.03, y + 2.16, 'door');
  if (rnd() < 0.35) laundry(b, rnd, x0 + 0.15, x1 - 0.1, y, z1 - 0.3);
}
/* the outdoor half of an air conditioner */
function unit(b, x, y, z, turn) {
  const [w, d] = turn % 2 ? [0.3, 0.78] : [0.78, 0.3];
  b.box('metal', x - w / 2, x + w / 2, y, y + 0.54, z - d / 2, z + d / 2, { tint: [0.8, 0.79, 0.76], under: 0.3 });
  const c = [0.16, 0.16, 0.17];
  if (turn === 2) b.face('metal', 2, z - d / 2 - 0.006, -x - 0.12, -x + 0.3, y + 0.07, y + 0.47, { tint: c });
  else if (!turn) b.face('metal', 0, z + d / 2 + 0.006, x - 0.3, x + 0.12, y + 0.07, y + 0.47, { tint: c });
  else
    b.face(
      'metal',
      turn,
      x + (turn === 1 ? 1 : -1) * (w / 2 + 0.006),
      turn === 1 ? -z - 0.3 : z - 0.12,
      turn === 1 ? -z + 0.12 : z + 0.3,
      y + 0.07,
      y + 0.47,
      { tint: c },
    );
}
const CLOTHES = ['#e9e6e0', '#33405e', '#8c3a3a', '#c9b9a2', '#4b6b63', '#b87c8c', '#222428', '#cfa54b', '#7f93b4'];
function laundry(b, rnd, x0, x1, y, z, turn = 0) {
  if (turn === 2) [x0, x1] = [-Math.max(x0, x1), -Math.min(x0, x1)];
  let x = x0 + rnd() * 0.3;
  while (x < x1 - 0.25) {
    const w = 0.25 + rnd() * 0.4,
      h = 0.45 + rnd() * 0.7,
      c = new Color(CLOTHES[Math.floor(rnd() * CLOTHES.length)]).toArray(),
      dim = c.map(v => v * 0.7);
    b.face('cloth', turn, z + rnd() * 0.05, x, Math.min(x1, x + w), y + 1.85 - h, y + 1.85, { tint: [c, dim, c, dim] });
    x += w + 0.03 + rnd() * 0.25;
  }
}
function pots(b, rnd, x0, x1, y, z) {
  for (let x = x0; x < x1; x += 0.35 + rnd() * 0.5) {
    const h = 0.25 + rnd() * 0.35;
    b.box('cloth', x - 0.09, x + 0.09, y, y + 0.18, z - 0.09, z + 0.09, { tint: [0.4, 0.17, 0.1] });
    bush(b, rnd, x, y + 0.18 + h * 0.5, z, 0.2, h * 0.6, 0.2, 5, 0.34);
  }
}

/* ---- towers with curved balconies, set off from floor to floor, and waves round the top floors ---- */
/* a balcony whose edge is the line `pts` ([along, out]): slab, solid ends and a railing between them */
function ledge(b, pts, y, { near, solid = () => true, high = 0.95 }) {
  const n = pts.length - 1,
    nor = pts.map((_, k) => {
      const a = pts[Math.max(0, k - 1)],
        c = pts[Math.min(n, k + 1)],
        d = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      return [(a[1] - c[1]) / d, 0, -(c[0] - a[0]) / d];
    });
  let run = 0;
  for (let i = 0; i < n; i++) {
    const [xa, oa] = pts[i],
      [xb, ob] = pts[i + 1],
      l = Math.hypot(xb - xa, ob - oa),
      full = solid((i + 0.5) / n),
      up = full ? y + high : y,
      nn = { n: [nor[i + 1], nor[i], nor[i], nor[i + 1]] };
    b.quad('pearl', [xb, y - 0.34, -ob], [xa, y - 0.34, -oa], [xa, up, -oa], [xb, up, -ob], nn);
    b.quad('pearl', [xa, y - 0.34, 0], [xb, y - 0.34, 0], [xb, y - 0.34, -ob], [xa, y - 0.34, -oa], { n: [0, -1, 0], tint: 0.42 });
    if (near) b.quad('pearl', [xa, y, -oa], [xb, y, -ob], [xb, y, 0], [xa, y, 0], { n: [0, 1, 0], tint: 0.7 });
    if (!full && near)
      b.quad('rail', [xb, y, -ob], [xa, y, -oa], [xa, y + 1, -oa], [xb, y + 1, -ob], {
        ...nn,
        uv: [run / 1.35, 0, (run + l) / 1.35, 1],
        tint: 1.3,
      });
    run += l;
  }
}
const bow = (from, to, out, n) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const s = (i / n) * 2 - 1;
      return [from + ((to - from) * i) / n, out * (1 - Math.abs(s) ** 3)];
    }),
  wave = (from, to, n, at) =>
    Array.from({ length: n + 1 }, (_, i) => [from + ((to - from) * i) / n, 1.55 + 0.85 * Math.sin((i / n) * (to - from) * 0.56 + at)]);
/* from, to: its foot, with the front on the left of the way from one to the other */
function curved(b, rnd, room, from, to, { floors = 21, deep = 15, near = false } = {}) {
  b.along(from, to, w => {
    const top = BASE + floors * F,
      crown = floors - 5,
      units = Math.max(1, Math.round(w / 21)),
      U = w / units,
      fine = near ? 12 : 7;
    b.face('cream', 2, 0, -w, 0, -0.2, top, { tint: near ? 0.92 : 0.66 });
    b.face('cream', 3, 0, 0, deep, -0.2, top, { tint: 0.95 });
    b.face('cream', 1, w, -deep, 0, -0.2, top, { tint: 0.95 });
    for (let k = 0; k < units; k++) {
      const x = k * U,
        at = k * 1.7;
      for (const p of [0.355, 0.645]) b.box('pearl', x + p * U - 0.28, x + p * U + 0.28, 0, BASE + crown * F, -0.62, 0, { skip: 'zb' });
      for (let n = 0; n < floors; n++) {
        const y = BASE + n * F;
        for (const c of [0.1, 0.24, 0.43, 0.57, 0.76, 0.9]) {
          const u = x + c * U,
            wide = U * 0.052;
          room(b, 2, -0.02, -u - wide, -u + wide, y + (near && !n ? 0.5 : 0.08), y + 2.15, 'wide');
        }
        if (!n) continue;
        if (n < crown) {
          const off = n % 2 ? 0.012 * U : -0.012 * U;
          ledge(b, bow(x + 0.015 * U + off, x + 0.335 * U + off, 1.75, fine), y, {
            near,
            solid: s => (n % 2 ? s < 0.5 : s > 0.72 || s < 0.16),
          });
          ledge(b, bow(x + 0.665 * U - off, x + 0.985 * U - off, 1.75, fine), y, {
            near,
            solid: s => (n % 2 ? s > 0.5 : s < 0.28 || s > 0.84),
          });
          if (n % 2) b.box('pearl', x + 0.37 * U, x + 0.5 * U, y - 0.3, y + 0.95, -0.75, 0, { skip: 'z', under: 0.45 });
          else b.box('pearl', x + 0.5 * U, x + 0.63 * U, y - 0.3, y + 0.95, -0.75, 0, { skip: 'z', under: 0.45 });
          if (rnd() < (near ? 0.4 : 0.13))
            laundry(b, rnd, x + (rnd() < 0.5 ? 0.08 : 0.72) * U, x + (rnd() < 0.5 ? 0.26 : 0.9) * U, y - 0.3, -1.1, 2);
        } else ledge(b, wave(x, x + U, fine * 3, at), y, { near, high: 0.8 });
        if (near && rnd() < 0.5) unit(b, x + 0.3 * U, y + 1.7, -0.2, 2);
      }
      ledge(b, wave(x, x + U, fine * 3, at), top, { near, high: 1.7 });
    }
    b.box('cream', w * 0.36, w * 0.62, top, top + 4.6, 2, 9, { skip: 'b' });
  });
}
function behind(b, rnd, room) {
  curved(b, rnd, room, [-9.5, 20.6], [27.5, 20.6], { near: true, floors: 20, deep: 18 });
}
/* the wall behind the second court: cast in blocks, with tall striped niches, creepers, and open beams on its roof */
const WALL = 29.2;
function wallWest(b, rnd) {
  const z0 = -24,
    z1 = 21,
    top = 6.8;
  b.face('wall', 3, WALL, z0, z1, 0, top, { uv: [0, 0, (z1 - z0) / 4.8, top / 4.8] });
  b.face('wall', 2, z0, -(WALL + 12), -WALL, 0, top, { uv: [0, 0, 2.5, top / 4.8], tint: 0.8 });
  b.box('stone', WALL - 0.03, WALL + 12, top, top + 0.1, z0, z1, { skip: 'b', tint: 1.05 });
  b.quad('stone', [YARD.west + 0.1, 0.05, z1], [WALL, 0.05, z1], [WALL, 0.05, z0], [YARD.west + 0.1, 0.05, z0], {
    n: [0, 1, 0],
    tint: [0.5, 0.42, 0.3],
  });
  for (let z = -16.55; z < 17; z += 3.1) {
    const from = rnd();
    b.face('tiger', 3, WALL - 0.008, z - 0.6, z + 0.6, 0.55, 4.1, { uv: [0, from, 1, from + 1] });
    /* the frame round the niche throws a little shade */
    for (const [a, c, y0, y1] of [
      [z - 0.68, z - 0.58, 0.5, 4.2],
      [z + 0.58, z + 0.68, 0.5, 4.2],
      [z - 0.68, z + 0.68, 4.1, 4.2],
    ])
      b.box('cream', WALL - 0.09, WALL, y0, y1, a, c, { skip: 'xb', tint: [0.95, 0.86, 0.66] });
  }
  /* beams */
  const beam = [1.02, 0.99, 0.9];
  for (const x of [WALL + 0.25, WALL + 3.6, WALL + 7])
    b.box('pearl', x - 0.09, x + 0.09, 8.42, 8.66, z0 + 2.5, z1, { tint: beam, under: 0.55 });
  for (let z = z0 + 2.6; z < z1; z += 5.05)
    for (const x of [WALL + 0.25, WALL + 7]) b.box('pearl', x - 0.1, x + 0.1, top, 8.42, z, z + 0.2, { tint: beam });
  for (let z = z0 + 2.6; z < z1; z += 1.26) b.box('pearl', WALL - 0.5, WALL + 7.6, 8.66, 8.8, z, z + 0.09, { tint: beam, under: 0.5 });
  for (let x = WALL + 0.6; x < WALL + 6.8; x += 0.52)
    if (rnd() < 0.72) b.box('cloth', x, x + 0.3, 8.8, 8.84, z0 + 3 + rnd() * 6, z1 - rnd() * 8, { tint: [0.16, 0.075, 0.045] });
  /* the iron fence and the creepers that have grown over the wire */
  b.face('lattice', 3, YARD.west + 0.42, z0 + 6, z1 - 3, 0.03, 0.95, { uv: [0, 0, 37, 1] });
  b.face('vine', 3, YARD.west + 0.5, -17, 17.5, 0.05, 3.15, { uv: [0, 0, 5, 1], tint: [1.15, 1, 0.8] });
  for (let z = -17.2; z < 17.4; z += 0.42)
    bush(b, rnd, YARD.west + 0.45 + rnd() * 0.25, 2.82 + rnd() * 0.36 + 0.12 * Math.sin(z), z, 0.36, 0.26 + rnd() * 0.18, 0.42, 9, 0.2, {
      shade: 0.86,
      warm: 0.42,
    });
  for (const [z, h] of [
    [-13.6, 2.9],
    [-1.4, 2.4],
    [6.2, 2.9],
    [12.8, 2.2],
  ])
    for (let y = 0.4; y < h; y += 0.36)
      bush(b, rnd, YARD.west + 0.6, y, z + (rnd() - 0.5) * 0.5, 0.3, 0.26, 0.55, 12, 0.19, { shade: 0.85 });
  for (let i = 0; i < 46; i++) bush(b, rnd, YARD.west + 0.7 + rnd() * 1.4, 0.2, -17 + rnd() * 34, 0.34, 0.2, 0.4, 7, 0.17, { shade: 0.8 });
  /* a planted corner on the roof */
  for (let i = 0; i < 9; i++)
    bush(b, rnd, WALL + 1 + rnd() * 2.4, top + 0.7 + rnd() * 0.6, -20.6 + rnd() * 5.4, 0.9, 0.75, 0.9, 24, 0.3, {
      shade: 1.05,
      warm: 0.12,
    });
  for (let i = 0; i < 8; i++) bush(b, rnd, WALL + 0.2, top + 0.05, -8 + rnd() * 28, 0.35, 0.3, 0.9, 12, 0.2, { shade: 0.95 });
}

/* ---- plants ---- */
/* a cloud of leaf sprays: every card is lit as if it sat on the outside of the crown, so the whole looks round and soft */
function bush(b, rnd, x, y, z, rx, ry, rz, n, size, { key = 'leaf', hollow = 0.55, shade = 1, warm = 0 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.283,
      h = rnd() * 2 - 1,
      r = Math.sqrt(1 - h * h),
      k = hollow + (1 - hollow) * Math.sqrt(rnd()),
      d = [Math.cos(a) * r, h, Math.sin(a) * r],
      c = [x + d[0] * rx * k, y + d[1] * ry * k, z + d[2] * rz * k],
      t = rnd() * 6.283,
      tilt = (rnd() - 0.5) * 1.5,
      s = size * (0.7 + rnd() * 0.6),
      u = [Math.cos(t) * s, tilt * 0.3 * s, Math.sin(t) * s],
      v = [-Math.sin(t) * tilt * s * 0.6, s * 0.95, Math.cos(t) * tilt * s * 0.6],
      nor = [d[0], d[1] * 0.75 + 0.42, d[2]],
      l = Math.hypot(...nor),
      q = Math.floor(rnd() * 4),
      uv = [(q % 2) * 0.5, q > 1 ? 0.5 : 0, (q % 2) * 0.5 + 0.5, q > 1 ? 1 : 0.5],
      light = shade * (0.5 + 0.34 * (d[1] * k + 1) * 0.5 + 0.34 * k * rnd()),
      hue = (rnd() - 0.5) * 0.12 + warm * (0.4 + rnd()),
      tint = [light * (1 + hue), light, light * (1 - hue)];
    b.quad(
      key,
      c.map((p, j) => p - u[j] - v[j]),
      c.map((p, j) => p + u[j] - v[j]),
      c.map((p, j) => p + u[j] + v[j]),
      c.map((p, j) => p - u[j] + v[j]),
      { n: nor.map(p => p / l), uv, tint },
    );
  }
}
function tree(b, rnd, x, z, h, wide, { cards = 60, shade = 1, bare = 0.3 } = {}) {
  const lean = [(rnd() - 0.5) * h * 0.08, (rnd() - 0.5) * h * 0.08],
    fork = [x + lean[0], h * (bare + 0.1), z + lean[1]],
    r = 0.045 * h ** 0.75;
  b.rod('bark', [x, -0.1, z], fork, r, r * 0.72, { sides: 7, tint: 0.9 });
  const n = 3 + Math.floor(rnd() * 2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + rnd(),
      d = wide * (0.3 + rnd() * 0.25),
      tip = [fork[0] + Math.cos(a) * d, h * (0.58 + rnd() * 0.2), fork[2] + Math.sin(a) * d];
    b.rod('bark', fork, tip, r * 0.55, r * 0.16, { sides: 5, tint: 0.8 });
    bush(b, rnd, tip[0], tip[1], tip[2], wide * 0.42, h * 0.19, wide * 0.42, Math.round(cards / (n + 1)), 0.09 * h + 0.18, {
      shade: shade * (0.86 + rnd() * 0.2),
    });
  }
  bush(b, rnd, fork[0], h * 0.78, fork[2], wide * 0.45, h * 0.2, wide * 0.45, Math.round(cards / (n + 1)), 0.09 * h + 0.18, {
    shade: shade * 1.05,
  });
}
/* clipped: a dark core with leaves on its skin */
function hedge(b, rnd, x0, x1, y1, z0, z1, thick = 26) {
  b.box('core', x0 + 0.08, x1 - 0.08, 0, y1 - 0.08, z0 + 0.08, z1 - 0.08);
  const put = (c, n) => {
    const t = rnd() * 6.283,
      s = 0.17 + rnd() * 0.1,
      side = Math.abs(n[1]) > 0.5 ? [1, 0, 0] : [0, 1, 0],
      u0 = [n[1] * side[2] - n[2] * side[1], n[2] * side[0] - n[0] * side[2], n[0] * side[1] - n[1] * side[0]],
      v0 = [n[1] * u0[2] - n[2] * u0[1], n[2] * u0[0] - n[0] * u0[2], n[0] * u0[1] - n[1] * u0[0]],
      u = u0.map((p, i) => (p * Math.cos(t) + v0[i] * Math.sin(t) + n[i] * (rnd() - 0.5) * 0.7) * s),
      v = v0.map((p, i) => (p * Math.cos(t) - u0[i] * Math.sin(t) + n[i] * (rnd() - 0.5) * 0.7) * s),
      q = Math.floor(rnd() * 4),
      l = (n[1] > 0.5 ? 1 : 0.62 + 0.35 * (c[1] / y1)) * (0.75 + rnd() * 0.4);
    b.quad(
      'leaf',
      c.map((p, j) => p - u[j] - v[j]),
      c.map((p, j) => p + u[j] - v[j]),
      c.map((p, j) => p + u[j] + v[j]),
      c.map((p, j) => p - u[j] + v[j]),
      {
        n: [n[0] * 0.8, 0.45 + n[1] * 0.6, n[2] * 0.8],
        uv: [(q % 2) * 0.5, q > 1 ? 0.5 : 0, (q % 2) * 0.5 + 0.5, q > 1 ? 1 : 0.5],
        tint: [l * 0.92, l, l * 0.85],
      },
    );
  };
  const w = x1 - x0,
    d = z1 - z0,
    many = a => Math.round(a * thick);
  for (let i = many(w * d); i-- > 0;) put([x0 + rnd() * w, y1 - 0.05, z0 + rnd() * d], [0, 1, 0]);
  for (const [z, n] of [
    [z0, -1],
    [z1, 1],
  ])
    for (let i = many(w * y1); i-- > 0;) put([x0 + rnd() * w, rnd() * y1, z], [0, 0, n]);
  for (const [x, n] of [
    [x0, -1],
    [x1, 1],
  ])
    for (let i = many(d * y1); i-- > 0;) put([x, rnd() * y1, z0 + rnd() * d], [n, 0, 0]);
}
function palm(b, rnd, x, z, h, size) {
  const top = [x + (rnd() - 0.5) * 0.3, h, z + (rnd() - 0.5) * 0.3];
  b.rod('bark', [x, -0.1, z], top, 0.1, 0.07, { sides: 7, tint: [0.85, 0.85, 0.8] });
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * 6.283 + rnd() * 0.3,
      up = 0.35 + rnd() * 0.75;
    let p = top.slice(),
      was = null;
    const steps = 6;
    for (let k = 0; k <= steps; k++) {
      const s = k / steps,
        rise = up - s * 1.9,
        w = 0.21 * size * (1 - 0.25 * s),
        at = [-Math.sin(a) * w, 0, Math.cos(a) * w],
        row = [p.map((v, j) => v - at[j]), p.map((v, j) => v + at[j])];
      if (was)
        b.quad('frond', was[0], was[1], row[1], row[0], {
          uv: [0, 1 - (k - 1) / steps, 1, 1 - s],
          n: [Math.cos(a) * 0.3, 0.95, Math.sin(a) * 0.3],
          tint: 0.75 + 0.35 * rnd(),
        });
      was = row;
      const l = (size / steps) * 1.15;
      p = [p[0] + Math.cos(a) * Math.cos(rise) * l, p[1] + Math.sin(rise) * l * 0.8, p[2] + Math.sin(a) * Math.cos(rise) * l];
    }
  }
}

/* ---- all of it ---- */
/* o: {small, hour, sky}: sky comes from light.js. Returns the parts that must step aside when the camera stands behind them */
export function buildPlace(group, { small, hour, sky }) {
  const rnd = seeded('place'),
    { night, lamps, power } = sky,
    dusk = lamps ? 1 : 0,
    /* how many rooms have their light on */
    busy = dusk * roomsLit(hour),
    shine = 0.62 + 0.38 * night,
    glass = new MeshStandardMaterial({ map: panes(false), roughness: 0.16, metalness: 0, vertexColors: true, envMapIntensity: 1.5 }),
    glow = new MeshBasicMaterial({ map: panes(true), vertexColors: true }),
    plain = o => new MeshStandardMaterial({ roughness: 0.94, metalness: 0, vertexColors: true, ...o }),
    CELL = { door: 0, wide: 1, small: 2, long: 3 },
    /* a window or a balcony door; some have the light on */
    room = (b, turn, at, u0, u1, y0, y1, kind) => {
      const c = CELL[kind],
        uv = [c * 0.25 + 0.002, 0.004, c * 0.25 + 0.248, 0.996];
      if (rnd() < busy * (kind === 'small' ? 0.4 : 1)) {
        const k = rnd(),
          v = (0.5 + 0.75 * rnd()) * shine,
          t = k < 0.62 ? [1, 0.74, 0.42] : k < 0.86 ? [1, 0.93, 0.8] : k < 0.95 ? [0.72, 0.86, 1] : [1, 0.55, 0.38];
        b.face('glow', turn, at, u0, u1, y0, y1, { uv, tint: t.map(x => x * v) });
      } else b.face('glass', turn, at, u0, u1, y0, y1, { uv, tint: 0.8 + rnd() * 0.4 });
    },
    sway = { value: 0 },
    foliage = map => {
      const m = plain({ map, alphaTest: 0.42, side: DoubleSide, roughness: 0.82 });
      m.alphaToCoverage = true;
      m.onBeforeCompile = s => {
        s.uniforms.sway = sway;
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float sway;')
          .replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n{ float a = position.x * 0.7 + position.z * 0.9; transformed.x += sin(sway * 1.3 + a) * 0.018 * uv.y * min(position.y, 4.0); transformed.z += cos(sway * 1.1 + a * 1.3) * 0.014 * uv.y * min(position.y, 4.0); }',
          );
        /* a card is lit by the way the crown faces there, whichever side of it is seen */
        s.fragmentShader = s.fragmentShader.replace(
          '#include <normal_fragment_begin>',
          'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
        );
      };
      return m;
    },
    mats = {
      plaster: weather(plain({ color: '#cbbca8' }), {
        blot: 0.17,
        streak: 0.16,
        scale: 0.55,
        /* damp has been painted over at the foot of the wall */
        dirt: 'float e = 0.62 + 0.62 * noise3(vec3(vPlace.x * 0.8, 1.0, 3.0)) + 0.12 * noise3(vPlace * 5.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.072, 0.07), 1.0 - smoothstep(e - 0.03, e + 0.03, vPlace.y));',
      }),
      white: weather(plain({ color: '#e2dad0' }), { blot: 0.05, streak: 0.05, scale: 0.25 }),
      cream: weather(plain({ color: '#d9ccb8' }), { blot: 0.08, streak: 0.08, scale: 0.4 }),
      pearl: weather(plain({ color: '#e9e2d3', side: DoubleSide }), { blot: 0.07, streak: 0.1, scale: 0.5 }),
      wall: weather(plain({ color: '#ffffff', map: wall(), normalMap: wallBumps() }), {
        blot: 0.16,
        streak: 0.1,
        scale: 0.7,
        /* where the paint has come off */
        dirt: 'float e = smoothstep(0.66, 0.7, noise3(vPlace * vec3(1.0, 2.6, 1.5)) * 0.62 + noise3(vPlace * vec3(1.0, 7.0, 5.0)) * 0.38); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.76, 0.67), e * 0.32);',
      }),
      tiger: plain({ map: tiger() }),
      lattice: plain({ map: lattice(), alphaTest: 0.4, side: DoubleSide, roughness: 0.6 }),
      stone: weather(plain({ color: '#a49c90' }), { blot: 0.2, streak: 0.3, scale: 0.6 }),
      rail: plain({ map: railing('#8f8478'), alphaTest: 0.35, side: DoubleSide, roughness: 0.6 }),
      stripes: plain({ map: stripes() }),
      metal: plain({ roughness: 0.55 }),
      cloth: plain({ side: DoubleSide }),
      glass,
      glow,
      bark: plain({ color: '#6b5a49', roughness: 1 }),
      leaf: foliage(leaves(96)),
      frond: foliage(frond()),
      core: plain({ color: '#1c2715', roughness: 1 }),
      vine: foliage(vines()),
      walk: plain({ map: paving(), roughness: 0.9 }),
    };
  mats.pale = plain({ map: mats.stripes.map, color: '#8d8a86' });

  const sides = {},
    part = (name, make, hide) => {
      const b = new Bricks(),
        g = group.clone(false);
      g.clear();
      make(b);
      for (const key of Object.keys(b.sets)) {
        const thin = /rail|leaf|frond|vine|glass|glow|cloth|lattice/.test(key),
          m = b.mesh(key, mats[key], {
            cast: power > 0.02 && !small && /plaster|leaf|bark|frond/.test(key) && name !== 'far',
            take: !thin,
          });
        g.add(m);
      }
      group.add(g);
      sides[name] = { group: g, hide };
      return g;
    };

  /* ---- south: the far end ---- */
  part(
    'south',
    b => {
      farEnd(b, rnd, room);
      const z = YARD.south;
      b.face('stone', 0, FACE + 0.35, X - 8.2, X + 8.2, -0.05, 0.16, { tint: 0.9 });
      b.quad('stone', [-24, 0.012, z - 0.12], [34, 0.012, z - 0.12], [34, 0.012, -40], [-24, 0.012, -40], { n: [0, 1, 0], tint: 0.62 });
      /* railings of the small gardens on either side of the block */
      for (const [x0, x1] of [
        [X - 12.4, X - 8.6],
        [X + 8.6, X + 11.4],
      ])
        b.face('rail', 0, FACE + 0.2, x0, x1, 0.1, 1.15, { uv: [0, 0, (x1 - x0) / 1.35, 1], tint: 0.62 });
      /* clipped hedges in front of the west wing, wild ones by the other */
      hedge(b, rnd, 13.6, 17.4, 0.95, -19.6, -18.2);
      hedge(b, rnd, 17.6, 21.6, 1.1, -19.9, -18.4);
      hedge(b, rnd, 14.4, 20.6, 1.35, -21.6, -20.3, 20);
      for (let i = 0; i < 9; i++) bush(b, rnd, 12.8 + rnd() * 10.5, 0.9 + rnd() * 0.7, -22.5 - rnd() * 6, 1.1, 1, 1, 26, 0.42);
      for (let i = 0; i < 11; i++) bush(b, rnd, -17.5 + rnd() * 10.6, 0.7 + rnd() * 0.6, -20.4 - rnd() * 8, 1, 0.9, 0.9, 24, 0.4);
      palm(b, rnd, -7.4, -21.4, 2.3, 1.7);
      palm(b, rnd, -8.6, -23.2, 2.9, 1.8);
      tree(b, rnd, 13.4, -20.4, 3.1, 1.6, { cards: 40, bare: 0.2 });
      tree(b, rnd, 27, -31, 8.4, 6.4, { cards: 150, shade: 1.12 });
      tree(b, rnd, 22.6, -27.5, 6, 5, { cards: 120, shade: 0.78 });
      tree(b, rnd, 33, -34, 7.4, 6, { cards: 110, shade: 0.95 });
    },
    e => e.z < YARD.south - 0.3,
  );
  /* ---- north: behind him ---- */
  part(
    'north',
    b => {
      behind(b, rnd, room);
      b.quad('stone', [40, 0.012, YARD.north + 0.12], [-24, 0.012, YARD.north + 0.12], [-24, 0.012, 42], [40, 0.012, 42], {
        n: [0, 1, 0],
        tint: 0.62,
      });
      hedge(b, rnd, -7.6, 5.4, 0.85, YARD.north + 0.75, YARD.north + 1.5);
      hedge(b, rnd, 11.6, 24.6, 0.85, YARD.north + 0.75, YARD.north + 1.5);
      for (const x of [-6.2, -1.6, 3.4, 13.8, 18.7, 23.4])
        tree(b, rnd, x + rnd(), YARD.north + 1.9, 2.8 + rnd() * 1.1, 1.7, { cards: 46, bare: 0.28 });
      palm(b, rnd, 6.1, YARD.north + 1.7, 2.6, 1.7);
      palm(b, rnd, 10.9, YARD.north + 1.8, 2.3, 1.6);
    },
    e => e.z > YARD.north - 0.05,
  );
  /* ---- east: the walk, its lamps, trees and low houses ---- */
  part(
    'east',
    b => {
      const x = YARD.east;
      b.quad('walk', [x - 7.2, 0.014, 46], [x - 0.35, 0.014, 46], [x - 0.35, 0.014, -40], [x - 7.2, 0.014, -40], {
        n: [0, 1, 0],
        uv: [0, 0, 3.4, 43],
      });
      b.box('stone', x - 7.4, x - 7.2, 0, 0.14, -40, 46, { skip: 'Zzb', tint: 1.2 });
      for (let z = -34; z < 44; z += 4.6)
        for (const at of [x - 0.75, x - 6.8]) {
          b.rod('metal', [at, 0, z], [at, 0.52, z], 0.055, 0.055, { sides: 9, tint: [0.86, 0.86, 0.84] });
          b.rod(lamps ? 'glow' : 'metal', [at, 0.52, z], [at, 0.64, z], 0.06, 0.05, { sides: 9, tint: lamps ? [2.4, 2.2, 1.8] : 0.95 });
        }
      /* the low wall by the way in, with its striped cube */
      b.box('cream', -15.9, -12.9, 0, 1.2, -21.1, -20.7, { skip: 'b' });
      b.face('stripes', 0, -20.69, -15.6, -13.2, 0.2, 0.95, { uv: [0, 0, 1, 0.24], tint: 1.5 });
      b.box('core', -12.9, -12.2, 0, 1.3, -21.2, -20.6);
      b.box('cream', -13.15, -11.95, 1.3, 2.15, -21.4, -20.4, { tint: 1.05 });
      for (const u of [-13.08, -12.52]) b.face('stripes', 0, -20.385, u, u + 0.5, 1.38, 2.07, { uv: [0, 0, 1, 0.4], tint: 1.1 });
      for (let i = 0; i < (small ? 24 : 38); i++) {
        const h = 5 + rnd() * 4.4;
        tree(b, rnd, x - 9.4 - rnd() ** 1.4 * 16, -44 + (i / (small ? 24 : 38)) * 92 + rnd() * 2, h, h * (0.66 + rnd() * 0.2), {
          cards: small ? 54 : 84,
          shade: 0.72 + rnd() * 0.24,
          bare: 0.24,
        });
      }
      for (let i = 0; i < 26; i++)
        bush(b, rnd, x - 8.2 - rnd() * 1.6, 0.6, -38 + i * 3.1 + rnd(), 0.9, 0.62, 1.2, 20, 0.36, { shade: 0.8 });
      /* the green canopy at the corner */
      for (const px of [-15.6, -11.2]) for (const z of [19.5, 23.5]) b.rod('metal', [px, 0, z], [px, 2.7, z], 0.05, 0.05, { tint: 0.3 });
      b.box('cloth', -16, -10.8, 2.7, 2.86, 19.1, 23.9, { tint: [0.1, 0.3, 0.18] });
    },
    e => e.x < YARD.east - 0.05,
  );
  /* ---- west: behind the second court ---- */
  part(
    'west',
    b => wallWest(b, rnd),
    e => e.x > YARD.west + 0.05,
  );

  /* ---- the city in the haze ---- */
  const flat = (geo, material, x, y, z) => {
      const m = new Mesh(geo, material);
      m.position.set(x, y, z);
      group.add(m);
      return m;
    },
    level = lamps ? 0.34 + 0.4 * (1 - night) : 0.62 + 0.12 * Math.min(3, power),
    air = new Color(1, 1, 1).lerp(sky.haze, 0.25).multiplyScalar(level),
    far = [0, 1, 2, 3].map(
      k =>
        new MeshBasicMaterial({
          map: farTower(k % 2, lamps, k),
          vertexColors: true,
          color: lamps ? new Color(1, 1, 1).multiplyScalar(0.85) : air,
        }),
    ),
    city = new Bricks(),
    near = new Bricks(),
    /* x, z, width, depth, height, which picture */
    TOWERS = [
      [246, -2, 46, 26, 92, 1],
      [232, -66, 40, 26, 78, 3],
      [172, 74, 34, 34, 80, 1],
      [96, 122, 36, 26, 76, 2],
      [28, 148, 34, 24, 82, 3],
      [-38, 132, 36, 24, 78, 0],
      [-170, 60, 30, 30, 70, 1],
      [-198, -8, 34, 28, 84, 2],
      [-52, -178, 34, 24, 86, 3],
      [4, -196, 40, 26, 90, 1],
      [118, -176, 34, 24, 88, 3],
      [-138, -130, 32, 28, 74, 1],
    ];
  /* the ring of curved towers in the west and south-west */
  for (const [from, to, floors] of [
    [[130, -28.5], [124, -51], 22],
    [[138, -52.5], [141, -74.5], 20],
    [[137, -72], [126, -94], 21],
    [[146, -11], [139, -31], 20],
    [[80, -136], [48, -126.5], 25],
  ])
    curved(near, rnd, room, from, to, { floors });
  near.along([143, -14], [140, -27], w => {
    /* a round glass drum on the roof */
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283,
        c = ((i + 1) / 14) * 6.283,
        p = (t, y) => [w / 2 + Math.cos(t) * 5, y, 7 + Math.sin(t) * 5];
      near.quad('cloth', p(c, 60), p(a, 60), p(a, 69), p(c, 69), { n: [Math.cos(a), 0, Math.sin(a)], tint: [0.08, 0.24, 0.19] });
    }
  });
  for (const key of Object.keys(near.sets)) group.add(near.mesh(key, mats[key], { take: false }));
  for (const [x, z, w, d, h, k] of TOWERS) {
    const key = 'far' + k;
    for (const [turn, at, u0, u1, t] of [
      [0, z + d / 2, x - w / 2, x + w / 2, 0.93],
      [2, z - d / 2, -x - w / 2, -x + w / 2, 0.86],
      [1, x + w / 2, -z - d / 2, -z + d / 2, 0.8],
      [3, x - w / 2, z - d / 2, z + d / 2, 1],
    ])
      city.face(key, turn, at, u0, u1, 0, h, { uv: [0, 0, (u1 - u0) / 34, h / 48], tint: t });
  }
  /* the low houses beyond the trees */
  const house = new MeshBasicMaterial({
    map: villa(lamps),
    vertexColors: true,
    color: lamps ? new Color(1, 1, 1).multiplyScalar(0.8) : air,
  });
  for (const [x, z, w, d] of [
    [-56, -46, 16, 22],
    [-60, -76, 18, 24],
    [-66, -12, 16, 26],
    [-66, 22, 16, 26],
    [-64, 56, 16, 26],
    [-36, -92, 26, 14],
  ])
    for (const [turn, at, u0, u1, t] of [
      [0, z + d / 2, x - w / 2, x + w / 2, 0.94],
      [1, x + w / 2, -z - d / 2, -z + d / 2, 0.86],
      [2, z - d / 2, -x - w / 2, -x + w / 2, 0.84],
    ])
      city.face('villa', turn, at, u0, u1, 0, 15.5, { uv: [0, 0, (u1 - u0) / 15, 1], tint: t });
  far.forEach((m, k) => {
    const x = city.mesh('far' + k, m, { take: false });
    if (x) group.add(x);
  });
  group.add(city.mesh('villa', house, { take: false }));

  /* ---- lamps along the ways, and the light they leave on the ground ---- */
  const extra = [];
  if (lamps) {
    const spot = halo(),
      pool = new MeshBasicMaterial({
        map: spot,
        color: new Color('#ffd9a0').multiplyScalar(0.2 * shine),
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
      small_ = new Bricks();
    for (let z = -34; z < 44; z += 4.6)
      for (const at of [YARD.east - 0.75, YARD.east - 6.8])
        small_.quad('pool', [at - 1.6, 0.03, z + 1.6], [at + 1.6, 0.03, z + 1.6], [at + 1.6, 0.03, z - 1.6], [at - 1.6, 0.03, z - 1.6], {
          n: [0, 1, 0],
        });
    const m = small_.mesh('pool', pool, { take: false, order: 1 });
    sides.east.group.add(m);
    extra.push(spot);
  }
  const mast = new Bricks(),
    lampAt = [];
  for (const [x, z, h, way] of [
    [-10.4, -23.6, 6, -1],
    [-28, -40, 7, 1],
    [-17.6, 6, 6, 1],
    [-17.6, 32, 6, 1],
    [30.4, -19.5, 6, 1],
  ]) {
    mast.rod('metal', [x, 0, z], [x, h, z], 0.06, 0.045, { sides: 8, tint: [0.42, 0.42, 0.43] });
    mast.rod('metal', [x, h, z], [x + way * 1.5, h + 0.24, z], 0.035, 0.03, { sides: 6, tint: [0.42, 0.42, 0.43] });
    mast.box(lamps ? 'glow' : 'metal', x + way * 0.95 - 0.28, x + way * 0.95 + 0.42, h + 0.1, h + 0.17, z - 0.1, z + 0.1, {
      tint: lamps ? [3, 2.7, 2.1] : 0.7,
    });
    lampAt.push([x + way * 1.1, h, z]);
  }
  for (const key of ['metal', 'glow']) {
    const m = mast.mesh(key, key === 'glow' ? new MeshBasicMaterial({ vertexColors: true }) : mats[key]);
    if (m) group.add(m);
  }
  if (lamps)
    for (const p of lampAt) {
      const s = new Sprite(
        new SpriteMaterial({
          map: extra[0],
          color: new Color('#ffdca8').multiplyScalar(0.55),
          blending: AdditiveBlending,
          transparent: true,
          depthWrite: false,
        }),
      );
      s.position.set(...p);
      s.scale.setScalar(4.2);
      group.add(s);
    }
  /* the ground everything stands on */
  const land = flat(new PlaneGeometry(900, 900), plain({ color: lamps ? '#4a4d3c' : '#6d7158', vertexColors: false }), 0, -0.03, 0);
  land.rotation.x = -Math.PI / 2;
  land.receiveShadow = true;
  return { sides, sway };
}
