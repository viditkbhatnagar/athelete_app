// Two courts side by side inside one fence, true to size: 23.77 by 10.97 m each, the net 0.914 m high in the middle and 1.07 m at the posts.
// He plays on the eastern one. South is at the far end (−z), west to his right (+x).
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SphereGeometry,
  InstancedMesh,
  Matrix4,
} from 'three';
import { Bricks } from './bricks.js';
import { COURT, netAt } from './flight.js';
import { light, MAST, MASTS } from './light.js';
import { grit, painted, scuffs, shade, weather } from './paint.js';
import { buildPlace, YARD } from './place.js';
import { seeded } from './rally.js';

export const GROUND = {
  home: { name: 'Home court', court: '#747377', round: '#677d68' },
  blue: { name: 'Hard court, blue', court: '#3a6794', round: '#4f7d66' },
  green: { name: 'Hard court, green', court: '#47795a', round: '#8a5244' },
  clay: { name: 'Clay', court: '#a9603f', round: '#9d5a3a' },
};
const mat = o => new MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o });

/* a level surface; the pattern on it is `size` metres wide */
function level(w, d, m, x, y, z, size = 0.55) {
  const g = new PlaneGeometry(w, d),
    uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / size, (uv.getY(i) * d) / size);
  const p = new Mesh(g, m);
  p.rotation.x = -Math.PI / 2;
  p.position.set(x, y, z);
  p.receiveShadow = true;
  return p;
}

