// Two courts side by side inside one fence, true to size: 23.77 by 10.97 m each, the net 0.914 m high in the middle and 1.07 m at the posts.
// He plays on the western one. South is at the far end (−z), west to his right (+x).
import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { Bricks } from './bricks.js';
import { COURT, netAt, YARD } from './flight.js';
import { light, MAST, MASTS } from './light.js';
import { grit, painted, scuffs, shade, weather } from './paint.js';
import { buildPlace } from './place.js';
import { seeded } from './rally.js';

export const GROUND = {
  home: { name: 'Home court', court: '#6b7877', round: '#677f69' },
  blue: { name: 'Hard court, blue', court: '#3a6794', round: '#4f7d66' },
  green: { name: 'Hard court, green', court: '#47795a', round: '#8a5244' },
  clay: { name: 'Clay', court: '#a9603f', round: '#9d5a3a' },
};
const mat = o => new MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });

/* `gl` is needed to work out the light that comes from all sides */
export function buildCourt(scene, gl, { hour = 19, month = 11, ground = 'home', small = false } = {}) {
  const turning = new Group(), // turns half round when the players change ends
    g = new Group(), // everything with a place in the yard
    rnd = seeded('court'),
    look = GROUND[ground] || GROUND.home,
    sky = light(scene, turning, g, { hour, month, small, gl }),
    { east, west, south, north, gap, home, high } = YARD,
    midX = (east + west) / 2,
    midZ = (south + north) / 2,
    wide = west - east,
    deep = north - south,
    centres = [0, gap];
  g.position.x = -home;
  turning.add(g);
  scene.add(turning);
  const place = buildPlace(g, { small, hour, month, sky }),
    { sides, white, flat } = place,
    plain = o => mat({ map: white, vertexColors: true, ...o }),
    aged = (o, wear) => weather(plain({ normalMap: flat, ...o }), wear);

  /* ---- the ground ---- */
  const over = n => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n }), // which of two surfaces at the same height is on top
    sand = grit(small),
    paint = (color, o) =>
      aged(
        { color, normalMap: sand, roughness: ground === 'clay' ? 0.97 : 0.78, ...o },
        { blot: 0.1, scale: 0.42, worn: ground === 'clay' ? '' : 'smeared' },
      ),
    floor = new Bricks(),
    lay = (key, x, z, w, d, y) =>
      floor.quad(key, [x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], {
        n: [0, 1, 0],
        uv: [0, 0, w / 0.55, d / 0.55],
      }),
    H = COURT.half;
  lay('round', midX, midZ, wide + 0.5, deep + 0.5, 0);
  for (const c of centres) {
    lay('court', c, 0, COURT.double * 2, H * 2, 0.001);
    const line = (w, d, x, z) => lay('chalk', c + x, z, w, d, 0.003);
    for (const s of [-1, 1]) {
      line(COURT.double * 2, 0.1, 0, s * (H - 0.05));
      line(0.05, H * 2, s * (COURT.double - 0.025), 0);
      line(0.05, H * 2, s * (COURT.single - 0.025), 0);
      line(COURT.single * 2, 0.05, 0, s * (COURT.service - 0.025));
      line(0.05, 0.1, 0, s * (H - 0.15));
    }
    line(0.05, COURT.service * 2, 0, 0);
  }
  g.add(
    floor.mesh('round', paint(look.round)),
    floor.mesh('court', paint(look.court, over(1))),
    floor.mesh('chalk', aged({ color: '#eeece4', roughness: 0.75, ...over(2) }, { blot: 0.13, scale: 2.4 })),
  );
  /* what shoes and balls leave behind */
  if (ground !== 'clay') {
    const worn = new Bricks();
    for (const c of centres)
      for (let i = 0; i < (small ? 120 : 240); i++) {
        const back = rnd() < 0.62,
          x = c + (rnd() + rnd() - 1) * 6.4,
          z = back ? (rnd() < 0.5 ? -1 : 1) * (H + (rnd() + rnd() - 1.1) * 2.4) : (rnd() * 2 - 1) * H,
          kind = rnd() < 0.5 ? 0 : rnd() < 0.7 ? 1 : rnd() < 0.7 ? 2 : 3,
          l = [0.14 + rnd() * 0.2, 0.05, 0.12 + rnd() * 0.14, 0.4 + rnd() * 0.5][kind],
          a = rnd() * 6.283,
          u = [Math.cos(a) * l, Math.sin(a) * l],
          v = kind ? [-u[1], u[0]] : [-u[1] * 0.3, u[0] * 0.3],
          t = 0.62 + rnd() * 0.3,
          uv = [(kind % 2) * 0.5, kind > 1 ? 0 : 0.5, (kind % 2) * 0.5 + 0.5, kind > 1 ? 0.5 : 1]; // the picture's first row is its top one
        worn.quad(
          'scuff',
          [x - u[0] - v[0], 0.005, z - u[1] - v[1]],
          [x - u[0] + v[0], 0.005, z - u[1] + v[1]],
          [x + u[0] + v[0], 0.005, z + u[1] + v[1]],
          [x + u[0] - v[0], 0.005, z + u[1] - v[1]],
          {
            n: [0, 1, 0],
            uv,
            tint: t,
          },
        );
      }
    g.add(
      worn.mesh(
        'scuff',
        mat({
          map: scuffs(),
          vertexColors: true,
          transparent: true,
          opacity: 0.6,
          depthWrite: false,
          side: DoubleSide,
          ...over(3),
        }),
        { order: 1 },
      ),
    );
  }

  /* ---- nets ---- */
  const post = 6.4,
    dark = plain({ color: '#1b211f', roughness: 0.55, metalness: 0.2 }),
    sheet = (lowY, highY, n) => {
      const pos = [],
        uv = [],
        idx = [];
      for (let i = 0; i <= n; i++) {
        const x = -post + (2 * post * i) / n,
          h = netAt(x);
        pos.push(x, lowY(h), 0, x, highY(h), 0);
        uv.push(((x + post) / (2 * post)) * 284, 0, ((x + post) / (2 * post)) * 284, 22);
        if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
      }
      const b = new BufferGeometry();
      b.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
      b.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
      b.setIndex(idx);
      b.computeVertexNormals();
      return b;
    },
    cord = painted(
      64,
      64,
      (c, w, h) => {
        c.clearRect(0, 0, w, h);
        c.strokeStyle = '#101312';
        c.lineWidth = 9;
        c.strokeRect(0, 0, w, h);
      },
      { repeat: [1, 1] },
    ),
    mesh = new MeshBasicMaterial({ map: cord, transparent: true, side: DoubleSide, depthWrite: false, opacity: 0.94 }),
    cords = sheet(
      () => 0.04,
      h => h - 0.02,
      40,
    ),
    net = new Bricks();
  for (const c of centres) {
    const m = new Mesh(cords, mesh);
    m.position.x = c;
    m.renderOrder = 2;
    g.add(m);
    /* the white band, both sides of it */
    for (let i = 0; i < 40; i++) {
      const [a, b] = [i, i + 1].map(k => -post + (2 * post * k) / 40),
        [ha, hb] = [netAt(a), netAt(b)];
      net.quad('band', [c + a, ha - 0.062, 0.012], [c + b, hb - 0.062, 0.012], [c + b, hb, 0.012], [c + a, ha, 0.012], { n: [0, 0, 1] });
      net.quad('band', [c + b, hb - 0.062, -0.012], [c + a, ha - 0.062, -0.012], [c + a, ha, -0.012], [c + b, hb, -0.012], {
        n: [0, 0, -1],
      });
      net.quad('band', [c + a, ha, 0.012], [c + b, hb, 0.012], [c + b, hb, -0.012], [c + a, ha, -0.012], { n: [0, 1, 0] });
    }
    net.box('dark', c - post, c + post, 0.025, 0.05, -0.004, 0.004);
    for (const s of [-1, 1]) {
      net.box('dark', c + s * post - 0.045, c + s * post + 0.045, 0, COURT.post + 0.02, -0.045, 0.045);
      net.box('dark', c + s * post - 0.12, c + s * post + 0.12, 0, 0.02, -0.12, 0.12);
      net.rod('dark', [c + s * (post + 0.06), 0.72, -0.05], [c + s * (post + 0.06), 0.72, 0.07], 0.05, 0.05, { sides: 10 });
    }
    net.box('dark', c - 0.025, c + 0.025, 0, COURT.net - 0.02, -0.016, 0.016);
  }
  g.add(net.mesh('dark', dark, { cast: true }), net.mesh('band', plain({ color: '#e9e6dc', roughness: 0.85 }), { cast: true }));

  /* ---- the fence, with its low yellow kerb ---- */
  const green = plain({ color: '#688676', roughness: 0.55, metalness: 0.15 }),
    curb = aged({ color: '#b98f4a', roughness: 0.88 }, { blot: 0.24, scale: 1.6, worn: 'rubbed' }),
    fresh = aged({ color: '#d9a23a', roughness: 0.85 }, { blot: 0.16, scale: 1.6 }), // the one at his end was painted again
    link = painted(
      64,
      64,
      (c, a, b) => {
        c.clearRect(0, 0, a, b);
        c.strokeStyle = '#7b9588';
        c.lineWidth = 4;
        c.beginPath();
        (c.moveTo(0, b / 2), c.lineTo(a / 2, 0), c.lineTo(a, b / 2), c.lineTo(a / 2, b), c.closePath());
        c.stroke();
      },
      { repeat: [1, 1] },
    ),
    wire = new MeshStandardMaterial({
      map: link,
      transparent: true,
      side: DoubleSide,
      depthWrite: false,
      alphaTest: 0.02,
      roughness: 0.6,
      metalness: 0.3,
      opacity: 0.8,
    }),
    /* one side of the fence: where its posts stand, how high the wire is (it may step down on the way), and the kerb at its foot */
    run = (name, { along, at, posts, high: tall = high, step, kerb = [0, 0.14], foot = 0.12, inward }) => {
      const b = new Bricks(),
        p = (u, y) => (along ? [at, y, u] : [u, y, at]),
        from = posts[0],
        to = posts.at(-1),
        up = u => (step && u < step[0] ? step[1] : tall);
      posts.forEach((u, i) => {
        const end = i === 0 || i === posts.length - 1;
        b.rod('green', p(u, 0), p(u, Math.max(up(u), up(u + 0.01)) + 0.04), end ? 0.045 : 0.03, end ? 0.045 : 0.03, { sides: 7 });
      });
      for (const [a, c] of step
        ? [
            [from, step[0]],
            [step[0], to],
          ]
        : [[from, to]]) {
        const h = up((a + c) / 2),
          w = c - a;
        b.rod('green', p(a, h), p(c, h), 0.022, 0.022, { sides: 6 });
        b.rod('green', p(a, foot), p(c, foot), 0.012, 0.012, { sides: 5 });
        const uv = [0, 0, w / 0.075, (h - foot) / 0.075];
        if (along) b.face('wire', inward > 0 ? 1 : 3, at, inward > 0 ? -c : a, inward > 0 ? -a : c, foot, h, { uv });
        else b.face('wire', inward > 0 ? 0 : 2, at, inward > 0 ? a : -c, inward > 0 ? c : -a, foot, h, { uv });
      }
      /* the kerb: a low yellow step on the court's side of the wire */
      const [k0, k1] = kerb.map(k => at + inward * k),
        [lo, hi] = [Math.min(k0, k1), Math.max(k0, k1)];
      if (along) b.box('curb', lo, hi, 0, 0.16, from, to, { skip: 'b' });
      else b.box('curb', from, to, 0, 0.16, lo, hi, { skip: 'b' });
      if (name === 'south') {
        /* the gate in the corner */
        for (const x of [22.5, 23.7]) b.rod('green', [x, 0, at + 0.04], [x, 2.35, at + 0.04], 0.034, 0.034, { sides: 7 });
        for (const y of [0.25, 1.25, 2.3]) b.rod('green', [22.5, y, at + 0.04], [23.7, y, at + 0.04], 0.022, 0.022, { sides: 6 });
      }
      const into = sides[name].group;
      into.add(
        b.mesh('green', green, { cast: !small }),
        b.mesh('curb', name === 'north' ? fresh : curb),
        b.mesh('wire', wire, { take: false, order: 3 }),
      );
    },
    every = (from, to, about) => {
      const n = Math.round((to - from) / about);
      return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
    };
  run('south', {
    at: south,
    posts: [...every(east, 6.1, 3.05), 8.75, 12.2, 15.64, 18.84, 21.94, west],
    high: 3.12,
    step: [6.1, 2.73],
    inward: 1,
  });
  run('north', {
    at: north,
    posts: [east, -5.9, -2.6, 0.65, 3.74, 7.54, 11.24, 14.74, 18.2, 21.2, west],
    high: 3.28,
    kerb: [-0.05, 0.42],
    foot: 0.2,
    inward: -1,
  });
  run('east', { along: true, at: east, posts: every(south, north, 3), inward: 1 });
  run('west', {
    along: true,
    at: west,
    posts: [south, -16.5, -13.4, -10.3, -7.4, -4.4, -1.4, 1.6, 4.6, 7.6, 10.6, 13.6, north],
    inward: -1,
  });

  /* ---- masts: a green pole with pegs to climb, and a frame with three lamps ---- */
  const mast = { east: new Bricks(), west: new Bricks() },
    steel = plain({ color: '#1f3a2e', roughness: 0.5, metalness: 0.2 }),
    lamp = new MeshBasicMaterial({ map: white, vertexColors: true });
  for (const m of MASTS) {
    const b = m.x < 0 ? mast.east : mast.west,
      s = Math.sign(m.to[0] - m.x),
      black = 0.32;
    b.rod('steel', [m.x, 0, m.z], [m.x, 5.55, m.z], 0.075, 0.055, { sides: 10 });
    b.box('steel', m.x - 0.16, m.x + 0.16, 0.15, 0.18, m.z - 0.16, m.z + 0.16);
    for (let y = 1.6; y < 5.4; y += 0.42) b.rod('steel', [m.x, y, m.z - 0.13], [m.x, y, m.z + 0.13], 0.01, 0.01, { sides: 4 });
    for (const dz of [-1, 1]) b.rod('steel', [m.x, 5.5, m.z], [m.x, 6.02, m.z + dz * 0.42], 0.03, 0.03, { sides: 7 });
    for (const y of [6.02, 6.72]) b.box('steel', m.x - 0.03, m.x + 0.03, y - 0.03, y + 0.03, m.z - 0.83, m.z + 0.83, { tint: black });
    for (const dz of [-0.8, 0.8]) b.box('steel', m.x - 0.03, m.x + 0.03, 6.02, 6.72, m.z + dz - 0.03, m.z + dz + 0.03, { tint: black });
    for (const [dz, y, a, w, h] of [
      [-0.5, 6.3, 0.6, 0.24, 0.18],
      [0.5, 6.3, 0.6, 0.24, 0.18],
      [0, 6.98, 0.5, 0.2, 0.15],
    ]) {
      /* a flat lamp tipped toward the court */
      const out = [s * Math.cos(a), -Math.sin(a)],
        up = [s * Math.sin(a), Math.cos(a)],
        at = (i, j, k) => [m.x + s * 0.1 + up[0] * i * h + out[0] * k, y + up[1] * i * h + out[1] * k, m.z + dz + j * w],
        front =
          s > 0
            ? [at(-1, 1, 0.06), at(-1, -1, 0.06), at(1, -1, 0.06), at(1, 1, 0.06)]
            : [at(-1, -1, 0.06), at(-1, 1, 0.06), at(1, 1, 0.06), at(1, -1, 0.06)],
        rear = front.map(p => [p[0] - out[0] * 0.1, p[1] - out[1] * 0.1, p[2]]);
      b.quad(sky.lamps ? 'lamp' : 'steel', ...front, { tint: sky.lamps ? [9, 9.2, 9.4] : [3.4, 2, 2.6] });
      b.quad('steel', rear[1], rear[0], rear[3], rear[2], { tint: black });
      for (let k = 0; k < 4; k++) b.quad('steel', front[(k + 1) % 4], front[k], rear[k], rear[(k + 1) % 4], { tint: black });
    }
  }
  for (const [n, b] of Object.entries(mast))
    for (const [key, m] of [
      ['steel', steel],
      ['lamp', lamp],
    ]) {
      const x = b.mesh(key, m, { take: key === 'steel' });
      if (x) (key === 'lamp' ? g : sides[n].group).add(x);
    }

  /* ---- his bag and bottle by the net post, a white bench behind the wire, and balls that rolled to the kerb ---- */
  const things = new Bricks(),
    stuff = plain({ roughness: 0.75 }),
    bag = [0.035, 0.045, 0.07],
    red = [0.55, 0.06, 0.03],
    by = west - 0.62;
  for (let i = 0; i < 12; i++) {
    /* a long racket bag, rounder at its ends */
    const s = i / 12,
      e = (i + 1) / 12,
      r = q => 0.155 * Math.sin(Math.PI * (0.13 + 0.74 * q)) ** 0.4;
    things.rod('stuff', [by + s * 0.12, r(s) * 0.96, -1.36 + s * 0.78], [by + e * 0.12, r(e) * 0.96, -1.36 + e * 0.78], r(s), r(e), {
      sides: 14,
      tint: i === 3 || i === 8 ? red : bag,
    });
  }
  things.rod('stuff', [by - 0.2, 0, -1.6], [by - 0.2, 0.2, -1.6], 0.036, 0.036, { sides: 12, tint: [0.25, 0.45, 0.62] });
  things.rod('stuff', [by - 0.2, 0.2, -1.6], [by - 0.2, 0.245, -1.6], 0.016, 0.015, { sides: 10, tint: [0.9, 0.9, 0.9] });
  const pale = [0.8, 0.8, 0.78];
  for (const from of [-3.4, 0.6]) {
    const x = west + 0.95;
    for (const dx of [0, 0.13, 0.26]) things.box('stuff', x + dx, x + 0.1 + dx, 0.42, 0.45, from, from + 1.5, { tint: pale });
    for (const y of [0.58, 0.7, 0.82]) things.box('stuff', x + 0.44, x + 0.47, y, y + 0.08, from, from + 1.5, { tint: pale });
    for (const z of [from + 0.15, from + 1.3]) things.box('stuff', x, x + 0.44, 0, 0.42, z, z + 0.05, { tint: 0.5 });
  }
  for (let i = 0; i < 9; i++) {
    const [x, z] =
      i < 4
        ? [8 + rnd() * 14, south + 0.2 + rnd() * 0.12]
        : i < 6
          ? [rnd() * 8 - 7, south + 0.2]
          : i < 8
            ? [7.2 + rnd(), rnd() * 12 - 6]
            : [west - 0.2, -5.2];
    things.ball('stuff', x, 0.0335, z, 0.0335, { tint: [0.48, 0.62, 0.045] });
  }
  g.add(things.mesh('stuff', stuff, { cast: true }));
  /* less sky reaches the ground next to a kerb, a post or a bag */
  const dim = new Bricks(),
    spot = (x, z, rx, rz, t) =>
      dim.quad('dim', [x - rx, 0.006, z + rz], [x + rx, 0.006, z + rz], [x + rx, 0.006, z - rz], [x - rx, 0.006, z - rz], {
        n: [0, 1, 0],
        tint: t,
      }),
    strip = (a, b, c, d) => dim.quad('dim', a, b, c, d, { n: [0, 1, 0], uv: [0.5, 0.5, 0.5, 1] });
  strip(
    [east + 0.14, 0.006, south + 0.13],
    [west - 0.14, 0.006, south + 0.13],
    [west - 0.14, 0.006, south + 0.75],
    [east + 0.14, 0.006, south + 0.75],
  );
  strip(
    [east + 0.14, 0.006, north - 0.41],
    [west - 0.14, 0.006, north - 0.41],
    [west - 0.14, 0.006, north - 1.05],
    [east + 0.14, 0.006, north - 1.05],
  );
  strip([east + 0.13, 0.006, south], [east + 0.13, 0.006, north], [east + 0.75, 0.006, north], [east + 0.75, 0.006, south]);
  strip([west - 0.13, 0.006, south], [west - 0.13, 0.006, north], [west - 0.75, 0.006, north], [west - 0.75, 0.006, south]);
  spot(by + 0.06, -0.97, 0.36, 0.66, 1);
  spot(by - 0.2, -1.6, 0.09, 0.09, 1);
  for (const c of centres) {
    for (const s of [-1, 1]) spot(c + s * post, 0, 0.3, 0.3, 1);
    dim.quad('dim', [c - post, 0.006, 0.16], [c + post, 0.006, 0.16], [c + post, 0.006, -0.16], [c - post, 0.006, -0.16], {
      n: [0, 1, 0],
      uv: [0.5, 0.2, 0.5, 0.8],
    });
  }
  g.add(
    dim.mesh(
      'dim',
      new MeshBasicMaterial({
        map: shade(),
        color: '#000000',
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        side: DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      }),
      { take: false, order: 1 },
    ),
  );
  return {
    dark: sky.lamps,
    sky,
    sway: place.sway,
    casters: sky.casters,
    /* the players change ends: the whole place turns round them instead */
    turn(on) {
      turning.rotation.y = scene.environmentRotation.y = on ? Math.PI : 0;
    },
    /* whatever stands between the camera and the court steps aside */
    clear(eye) {
      const s = turning.rotation.y ? -1 : 1,
        at = { x: eye.x * s + home, z: eye.z * s };
      for (const x of Object.values(sides)) x.group.visible = !x.hide(at);
    },
  };
}
