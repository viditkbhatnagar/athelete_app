// Thousands of small parts joined into a few large ones, so that a whole tower costs the graphics card no more than a wall does.
import { BufferAttribute, BufferGeometry, Mesh } from 'three';

export class Bricks {
  constructor() {
    this.sets = {};
    this.way = null; // {x, z, c, s}: everything added is turned and moved by this
  }
  /* work in a frame of its own: x runs along the line from a to b, and −z looks out to the left of it */
  along([ax, az], [bx, bz], make) {
    const l = Math.hypot(bx - ax, bz - az);
    this.way = { x: ax, z: az, c: (bx - ax) / l, s: (bz - az) / l };
    make(l);
    this.way = null;
  }
  set(key) {
    return (this.sets[key] ||= { pos: [], nor: [], uv: [], col: [], idx: [] });
  }
  /* four corners, anticlockwise as seen from the front. uv: [left, bottom, right, top]. tint: one colour, or one for each corner */
  quad(key, a, b, c, d, { uv = [0, 0, 1, 1], tint = 1, n } = {}) {
    const s = this.set(key),
      i = s.pos.length / 3;
    if (!n) {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n) || 1;
      n = n.map(x => x / l);
    }
    const w = this.way;
    for (const p of [a, b, c, d]) w ? s.pos.push(w.x + p[0] * w.c - p[2] * w.s, p[1], w.z + p[0] * w.s + p[2] * w.c) : s.pos.push(...p);
    s.uv.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]);
    for (let k = 0; k < 4; k++) {
      const m = Array.isArray(n[0]) ? n[k] : n;
      w ? s.nor.push(m[0] * w.c - m[2] * w.s, m[1], m[0] * w.s + m[2] * w.c) : s.nor.push(...m);
      const t = Array.isArray(tint) ? (Array.isArray(tint[0]) || tint.length === 4 ? tint[k] : tint) : tint;
      if (Array.isArray(t)) s.col.push(...t);
      else s.col.push(t, t, t);
    }
    s.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /* an upright rectangle facing +z (turn 0), +x (1), −z (2) or −x (3). u runs along it to the right as seen from the front */
  face(key, turn, at, u0, u1, y0, y1, o) {
    const p = (u, y) => (turn === 0 ? [u, y, at] : turn === 1 ? [at, y, -u] : turn === 2 ? [-u, y, at] : [at, y, u]);
    this.quad(key, p(u0, y0), p(u1, y0), p(u1, y1), p(u0, y1), o);
  }
  /* skip: sides nobody sees, by the way they face: z, Z (toward −z), x, X, t (top), b (bottom) */
  box(key, x0, x1, y0, y1, z0, z1, { tint = 1, under = tint, over = tint, skip = '' } = {}) {
    const o = { tint },
      s = this;
    if (!skip.includes('z')) s.quad(key, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], o);
    if (!skip.includes('Z')) s.quad(key, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], o);
    if (!skip.includes('x')) s.quad(key, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], o);
    if (!skip.includes('X')) s.quad(key, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], o);
    if (!skip.includes('t')) s.quad(key, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], { tint: over });
    if (!skip.includes('b')) s.quad(key, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], { tint: under });
  }
  /* a round bar from a to b */
  rod(key, a, b, r0, r1 = r0, { tint = 1, sides = 6 } = {}) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      l = Math.hypot(...d) || 1,
      y = d.map(v => v / l),
      h = Math.abs(y[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
      cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
      x = cross(h, y),
      m = Math.hypot(...x),
      u = x.map(v => v / m),
      v = cross(y, u),
      ring = k => {
        const t = (k / sides) * 2 * Math.PI;
        return u.map((q, i) => q * Math.cos(t) + v[i] * Math.sin(t));
      };
    for (let k = 0; k < sides; k++) {
      const p = ring(k),
        q = ring(k + 1),
        on = (o, w, r) => o.map((s, i) => s + w[i] * r);
      this.quad(key, on(a, p, r0), on(a, q, r0), on(b, q, r1), on(b, p, r1), {
        tint,
        n: [p, q, q, p],
        uv: [k / sides, 0, (k + 1) / sides, l],
      });
    }
  }
  /* a round plate: its middle, two directions across it, and its size */
  disc(key, m, u, v, r, { tint = 1, n = 12 } = {}) {
    const p = k => {
        const a = (k / n) * 2 * Math.PI;
        return m.map((c, i) => c + (u[i] * Math.cos(a) + v[i] * Math.sin(a)) * r);
      },
      f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (let k = 0; k < n; k += 2) this.quad(key, m, p(k), p(k + 1), p(k + 2), { n: f, tint });
  }
  ball(key, x, y, z, r, { tint = 1, n = 10, m = 7 } = {}) {
    const p = (i, j) => {
      const a = (i / n) * 2 * Math.PI,
        b = (j / m) * Math.PI;
      return [Math.cos(a) * Math.sin(b), Math.cos(b), -Math.sin(a) * Math.sin(b)];
    };
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const c = [p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j)];
        this.quad(key, ...c.map(d => [x + d[0] * r, y + d[1] * r, z + d[2] * r]), { n: c, tint });
      }
  }
  mesh(key, material, { cast = false, take = true, order } = {}) {
    const s = this.sets[key];
    if (!s) return null;
    const g = new BufferGeometry(),
      put = (n, a, size) => g.setAttribute(n, new BufferAttribute(new Float32Array(a), size));
    put('position', s.pos, 3);
    put('normal', s.nor, 3);
    put('uv', s.uv, 2);
    put('color', s.col, 3);
    g.setIndex(s.pos.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(s.idx), 1) : s.idx);
    delete this.sets[key];
    const m = new Mesh(g, material);
    m.name = key;
    m.castShadow = cast;
    m.receiveShadow = take;
    if (order != null) m.renderOrder = order;
    m.matrixAutoUpdate = false;
    return m;
  }
}
