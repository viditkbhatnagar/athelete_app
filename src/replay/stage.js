// The scene: both players, the ball and the camera at any moment of a rally.
import { CustomToneMapping, PCFShadowMap, PerspectiveCamera, Scene, ShaderChunk, WebGLRenderer } from 'three';
import { loadBody } from './figure.js';
import { V } from './body.js';
import { buildCourt } from './court.js';
import { lightOf, smoothShadows } from './light.js';
import { at, dribble, fly } from './flight.js';
import { advise, pathOf } from './coach.js';
import { mark, patch, Ribbon, shade, tennisBall, Trail } from './kit.js';
import { Person } from './person.js';
import { relive } from './film.js';
import { play } from './rally.js';
import { BOUNCES } from './strokes.js';
import { Track } from './track.js';

/* how light becomes colour on the screen: soft in the highlights like film, then a little more contrast and colour */
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    vec3 v = pow( clamp( AgXToneMapping( color ), 0.0, 1.0 ), vec3( 0.4545 ) );
    v = mix( v, v * v * ( 3.0 - 2.0 * v ), 0.5 );
    v = mix( vec3( dot( v, vec3( 0.2126, 0.7152, 0.0722 ) ) ), v, 1.24 );
    return pow( clamp( v * vec3( 1.012, 1.0, 0.985 ), 0.0, 1.0 ), vec3( 2.2 ) );
  }`,
);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  soft = (a, b, x) => {
    const s = clamp((x - a) / (b - a), 0, 1);
    return s * s * (3 - 2 * s);
  },
  /* how long before the hit the ball leaves the hand: in a serve, and in the first ball of a warm-up rally */
  TOSS = { serve: 0.92, forehand: 0.44 },
  tossOf = h => (h.take?.toss ? h.take.toss / (h.rate || 1) : (TOSS[h.kind] ?? 0.44));
/* what he can wear */
export const KIT = {
  teal: { name: 'Turquoise', shirt: '#b2e4ea', trim: '#aadde4', shorts: '#131c44', pair: 'shoe2' },
  blue: { name: 'Blue', shirt: '#2450a8', trim: '#224a9c', shorts: '#19233f', pair: 'shoe2' },
  white: { name: 'White', shirt: '#ecebe6', trim: '#ecebe6', shorts: '#1d2736' },
  black: { name: 'Black', shirt: '#17191d', trim: '#17191d', shorts: '#d6d2c7', pair: 'shoe2' },
};
export const VIEWS = { court: 'Court', behind: 'Behind', side: 'Side', close: 'Close', eyes: 'Your eyes' };

export class Stage {
  constructor(canvas, { small = false } = {}) {
    this.small = small;
    smoothShadows(small ? 6 : 14);
    this.gl = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.toneMapping = CustomToneMapping;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFShadowMap;
    this.camera = new PerspectiveCamera(40, 1, 0.06, 600);
    this.view = 'court';
    this.turn = { yaw: 0, pitch: 0, near: 1 };
    this.pad = { top: 0, right: 0, bottom: 0 }; // what the controls cover, in dots of the page
    this.eye = null;
  }
  /* the player, the court and the light of one session. What is already there and would come out the same is kept */
  async set(list, { height = 1.83, left = false, hour = 19, month = 11, ground = 'home', kit = 'teal', at: from = 'replay/' } = {}) {
    this.body ||= await loadBody(from);
    const where = [ground, lightOf(hour, month)].join('|'),
      who = [height, left, kit, !!list.doubles].join('|');
    if (this.where !== where) {
      this.clear();
      this.scene = new Scene();
      this.court = buildCourt(this.scene, this.gl, { hour, month, ground, small: this.small });
      this.gl.toneMappingExposure = this.court.dark ? 1.15 : 1.1;
      this.dark = shade();
      this.ball = tennisBall();
      this.under = patch(this.dark);
      this.trail = new Trail(this.scene);
      this.marks = { me: mark('#ffffff'), opp: mark('#ffd166') };
      this.scene.add(this.ball, this.under.mesh, this.marks.me, this.marks.opp);
      /* the coach's two lines, where each comes down, and the spot from which the ball is met better */
      this.lines = { played: new Ribbon(this.scene, '#ffffff'), best: new Ribbon(this.scene, '#8df06a') };
      this.spots = { played: mark('#ffffff'), best: mark('#8df06a'), stand: mark('#8df06a') };
      this.scene.add(...Object.values(this.spots));
      this.where = where;
      this.who = null;
    }
    if (this.who !== who) {
      for (const p of this.all()) p.remove();
      this.mate = this.two = null;
      this.me = new Person(this.scene, this.body, {
        height,
        left,
        looks: { skin: '#d6d1c3', hair: '#6c6763', beard: 0.72, ...(KIT[kit] || KIT.teal) },
        frame: '#17181b',
        grip: '#c8cac6',
        shade: this.dark,
        wrist: 'r',
        specs: true,
      });
      this.opp = new Person(this.scene, this.body, {
        height: 1.85,
        far: true,
        looks: { skin: '#cfd2c4', shirt: '#7d2f38', trim: '#7d2f38', shorts: '#23262d', hair: '#a89880', cut: 'hair2' },
        frame: '#e8e8e4',
        grip: '#2b6fb3',
        shade: this.dark,
      });
      if (list.doubles) {
        this.mate = new Person(this.scene, this.body, {
          height: 1.79,
          looks: { skin: '#cbb9a6', shirt: '#e4e2dc', trim: '#e4e2dc', shorts: '#2b3038', hair: '#5d5651', cut: 'hair2' },
          frame: '#1b2a49',
          grip: '#f0efe9',
          shade: this.dark,
        });
        this.two = new Person(this.scene, this.body, {
          height: 1.8,
          far: true,
          looks: { skin: '#c9b7a2', shirt: '#c9a227', trim: '#c9a227', shorts: '#1f2937', hair: '#5a534e', cut: 'hair2' },
          frame: '#d9d9d4',
          grip: '#23262d',
          shade: this.dark,
        });
      }
      this.who = who;
    }
    this.list = list;
    this.o = { height, left };
    this.cast = list.doubles ? ['me', 'opp', 'mate', 'two'] : ['me', 'opp'];
    this.rallies = new Map();
    this.now = null;
    this.eye = null;
    this.told = null;
    await this.warm();
  }
  /* gets the graphics card ready for every material while the page can still answer; without this the first picture stops it for seconds */
  async warm() {
    this.scene.traverse(o => {
      for (const m of [o.material].flat()) if (m?.transparent) m.forceSinglePass = true;
    });
    try {
      await this.gl.compileAsync(this.scene, this.camera);
    } catch {
      /* then they are made at the first picture, as usual */
    }
  }
  /* worked out when it is first needed; the last few are kept */
  rally(i) {
    let r = this.rallies.get(i);
    if (!r) {
      const plan = (this.list.film ? relive : play)(this.list, i, { ...this.o, other: 1.85 });
      r = { plan, me: new Track(plan, 'me', this.o), opp: new Track(plan, 'opp', { height: 1.85 }) };
      if (plan.waits) Object.assign(r, { mate: new Track(plan, 'mate', { height: 1.79 }), two: new Track(plan, 'two', { height: 1.8 }) });
      const first = plan.hits[0],
        by = first.who,
        own = r[by].mine[0];
      r.first = {
        by,
        t: first.t,
        off: first.t - tossOf(own),
        drops: first.kind === 'serve' ? BOUNCES.map(b => b.map(x => first.t + x)) : [],
      };
      this.rallies.set(i, r);
      if (this.rallies.size > 6) this.rallies.delete(this.rallies.keys().next().value);
    }
    return r;
  }
  /* what the coach says about one of his hits; worked out once */
  advice(i, h) {
    const r = this.rally(i);
    r.told ||= new Map();
    if (!r.told.has(h))
      r.told.set(
        h,
        advise(r.plan, r.plan.hits.indexOf(h), (who, t) => r[who].root(t), { height: this.o.height }),
      );
    return r.told.get(h);
  }
  /* shows it on the court; null takes it away */
  hint(h, a) {
    this.told = a && {
      a,
      played: a.played && h.flight.path.slice(0, Math.round((h.flight.hits[0]?.t ?? h.flight.end) / h.flight.dt) + 1),
      best: pathOf(a.p, a.best, fly).path,
    };
    if (this.told) {
      const p = this.told.best,
        n = p.findIndex((x, i) => i > 4 && x[1] < 0.036);
      if (n > 0) this.told.best = p.slice(0, n + 1);
    }
  }
  coach(eye) {
    const x = this.told,
      put = (k, at, wide, long, strong) => {
        const m = this.spots[k];
        m.visible = !!at;
        if (!at) return;
        m.position.set(at[0], 0.013, at[1]);
        m.scale.set(wide / 0.125, long / 0.125, 1);
        m.material.opacity = strong;
      };
    this.lines.played.draw(x?.played, eye, 0.0022, 0.8);
    this.lines.best.draw(x?.best, eye, 0.0032, 0.95);
    if (!x) {
      for (const k of ['played', 'best', 'stand']) put(k);
      return;
    }
    const s = x.a.best.spread,
      l = x.a.played?.land;
    put('best', [clamp(s.x, -5, 5), s.z], Math.max(0.4, s.sx), Math.max(0.4, s.sz), 0.8);
    put('played', l && l[1] < 0 && [l[0], l[1]], 0.26, 0.26, 0.9);
    const w = x.a.when;
    put('stand', w && [w.p[0] - (x.a.kind === 'forehand' ? 0.85 : -0.85), w.p[2] + 0.45], 0.34, 0.34, 0.95);
  }
  /* the ball on the court while it flies; null while it lies in a hand */
  flying(r, t) {
    const { hits } = r.plan,
      s = who => (who === 'me' ? 1 : -1);
    let i = hits.length - 1;
    while (i >= 0 && hits[i].t > t) i--;
    if (i >= 0) {
      const h = hits[i],
        p = at(h.flight, t - h.t);
      return V(p[0] * s(h.who), p[1], p[2] * s(h.who));
    }
    for (const d of r.first.drops) if (d.way && t > d[0] && t < d[1]) return d.way(t - d[0]);
    if (t < r.first.off) return null;
    /* tossed up: from the hand to the strings, with nothing but gravity */
    const h = hits[0],
      a = r.first.from,
      b = V(h.at[0] * s(h.who), h.at[1], h.at[2] * s(h.who)),
      T = h.t - r.first.off,
      d = t - r.first.off,
      up = (b.y - a.y + 4.905 * T * T) / T;
    return V(a.x + ((b.x - a.x) * d) / T, a.y + up * d - 4.905 * d * d, a.z + ((b.z - a.z) * d) / T);
  }
  /* what a player looks at: the ball, and for a moment the place where he has just hit it */
  gaze(r, who, t) {
    const s = who === 'me' || who === 'mate' ? 1 : -1,
      rest = V(0, 1.35, -11 * s),
      ball = this.flying(r, t);
    let g = ball || rest;
    if (!ball && r.first.by !== who) g = V(0, 1.4, -11 * s);
    if (ball && t < r.first.t && r.first.by === who) g = rest.clone().lerp(ball, soft(r.first.off, r.first.off + 0.15, t));
    /* down at the ball while he bounces it, and up again before the toss */
    const [one, two] = r.first.drops;
    if (one?.low && r.first.by === who && t < r.first.off) {
      const down = soft(one[0] - 0.7, one[0] - 0.15, t) * (1 - soft(two[1], two[1] + 0.4, t));
      g = rest.clone().lerp(ball ? one.low.clone().lerp(ball, 0.6) : one.low, down);
    }
    for (const h of r.plan.hits)
      if (h.who === who && t >= h.t && t < h.t + 0.34) g = V(h.at[0] * s, h.at[1], h.at[2] * s).lerp(g, soft(0.1, 0.34, t - h.t));
    return g;
  }
  /* puts everything where it belongs at time t of rally i */
  pose(i, t) {
    const r = this.rally(i);
    if (!r.first.from) {
      /* where the hand is when it lets go of the ball */
      const p = this[r.first.by],
        hand = (t, look) => p.place(r[r.first.by].state(t), look || V(0, 1.35, p.far ? 11 : -11)).palm();
      r.first.from = hand(r.first.off);
      for (const d of r.first.drops) {
        const a = hand(d[0]),
          way = dribble(a.toArray(), hand(d[1]).toArray(), d[1] - d[0]);
        d.way = t => V(...way(t));
        d.low = V(a.x, 0.42, a.z);
      }
    }
    t = clamp(t, 0, r.plan.end);
    this.court.turn(this.list.rallies[i].end);
    for (const who of this.cast) this[who].place(r[who].state(t), this.gaze(r, who, t));
    const ball = this.flying(r, t) || this[r.first.by].palm();
    this.ball.position.copy(ball);
    this.under.put(ball.x, ball.z, 0, 0.13 + ball.y * 0.12, 0.13 + ball.y * 0.12, 0.6 * Math.exp(-Math.max(0, ball.y - 0.0335) / 0.45));
    /* time that has passed on the court since the last picture, for clothes that swing */
    const on = this.now && this.now.i === i ? t - this.now.t : 9;
    for (const who of this.cast) {
      this[who].swing(on);
      /* the shutter of a film camera: open for a fiftieth of a second, less in slow motion */
      const open = on > 0 && on < 0.2 ? Math.min(0.02, on * 1.2) : 0;
      this[who].smear(open ? this[who].blur.map((_, n) => r[who].state(Math.max(0, t - ((n + 1) * open) / 5))) : []);
    }
    this.open = on > 0 && on < 0.2 ? Math.min(1 / 70, on * 0.85) : 0;
    this.now = { i, t, r, ball };
    return this.now;
  }
  size(w, h, dense = Math.min(window.devicePixelRatio || 1, this.small ? 1.75 : 2)) {
    this.gl.setPixelRatio(dense);
    this.gl.setSize(w, h, false);
    this.wide = w;
    this.high = h;
    this.camera.aspect = w / h;
    this.tall = w / h < 0.8;
  }
  /* where the camera wants to be, and what it looks at */
  aim() {
    const { r, t, ball } = this.now,
      me = this.me,
      root = r.me.root(t),
      m = this.o.left ? -1 : 1,
      x = root.x * m,
      z = root.z,
      tall = this.tall;
    switch (this.view) {
      case 'behind':
        return { eye: V(x * 0.9 + 0.5, 2.15, z + (tall ? 4.6 : 4)), to: V(x * 0.55 + ball.x * 0.12, 1.15, z - 6), fov: tall ? 58 : 46 };
      case 'side': {
        const s = -1;
        return { eye: V(s * (tall ? 8.4 : 6.6) + x * 0.55, 1.45, z - 1.6), to: V(x, 1.05, z - (tall ? 0.3 : 0.9)), fov: tall ? 44 : 38 };
      }
      case 'close':
        return { eye: V(x + 2.3 * m, 1.62, z - 2.9), to: V(x, 1.08, z - 0.1), fov: tall ? 52 : 42 };
      case 'eyes': {
        /* mostly at the ball, partly at the court ahead of him, as people see */
        const e = me.eyes(),
          ahead = V(e.x * 0.35, 1, -7)
            .sub(e)
            .normalize(),
          near = soft(9, 1.5, e.distanceTo(ball)),
          to = this.gaze(r, 'me', t)
            .sub(e)
            .normalize()
            .multiplyScalar(0.55 + 0.35 * near)
            .addScaledVector(ahead, 0.45 - 0.2 * near);
        return { eye: e, to: to.normalize().multiplyScalar(4).add(e), fov: tall ? 88 : 74, own: true };
      }
      default: {
        /* it steps back with him when he stands far behind the line */
        const back = Math.max(0, z - 12.6);
        return {
          eye: V(x * 0.12, (tall ? 8 : 6.2) + back * 0.15, (tall ? 25.5 : 23.2) + back * 1.1),
          to: V(x * 0.06, 0.2, (tall ? 3.4 : 3.1) + back * 0.55),
          fov: tall ? 50 : 36,
        };
      }
    }
  }
  /* one picture. dt: seconds since the last one; 0 puts the camera straight where it belongs */
  draw(dt = 0) {
    const a = this.aim(),
      { ball, t, r } = this.now;
    const goal = a.eye,
      off = goal.clone().sub(a.to),
      far = off.length() * this.turn.near;
    let yaw = Math.atan2(off.x, off.z) + this.turn.yaw,
      pitch = clamp(Math.asin(off.y / off.length()) + this.turn.pitch, 0.02, 1.5);
    if (!a.own)
      goal
        .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
        .multiplyScalar(far)
        .add(a.to);
    else if (this.turn.yaw || this.turn.pitch) {
      const d = a.to.clone().sub(goal),
        l = d.length(),
        y = Math.atan2(d.x, d.z) + this.turn.yaw,
        p = clamp(Math.asin(d.y / l) - this.turn.pitch, -1.2, 1.2);
      a.to
        .set(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p))
        .multiplyScalar(l)
        .add(goal);
    }
    if (!a.own) goal.y = Math.max(0.25, goal.y);
    const k = !this.eye || !dt || this.eye.view !== this.view ? 1 : 1 - Math.exp(-dt * (a.own ? 30 : 5)),
      kt = k === 1 ? 1 : 1 - Math.exp(-dt * (a.own ? 14 : 6));
    if (k === 1) this.eye = { view: this.view, at: goal.clone(), to: a.to.clone(), fov: a.fov };
    this.eye.at.lerp(goal, k);
    this.eye.to.lerp(a.to, kt);
    this.eye.fov += (a.fov - this.eye.fov) * k;
    this.camera.position.copy(this.eye.at);
    this.camera.lookAt(this.eye.to);
    /* the picture moves out from under the controls, and takes in a little more so that nothing is lost */
    const { top, right, bottom } = this.pad,
      [w, h] = [this.wide, this.high],
      room = a.own ? 1 : Math.min(1, (h - (top + bottom) * 0.72) / h, (w - right) / w + 0.12);
    this.camera.fov = (2 * Math.atan(Math.tan((this.eye.fov * Math.PI) / 360) / room) * 180) / Math.PI;
    this.camera.setViewOffset(w, h, right / 2, (bottom - top) / 2, w, h);
    /* in his own eyes the head must not be in the way */
    for (const m of this.me.figure.meshes) m.visible = !a.own || /shirt|shorts|shoes|skin/.test(m.name);
    if (this.me.specs) this.me.specs.visible = !a.own;
    if (a.own) this.camera.near = 0.13;
    else this.camera.near = 0.06;

    /* a ball far away is drawn a little larger, or it would be lost between two dots of the screen */
    const eye = this.camera.position,
      away = eye.distanceTo(ball),
      dot = (2 * away * Math.tan((this.camera.fov * Math.PI) / 360)) / (this.gl.domElement.clientHeight || 700);
    const big = Math.max(1, (dot * (this.high > 600 && this.wide > 700 ? 2.8 : 2.2)) / 0.0335);
    this.roll(r, t, ball, big);
    const from = r.plan.hits[0].t,
      places = [];
    for (let n = 0; n < 30; n++) {
      const u = t - n * 0.011;
      if (u < from) break;
      places.push(this.flying(r, u));
    }
    this.trail.mesh.visible = places.length > 2;
    if (places.length > 2) this.trail.draw(places, eye, Math.max(0.012, dot * 1.7));
    for (const who of ['me', 'opp']) {
      const k = this.marks[who],
        h = r.plan.hits.filter(h => h.who === who && h.flight.hits[0] && h.t + h.flight.hits[0].t <= t).at(-1),
        since = h ? t - h.t - h.flight.hits[0].t : 9;
      k.visible = since < 1.6;
      if (k.visible) {
        const s = who === 'me' ? 1 : -1,
          p = h.flight.hits[0].at;
        k.position.set(p[0] * s, 0.012, p[2] * s);
        k.scale.setScalar(1 + soft(0, 0.25, since) * 0.6);
        k.material.opacity = 0.85 * (1 - soft(0.7, 1.6, since));
      }
    }
    this.coach(eye);
    this.shadows();
    this.court.sway.value = this.breeze = (this.breeze || 0) + dt;
    this.court.clear(eye);
    this.gl.render(this.scene, this.camera);
  }
  /* the ball turns with the spin of the shot; a fast one is drawn out along its way, as a film would show it */
  roll(r, t, ball, big) {
    const b = this.ball,
      hit = r.plan.hits.filter(h => h.t <= t).at(-1),
      was = this.open ? this.flying(r, t - this.open) : null,
      path = was ? ball.clone().sub(was) : null,
      long = path ? path.length() : 0;
    if (was && long > 0.05 && long < 1.2) {
      b.quaternion.setFromUnitVectors(V(0, 0, 1), path.divideScalar(long));
      b.position.copy(ball).lerp(was, 0.5);
      b.scale.set(big, big, big + long / 0.067);
      return;
    }
    b.position.copy(ball);
    b.scale.setScalar(big);
    if (!hit) return b.rotation.set(t * 2, 0, 0.4);
    const bounce = hit.flight.hits[0]?.t ?? 9,
      since = t - hit.t,
      turns = ((hit.rpm / 60) * (Math.min(since, bounce) + Math.max(0, since - bounce) * 0.6)) % 1,
      side = hit.who === 'me' ? 1 : -1,
      over = V(-hit.flight.path[1][2] + hit.flight.path[0][2], 0, hit.flight.path[1][0] - hit.flight.path[0][0]).normalize();
    /* topspin: the top of the ball moves the way it flies */
    b.quaternion.setFromAxisAngle(V(-over.x * side, 0, -over.z * side), turns * 2 * Math.PI);
  }
  /* the sun's shadow map covers both players; the lamp nearest to him is kept on him, so that his shadow is the sharpest */
  shadows() {
    for (const c of this.court.casters)
      if (c.sun && !c.set) {
        c.set = true;
        const cam = c.light.shadow.camera;
        Object.assign(cam, { left: -16, right: 16, top: 16, bottom: -16 });
        cam.updateProjectionMatrix();
      }
  }
  all() {
    return [this.me, this.opp, this.mate, this.two].filter(Boolean);
  }
  /* gives back what the scene took from the graphics card; the body itself is kept */
  clear() {
    for (const p of this.all()) p.remove();
    this.me = this.opp = this.mate = this.two = null;
    this.scene?.traverse(o => {
      o.geometry?.dispose();
      if (o.isInstancedMesh || o.isLight) o.dispose?.();
      for (const m of [o.material].flat())
        if (m) {
          for (const k of ['map', 'normalMap']) m[k]?.dispose();
          m.dispose();
        }
    });
    this.court?.sky.env.dispose();
    this.scene = this.court = this.where = this.who = null;
  }
  dispose() {
    this.clear();
    for (const g of Object.values(this.body?.shapes || {})) g.dispose();
    for (const m of Object.values(this.body?.maps || {})) m.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
  }
}
