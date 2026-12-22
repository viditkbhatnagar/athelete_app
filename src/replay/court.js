// The court and everything round it, true to size: 23.77 by 10.97 m, the net 0.914 m high in the middle and 1.07 m at the posts.
import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { COURT, netAt } from './flight.js';
import { painted } from './paint.js';
import { seeded } from './rally.js';

export const GROUND = {
  blue: { name: 'Hard court, blue', court: '#2f6296', round: '#3d7a5a' },
  green: { name: 'Hard court, green', court: '#3a7a55', round: '#8a4a3a' },
  clay: { name: 'Clay', court: '#b4623c', round: '#a85a36' },
};
const mat = o => new MeshStandardMaterial({ roughness: 0.92, metalness: 0, ...o }),
  box = (w, h, d, m, x, y, z, cast = true) => {
    const b = new Mesh(new BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.castShadow = cast;
    b.receiveShadow = true;
    return b;
  };

/* the sun over the north of India or the Gulf: how high it stands (0 at the horizon) and where, for a local hour and month */
export function sunAt(hour, month) {
  const winter = Math.cos(((month + 0.3) / 12) * 2 * Math.PI),
    rise = 6.1 + 0.85 * winter,
    set = 18.4 - 0.85 * winter,
    s = (hour - rise) / (set - rise);
  return {
    high: s < 0 || s > 1 ? -Math.min(1, s < 0 ? -s * 4 : (s - 1) * 4) : Math.sin(Math.PI * s),
    way: Math.PI * Math.min(1, Math.max(0, s)),
  };
}

export function buildCourt(scene, { hour = 17, month = 11, ground = 'blue', small = false } = {}) {
  const g = new Group(),
    rnd = seeded('court'),
    look = GROUND[ground] || GROUND.blue,
    sun = sunAt(hour, month),
    dark = sun.high < 0.1, // the floodlights are on
    night = sun.high < -0.35,
    low = Math.min(1, Math.max(0, 1 - sun.high / 0.45)); // 1 at sunrise and sunset
  scene.add(g);

  /* ---- light ---- */
  const top = new Color(night ? '#0a1122' : dark ? '#1b2a4d' : '#4d86c6').lerp(new Color('#5a7fb0'), dark ? 0 : low * 0.5),
    edge = new Color(night ? '#1b2740' : dark ? '#c98a63' : '#c3d8ea').lerp(new Color('#f2c08a'), dark ? 0 : low * 0.75),
    sky = new Mesh(
      new SphereGeometry(400, 32, 16),
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: top },
          edge: { value: edge },
          sun: { value: new Vector3() },
          glow: { value: new Color(dark ? '#000000' : '#ffe3b0').multiplyScalar(dark ? 0 : 0.55) },
        },
        vertexShader:
          'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'varying vec3 d; uniform vec3 top, edge, sun, glow; void main(){ vec3 n = normalize(d); float h = pow(clamp(n.y, 0.0, 1.0), 0.55); vec3 c = mix(edge, top, h); c += glow * pow(max(dot(n, normalize(sun)), 0.0), 24.0); gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}',
      }),
    );
  g.add(sky);
  scene.fog = new Fog(edge.clone().lerp(top, 0.25), 55, 260);
  const way = sun.way,
    up = Math.max(0.24, sun.high),
    main = new DirectionalLight(dark ? '#eef3ff' : new Color('#fff4e2').lerp(new Color('#ffb877'), low * 0.75), dark ? 2.9 : 3.9);
  main.position.set(dark ? 9 : Math.cos(way) * 16, dark ? 15 : 4 + up * 17, dark ? 9 : 9);
  sky.material.uniforms.sun.value.copy(main.position);
  main.castShadow = true;
  main.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  main.shadow.normalBias = 0.03;
  main.shadow.bias = -0.0004;
  Object.assign(main.shadow.camera, { left: -4, right: 4, top: 5, bottom: -4, near: 1, far: 60 });
  scene.add(main, main.target);
  const fill = new DirectionalLight(dark ? '#dfe8ff' : '#cfe0ff', dark ? 2.1 : 0.6);
  fill.position.set(-9, 14, -10);
  scene.add(fill, new HemisphereLight(dark ? '#8fa3cc' : '#cfe2ff', dark ? '#33403c' : '#7b8570', dark ? 1.35 : 1.75));

  /* ---- ground ---- */
  const grain = (a, b, n) =>
      painted(
        512,
        512,
        (c, w, h) => {
          c.fillStyle = '#fff';
          c.fillRect(0, 0, w, h);
          for (let i = 0; i < n; i++) {
            const v = Math.floor(a + rnd() * (b - a));
            c.fillStyle = `rgba(${v},${v},${v},.16)`;
            c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
          }
          for (let i = 0; i < 26; i++) {
            const x = rnd() * w,
              y = rnd() * h,
              r = 40 + rnd() * 90,
              v = rnd() < 0.5 ? 0 : 255,
              s = c.createRadialGradient(x, y, 0, x, y, r);
            s.addColorStop(0, `rgba(${v},${v},${v},.035)`);
            s.addColorStop(1, `rgba(${v},${v},${v},0)`);
            c.fillStyle = s;
            for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) (c.setTransform(1, 0, 0, 1, dx, dy), c.fillRect(0, 0, w * 1, h * 1));
            c.setTransform(1, 0, 0, 1, 0, 0);
          }
        },
        { repeat: [1, 1] },
      ),
    tile = grain(90, 210, 9000),
    flat = (w, d, m, y, z = 0, x = 0) => {
      const p = new Mesh(new PlaneGeometry(w, d), m);
      p.rotation.x = -Math.PI / 2;
      p.position.set(x, y, z);
      p.receiveShadow = true;
      const uv = p.geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 4, (uv.getY(i) * d) / 4);
      return p;
    };
  g.add(flat(520, 520, mat({ color: night ? '#1c2a22' : '#5c7350', map: tile }), -0.03));
  g.add(flat(21, 40, mat({ color: '#8b8f92', map: tile }), -0.015));
  g.add(flat(18.6, 36.9, mat({ color: look.round, map: tile, roughness: 0.86 }), 0));
  g.add(
    flat(
      COURT.double * 2,
      COURT.half * 2,
      mat({ color: look.court, map: tile, roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
      0.001,
    ),
  );
  const chalk = mat({ color: '#f4f5f1', roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    lineAt = (w, d, x, z) => g.add(flat(w, d, chalk, 0.003, z, x)),
    H = COURT.half;
  for (const s of [-1, 1]) {
    lineAt(COURT.double * 2, 0.1, 0, s * (H - 0.05));
    lineAt(0.05, H * 2, s * (COURT.double - 0.025), 0);
    lineAt(0.05, H * 2, s * (COURT.single - 0.025), 0);
    lineAt(COURT.single * 2, 0.05, 0, s * (COURT.service - 0.025));
    lineAt(0.05, 0.1, 0, s * (H - 0.15));
  }
  lineAt(0.05, COURT.service * 2, 0, 0);

  /* ---- net ---- */
  const post = 6.4,
    metal = mat({ color: '#2a2f33', roughness: 0.5, metalness: 0.4 });
  for (const s of [-1, 1]) {
    const p = new Mesh(new CylinderGeometry(0.045, 0.045, COURT.post + 0.02, 14), metal);
    p.position.set(s * post, COURT.post / 2, 0);
    p.castShadow = true;
    g.add(p);
  }
  const sheet = (lowY, highY, n, reach = post) => {
      const pos = [],
        uv = [],
        idx = [];
      for (let i = 0; i <= n; i++) {
        const x = -reach + (2 * reach * i) / n,
          h = netAt(x);
        pos.push(x, lowY(h), 0, x, highY(h), 0);
        uv.push(((x + reach) / (2 * reach)) * 284, 0, ((x + reach) / (2 * reach)) * 284, 22);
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
        c.strokeStyle = '#0d0f10';
        c.lineWidth = 9;
        c.strokeRect(0, 0, w, h);
      },
      { repeat: [1, 1] },
    ),
    mesh = new Mesh(
      sheet(
        () => 0.03,
        h => h - 0.02,
        40,
      ),
      new MeshBasicMaterial({ map: cord, transparent: true, side: DoubleSide, depthWrite: false, opacity: 0.92, fog: true }),
    ),
    band = mat({ color: '#f6f6f2', side: DoubleSide });
  mesh.renderOrder = 1;
  g.add(mesh);
  for (const z of [-0.012, 0.012]) {
    const b = new Mesh(
      sheet(
        h => h - 0.06,
        h => h,
        40,
      ),
      band,
    );
    b.position.z = z;
    b.castShadow = true;
    g.add(b);
  }
  g.add(box(0.05, COURT.net, 0.03, band, 0, COURT.net / 2, 0));

  /* ---- fence ---- */
  const X = 9.3,
    Z = 18.45,
    link = (w, h) =>
      painted(
        64,
        64,
        (c, a, b) => {
          c.clearRect(0, 0, a, b);
          c.strokeStyle = night ? '#4b5a56' : '#53635e';
          c.lineWidth = 5;
          c.beginPath();
          (c.moveTo(0, b / 2), c.lineTo(a / 2, 0), c.lineTo(a, b / 2), c.lineTo(a / 2, b), c.closePath());
          c.stroke();
        },
        { repeat: [w / 0.085, h / 0.085] },
      ),
    pole = mat({ color: '#2f3b38', roughness: 0.6, metalness: 0.3 }),
    cloth = mat({ color: '#1f4a3a', side: DoubleSide, roughness: 1 }),
    near = new Group(), // the end behind him: out of the way when the camera stands outside it
    wall = (w, h, x, z, turn, covered, into = g) => {
      const f = new Mesh(
        new PlaneGeometry(w, h),
        new MeshBasicMaterial({ map: link(w, h), transparent: true, side: DoubleSide, depthWrite: false, alphaTest: 0.05 }),
      );
      f.position.set(x, h / 2, z);
      f.rotation.y = turn;
      into.add(f);
      if (covered) {
        const c = new Mesh(new PlaneGeometry(w, 2.1), cloth);
        c.position.set(x + Math.sin(turn) * 0.03, 1.15, z + Math.cos(turn) * 0.03);
        c.rotation.y = turn;
        c.receiveShadow = true;
        into.add(c);
      }
    };
  g.add(near);
  wall(X * 2, 3.6, 0, -Z, 0, true);
  wall(X * 2, 3.6, 0, Z, Math.PI, true, near);
  wall(Z * 2, 3, -X, 0, Math.PI / 2, false);
  wall(Z * 2, 3, X, 0, -Math.PI / 2, false);
  const stakes = [];
  for (let x = -X; x <= X + 0.01; x += X / 3) stakes.push([x, -Z, 3.6]);
  stakes.push([-X, Z, 3.6], [X, Z, 3.6]);
  for (let z = -Z + Z / 6; z < Z - 0.1; z += Z / 6) for (const x of [-X, X]) stakes.push([x, z, 3]);
  const rods = new InstancedMesh(new CylinderGeometry(0.035, 0.035, 1, 8), pole, stakes.length + 3),
    m4 = new Matrix4(),
    spin = new Quaternion();
  stakes.forEach(([x, z, h], i) => rods.setMatrixAt(i, m4.compose(new Vector3(x, h / 2, z), spin.identity(), new Vector3(1, h, 1))));
  [
    [0, 3.6, -Z, X * 2, 0],
    [-X, 3, 0, Z * 2, 1],
    [X, 3, 0, Z * 2, 1],
  ].forEach(([x, y, z, l, along], i) =>
    rods.setMatrixAt(
      stakes.length + i,
      m4.compose(
        new Vector3(x, y, z),
        spin.setFromAxisAngle(along ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1), Math.PI / 2),
        new Vector3(0.8, l, 0.8),
      ),
    ),
  );
  g.add(rods);
  for (const x of [-X / 3, X / 3]) near.add(box(0.06, 3.6, 0.06, pole, x, 1.8, Z, false));
  near.add(box(X * 2, 0.05, 0.05, pole, 0, 3.6, Z, false));

  /* ---- floodlights ---- */
  const lamp = new MeshBasicMaterial({ color: dark ? '#fbfdff' : '#c9d2d8', fog: false }),
    case_ = mat({ color: '#3a4245', roughness: 0.5, metalness: 0.4 });
  for (const x of [-X - 0.6, X + 0.6])
    for (const z of [-9.5, 9.5]) {
      const p = new Mesh(new CylinderGeometry(0.07, 0.11, 10, 12), pole);
      p.position.set(x, 5, z);
      g.add(p);
      for (const dz of [-0.5, 0.5]) {
        const b = box(0.55, 0.34, 0.8, case_, x - Math.sign(x) * 0.35, 9.9, z + dz, false),
          l = box(0.5, 0.02, 0.72, lamp, x - Math.sign(x) * 0.42, 9.72, z + dz, false);
        b.rotation.z = l.rotation.z = Math.sign(x) * -0.3;
        g.add(b, l);
      }
    }

  /* ---- a bench, a bag and a basket of balls by the net ---- */
  const wood = mat({ color: '#9a744c' }),
    bag = mat({ color: '#23344d', roughness: 0.8 });
  for (const s of [-0.13, 0, 0.13]) g.add(box(0.11, 0.035, 1.6, wood, -8.2 + s, 0.46, 1.9));
  g.add(box(0.035, 0.1, 1.6, wood, -8.42, 0.72, 1.9), box(0.035, 0.1, 1.6, wood, -8.43, 0.87, 1.9));
  for (const z of [1.25, 2.55]) g.add(box(0.42, 0.46, 0.05, case_, -8.2, 0.23, z), box(0.04, 0.5, 0.05, case_, -8.44, 0.68, z));
  const sack = box(0.32, 0.3, 0.78, bag, -8.18, 0.16, 3.1);
  sack.rotation.y = 0.2;
  g.add(sack, box(0.2, 0.05, 0.42, mat({ color: '#e9e6dc' }), -8.2, 0.5, 1.5));

  /* ---- trees and a skyline ---- */
  const leaf = [],
    trunk = [];
  for (let i = 0; i < 74; i++) {
    const a = rnd() * Math.PI * 2,
      r = 24 + rnd() * 34,
      x = Math.cos(a) * r * 0.85,
      z = Math.sin(a) * r * 1.05;
    if (Math.abs(x) < X + 3.2 && Math.abs(z) < Z + 3.5) continue;
    const h = 5 + rnd() * 5.5;
    trunk.push([x, z, h * 0.45]);
    for (let j = 0; j < 4; j++)
      leaf.push([x + (rnd() - 0.5) * h * 0.36, h * (0.52 + rnd() * 0.3), z + (rnd() - 0.5) * h * 0.36, h * (0.2 + rnd() * 0.13), rnd()]);
  }
  const blob = new IcosahedronGeometry(1, small ? 2 : 3),
    bp = blob.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const v = new Vector3().fromBufferAttribute(bp, i),
      w = 1 + 0.13 * Math.sin(v.x * 7 + v.y * 5) * Math.sin(v.z * 6 + v.x * 3);
    bp.setXYZ(i, v.x * w, v.y * w * 0.86, v.z * w);
  }
  /* rounded, not faceted */
  const bn = blob.attributes.normal;
  for (let i = 0; i < bp.count; i++) {
    const v = new Vector3().fromBufferAttribute(bp, i).normalize();
    bn.setXYZ(i, v.x, v.y, v.z);
  }
  const leaves = new InstancedMesh(blob, mat({ color: '#ffffff', roughness: 1 }), leaf.length),
    green = new Color();
  leaf.forEach(([x, y, z, r, c], i) => {
    leaves.setMatrixAt(i, m4.compose(new Vector3(x, y, z), spin.setFromAxisAngle(new Vector3(0, 1, 0), c * 6), new Vector3(r, r, r)));
    leaves.setColorAt(i, green.setHSL(0.27 + c * 0.06, 0.32, (night ? 0.1 : 0.23) + c * 0.07));
  });
  const trunks = new InstancedMesh(new CylinderGeometry(0.12, 0.2, 1, 7), mat({ color: night ? '#2b2620' : '#5d4a38' }), trunk.length);
  trunk.forEach(([x, z, h], i) => trunks.setMatrixAt(i, m4.compose(new Vector3(x, h / 2, z), spin.identity(), new Vector3(1, h, 1))));
  g.add(leaves, trunks);
  const windows = painted(
      128,
      256,
      (c, w, h) => {
        c.fillStyle = night || dark ? '#141c2c' : '#9fb0c0';
        c.fillRect(0, 0, w, h);
        for (let y = 6; y < h; y += 14)
          for (let x = 6; x < w; x += 12) {
            const on = rnd();
            c.fillStyle = dark
              ? on < 0.42
                ? `rgba(255,${200 + Math.floor(on * 60)},140,${0.35 + on})`
                : '#1b2538'
              : on < 0.5
                ? '#8396a8'
                : '#b4c2ce';
            c.fillRect(x, y, 7, 8);
          }
      },
      { repeat: [1, 1] },
    ),
    towers = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ map: windows, fog: true }), 46);
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + rnd() * 0.1,
      r = 120 + rnd() * 90,
      h = 14 + rnd() ** 2 * 60,
      w = 12 + rnd() * 14;
    towers.setMatrixAt(
      i,
      m4.compose(
        new Vector3(Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r),
        spin.setFromAxisAngle(new Vector3(0, 1, 0), rnd() * 3),
        new Vector3(w, h, w),
      ),
    );
  }
  g.add(towers);
  return { group: g, main, dark, sky, near, end: Z };
}