/* `gl` is needed to work out the light that comes from all sides */
export function buildCourt(scene, gl, { hour = 19, month = 11, ground = 'home', small = false } = {}) {
  const g = new Group(),
    rnd = seeded('court'),
    look = GROUND[ground] || GROUND.home,
    sky = light(scene, g, { hour, month, small, gl }),
    { east, west, south, north, gap, high } = YARD,
    midX = (east + west) / 2,
    midZ = (south + north) / 2,
    wide = west - east,
    deep = north - south,
    centres = [0, gap];
  scene.add(g);
  const place = buildPlace(g, { small, hour, sky }),
    { sides } = place;

  /* ---- the ground ---- */
  const sand = grit(small);
  sand.wrapS = sand.wrapT = RepeatWrapping;
  const paint = (color, o = {}) =>
    weather(mat({ color, normalMap: sand, roughness: ground === 'clay' ? 0.97 : 0.78, ...o }), {
      blot: 0.085,
      scale: 0.42,
      dirt: o.dirt || '',
    });
  g.add(level(wide + 0.5, deep + 0.5, paint(look.round), midX, 0, midZ));
  for (const x of centres)
    g.add(
      level(
        COURT.double * 2,
        COURT.half * 2,
        paint(look.court, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
        x,
        0.001,
        0,
      ),
    );
  const chalk = weather(mat({ color: '#eeece4', roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), {
      blot: 0.13,
      scale: 2.4,
    }),
    lines = new Bricks(),
    H = COURT.half;
  for (const c of centres) {
    const line = (w, d, x, z) =>
      lines.quad(
        'chalk',
        [c + x - w / 2, 0.003, z + d / 2],
        [c + x + w / 2, 0.003, z + d / 2],
        [c + x + w / 2, 0.003, z - d / 2],
        [c + x - w / 2, 0.003, z - d / 2],
        { n: [0, 1, 0] },
      );
    for (const s of [-1, 1]) {
      line(COURT.double * 2, 0.1, 0, s * (H - 0.05));
      line(0.05, H * 2, s * (COURT.double - 0.025), 0);
      line(0.05, H * 2, s * (COURT.single - 0.025), 0);
      line(COURT.single * 2, 0.05, 0, s * (COURT.service - 0.025));
      line(0.05, 0.1, 0, s * (H - 0.15));
    }
    line(0.05, COURT.service * 2, 0, 0);
  }
  g.add(lines.mesh('chalk', chalk));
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
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        }),
        { order: 1 },
      ),
    );
  }

  /* ---- nets ---- */
  const post = 6.4,
    dark = mat({ color: '#1b211f', roughness: 0.55, metalness: 0.2 }),
    band = mat({ color: '#e9e6dc', side: DoubleSide, roughness: 0.85 }),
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
    parts = {
      mesh: sheet(
        () => 0.04,
        h => h - 0.02,
        40,
      ),
      band: sheet(
        h => h - 0.062,
        h => h,
        40,
      ),
      hem: sheet(
        () => 0.025,
        () => 0.05,
        2,
      ),
    };
  for (const c of centres) {
    const m = new Mesh(parts.mesh, mesh);
    m.position.x = c;
    m.renderOrder = 2;
    g.add(m);
    for (const z of [-0.012, 0.012]) {
      const b = new Mesh(parts.band, band);
      b.position.set(c, 0, z);
      b.castShadow = c === 0;
      g.add(b);
    }
    const hem = new Mesh(parts.hem, dark);
    hem.position.x = c;
    g.add(hem);
  }
  const net = new Bricks();
  for (const c of centres) {
    for (const s of [-1, 1]) {
      net.box('dark', c + s * post - 0.045, c + s * post + 0.045, 0, COURT.post + 0.02, -0.045, 0.045);
      net.box('dark', c + s * post - 0.12, c + s * post + 0.12, 0, 0.02, -0.12, 0.12);
      net.rod('dark', [c + s * (post + 0.06), 0.72, -0.05], [c + s * (post + 0.06), 0.72, 0.07], 0.05, 0.05, { sides: 10 });
    }
    net.box('dark', c - 0.025, c + 0.025, 0, COURT.net - 0.02, -0.016, 0.016);
  }
  dark.vertexColors = true;
  const frame = net.mesh('dark', dark, { cast: true });
  g.add(frame);

  /* ---- the fence, with its low yellow kerb ---- */
  const green = mat({ color: '#263b31', roughness: 0.5, metalness: 0.25, vertexColors: true }),
    curb = weather(mat({ color: '#a68a50', roughness: 0.88, vertexColors: true }), {
      blot: 0.24,
      scale: 1.6,
      /* yellow paint, worn down to the concrete in places */
      dirt: 'float e = smoothstep(0.52, 0.6, noise3(vPlace * 1.7 + 20.0) * 0.6 + noise3(vPlace * 6.0) * 0.4); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.39, 0.34), e * 0.85);',
    }),
    link = painted(
      64,
      64,
      (c, a, b) => {
        c.clearRect(0, 0, a, b);
        c.strokeStyle = '#3d5046';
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
    run = (name, along, at, from, to, turn, inward) => {
      const b = new Bricks(),
        n = Math.round((to - from) / 2.95),
        p = (u, y) => (along ? [at, y, u] : [u, y, at]);
      for (let i = 0; i <= n; i++) {
        const u = from + ((to - from) * i) / n,
          r = i % n ? 0.027 : 0.05;
        b.rod('green', p(u, 0), p(u, high + (i % n ? 0 : 0.05)), r, r, { sides: 7 });
      }
      b.rod('green', p(from, high), p(to, high), 0.021, 0.021, { sides: 6 });
      b.rod('green', p(from, 0.12), p(to, 0.12), 0.012, 0.012, { sides: 5 });
      if (along) b.box('curb', inward > 0 ? at : at - 0.14, inward > 0 ? at + 0.14 : at, 0, 0.15, from, to, { skip: 'b' });
      else b.box('curb', from, to, 0, 0.15, inward > 0 ? at : at - 0.14, inward > 0 ? at + 0.14 : at, { skip: 'b' });
      const w = to - from;
      if (along)
        b.face('wire', inward > 0 ? 1 : 3, at, inward > 0 ? -to : from, inward > 0 ? -from : to, 0.05, high, {
          uv: [0, 0, w / 0.075, high / 0.075],
        });
      else
        b.face('wire', inward > 0 ? 0 : 2, at, inward > 0 ? from : -to, inward > 0 ? to : -from, 0.05, high, {
          uv: [0, 0, w / 0.075, high / 0.075],
        });
      if (name === 'south') {
        /* the gate in the corner */
        for (const x of [23.7, 24.9]) b.rod('green', [x, 0, at + 0.04], [x, 2.35, at + 0.04], 0.034, 0.034, { sides: 7 });
        for (const y of [0.25, 1.25, 2.3]) b.rod('green', [23.7, y, at + 0.04], [24.9, y, at + 0.04], 0.022, 0.022, { sides: 6 });
      }
      const into = sides[name].group;
      into.add(b.mesh('green', green, { cast: !small }), b.mesh('curb', curb), b.mesh('wire', wire, { take: false, order: 3 }));
    };
  run('south', 0, south, east, west, 0, 1);
  run('north', 0, north, east, west, 0, -1);
  run('east', 1, east, south, north, 0, 1);
  run('west', 1, west, south, north, 0, -1);

  /* ---- masts: a green pole with pegs to climb, and a frame with three lamps ---- */
  const mast = { east: new Bricks(), west: new Bricks() },
    steel = mat({ color: '#1f3a2e', roughness: 0.5, metalness: 0.2, vertexColors: true }),
    lamp = new MeshBasicMaterial({ color: '#ffffff', vertexColors: true, fog: false });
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
  steel.side = DoubleSide;
  for (const [n, b] of Object.entries(mast))
    for (const [key, m] of [
      ['steel', steel],
      ['lamp', lamp],
    ]) {
      const x = b.mesh(key, m, { take: key === 'steel' });
      if (x) (key === 'lamp' ? g : sides[n].group).add(x);
    }

  /* ---- his bag and bottle by the net, and balls that rolled to the kerb ---- */
  const things = new Bricks(),
    stuff = mat({ vertexColors: true, roughness: 0.75 }),
    bag = [0.035, 0.045, 0.07],
    red = [0.55, 0.06, 0.03];
  for (let i = 0; i < 12; i++) {
    /* a long racket bag, rounder at its ends */
    const s = i / 12,
      e = (i + 1) / 12,
      r = q => 0.155 * Math.sin(Math.PI * (0.13 + 0.74 * q)) ** 0.4;
    things.rod('stuff', [-7.72 + s * 0.12, r(s) * 0.96, 0.9 + s * 0.78], [-7.72 + e * 0.12, r(e) * 0.96, 0.9 + e * 0.78], r(s), r(e), {
      sides: 14,
      tint: i === 3 || i === 8 ? red : bag,
    });
  }
  things.rod('stuff', [-7.3, 0, 0.72], [-7.3, 0.2, 0.72], 0.036, 0.036, { sides: 12, tint: [0.25, 0.45, 0.62] });
  things.rod('stuff', [-7.3, 0.2, 0.72], [-7.3, 0.245, 0.72], 0.016, 0.015, { sides: 10, tint: [0.9, 0.9, 0.9] });
  const pale = [0.8, 0.8, 0.78];
  for (const dx of [0, 0.13, 0.26]) things.box('stuff', 25.3 + dx, 25.4 + dx, 0.42, 0.45, -3.2, -1.7, { tint: pale });
  for (const y of [0.58, 0.7, 0.82]) things.box('stuff', 25.74, 25.77, y, y + 0.08, -3.2, -1.7, { tint: pale });
  for (const z of [-3.05, -1.9]) things.box('stuff', 25.3, 25.74, 0, 0.42, z, z + 0.05, { tint: 0.5 });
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
    [east + 0.14, 0.006, north - 0.13],
    [west - 0.14, 0.006, north - 0.13],
    [west - 0.14, 0.006, north - 0.75],
    [east + 0.14, 0.006, north - 0.75],
  );
  strip([east + 0.13, 0.006, south], [east + 0.13, 0.006, north], [east + 0.75, 0.006, north], [east + 0.75, 0.006, south]);
  strip([west - 0.13, 0.006, south], [west - 0.13, 0.006, north], [west - 0.75, 0.006, north], [west - 0.75, 0.006, south]);
  spot(-7.66, 1.29, 0.36, 0.66, 1);
  spot(-7.3, 0.72, 0.09, 0.09, 1);
  spot(25.52, -2.45, 0.42, 0.95, 1);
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
  const loose = new InstancedMesh(new SphereGeometry(0.0335, 14, 10), mat({ color: '#b9cf3a', roughness: 0.95 }), 9),
    m4 = new Matrix4();
  for (let i = 0; i < 9; i++) {
    const [x, z] =
      i < 4
        ? [rnd() * 14 - 6, south + 0.2 + rnd() * 0.12]
        : i < 6
          ? [14 + rnd() * 9, south + 0.2]
          : i < 8
            ? [7.2 + rnd(), rnd() * 12 - 6]
            : [-9.3 + rnd() * 0.1, -5.2];
    loose.setMatrixAt(i, m4.makeTranslation(x, 0.0335, z));
  }
  loose.castShadow = true;
  g.add(loose);
  return {
    group: g,
    dark: sky.lamps,
    sky,
    sway: place.sway,
    casters: sky.casters,
    /* the players change ends: the whole place turns round them instead */
    turn(on) {
      g.rotation.y = scene.environmentRotation.y = on ? Math.PI : 0;
    },
    /* whatever stands between the camera and the court steps aside */
    clear(eye) {
      const at = g.rotation.y ? { x: -eye.x, z: -eye.z } : eye;
      for (const s of Object.values(sides)) s.group.visible = !s.hide(at);
    },
  };
}
