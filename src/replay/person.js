// One player on the court: takes his moment from the track and puts body and racket there.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { Figure } from './figure.js';
import { about, Solver, torso, V } from './body.js';
import { ghost, patch, racket, watch } from './kit.js';

const D = Math.PI / 180,
  UP = V(0, 1, 0),
  HALF = new Quaternion(0, 1, 0, 0),
  TIP = V(0, 0.42, 0),
  put = (p, yaw, x, z) => V(p[0] * Math.cos(yaw) - p[2] * Math.sin(yaw) + x, p[1], -p[0] * Math.sin(yaw) - p[2] * Math.cos(yaw) + z);

export class Person {
  constructor(scene, body, { height, far = false, left = false, looks = {}, frame, grip, shade, wears }) {
    this.scene = scene;
    this.figure = new Figure(body, { height, ...looks });
    this.solver = new Solver(body, height);
    this.racket = racket(frame, grip);
    this.k = height / 1.88;
    this.far = far;
    this.left = left;
    this.names = this.solver.names;
    this.twin = this.names.map(n =>
      n.endsWith('_l')
        ? this.names.indexOf(n.slice(0, -1) + 'r')
        : n.endsWith('_r')
          ? this.names.indexOf(n.slice(0, -1) + 'l')
          : this.names.indexOf(n),
    );
    /* under both feet and under the body */
    this.under = [0, 1, 2].map(() => patch(shade));
    /* where the racket was a moment ago, drawn faintly: what an eye or a film sees of a fast swing */
    this.blur = Array.from({ length: 5 }, (_, i) => ghost(frame, 0.24 - i * 0.036));
    scene.add(...this.blur);
    this.watch = wears ? watch() : null;
    this.watch?.scale.setScalar(this.k);
    scene.add(...this.figure.meshes, this.racket, ...this.under.map(u => u.mesh));
    if (this.watch) scene.add(this.watch);
  }
  /* takes him off the court and gives back what only he used */
  remove() {
    const mine = [...this.figure.meshes, this.racket, ...this.blur, ...this.under.map(u => u.mesh), this.watch].filter(Boolean),
      body = new Set(Object.values(this.figure.body.shapes));
    for (const x of mine) {
      this.scene.remove(x);
      x.traverse(o => {
        if (o.geometry && !body.has(o.geometry)) o.geometry.dispose();
        o.material?.dispose();
      });
    }
    this.figure.skeleton.dispose();
  }
  show(on) {
    for (const m of this.figure.meshes) m.visible = on;
    this.racket.visible = on;
    if (this.watch) this.watch.visible = on;
  }
  /* where the hand holds the racket, and the racket's turn, in his own measure */
  hold(s) {
    const { pose: p, k, yaw } = s,
      at = put(
        p.hand.map(x => x * k),
        yaw,
        s.x + s.fix[0],
        s.z + s.fix[2],
      );
    at.y += s.fix[1];
    return { at, q: about(UP, yaw).multiply(p.q) };
  }
  /* from his own measure onto the court */
  onto(at, q) {
    if (this.left) ((at.x *= -1), q.set(q.x, -q.y, -q.z, q.w));
    if (this.far) ((at.x *= -1), (at.z *= -1), q.premultiply(HALF));
  }
  /* before: his state a few moments ago, newest first; none while the picture stands still */
  smear(before) {
    let was = this.racket;
    this.blur.forEach((g, i) => {
      const s = before[i];
      g.visible = false;
      if (!s) return;
      const { at, q } = this.hold(s);
      this.onto(at, q);
      /* only where the head has moved further than its own rim is thick */
      if (TIP.clone().applyQuaternion(q).add(at).distanceTo(TIP.clone().applyQuaternion(was.quaternion).add(was.position)) > 0.03) {
        g.position.copy(at);
        g.quaternion.copy(q);
        g.visible = this.racket.visible;
        was = g;
      }
    });
  }
  /* a place on the court in his own measure, and back */
  own(v) {
    const m = this.left ? -1 : 1;
    return this.far ? V(-v.x * m, v.y, -v.z) : V(v.x * m, v.y, v.z);
  }
  /* s: from Track.state; gaze: what he looks at, on the court */
  place(s, gaze) {
    const { solver } = this,
      p = s.pose,
      k = s.k,
      yaw = s.yaw,
      up = about(UP, yaw),
      { at, q } = this.hold(s);
    const shaft = V(0, 1, 0).applyQuaternion(q),
      face = V(0, 0, 1).applyQuaternion(q),
      r = solver.holding('r', at, shaft, face, p.grip * D, p.sl * D),
      l = solver.holding('l', at.clone().addScaledVector(shaft, p.far), shaft, face.clone().negate(), p.lg * D, 25 * D),
      free = put(
        p.left.map(x => x * k),
        yaw,
        s.x,
        s.z,
      ),
      pole = v => V(v[0], v[1], -v[2]).applyQuaternion(up),
      foot = f => ({ at: V(f.x, f.y, f.z), yaw: f.yaw, heel: f.heel }),
      places = solver.solve({
        pelvis: V(s.x, s.y, s.z),
        hips: torso(p.hip[0] * D + yaw, p.hip[1] * D, p.hip[2] * D),
        chest: torso(p.chest[0] * D + yaw, p.chest[1] * D, p.chest[2] * D),
        look: this.own(gaze),
        r: { ...r, grip: 1, pole: pole(p.er) },
        l: { wrist: free.lerp(l.wrist, p.on), q: l.q, on: p.on, grip: 0.28 + 0.62 * p.on, pole: pole(p.el), down: s.down },
        feet: { r: foot(s.feet.r), l: foot(s.feet.l) },
      }),
      out = this.left ? this.twin.map(i => ({ p: places[i].p.clone(), q: places[i].q.clone() })) : places;
    if (this.left) for (const x of out) ((x.p.x *= -1), x.q.set(x.q.x, -x.q.y, -x.q.z, x.q.w));
    if (this.far) for (const x of out) ((x.p.x *= -1), (x.p.z *= -1), x.q.premultiply(HALF));
    this.onto(at, q);
    this.figure.place(out);
    this.racket.position.copy(at);
    this.racket.quaternion.copy(q);
    this.places = out;
    this.hand = at;
    this.ground();
    if (this.watch) this.strap();
    return this;
  }
  /* the dark under his feet, fainter as they leave the ground */
  ground() {
    const k = this.k,
      hip = this.bone('pelvis').p;
    ['l', 'r'].forEach((s, i) => {
      const a = this.bone('foot_' + s).p,
        b = this.bone('ball_' + s).p,
        up = Math.max(0, Math.min(a.y - 0.09 * k, b.y - 0.022 * k));
      this.under[i].put(
        a.x * 0.36 + b.x * 0.64,
        a.z * 0.36 + b.z * 0.64,
        Math.atan2(b.x - a.x, b.z - a.z),
        0.46 * k * (1 + up),
        0.25 * k * (1 + 2 * up),
        0.62 * Math.exp(-up / 0.09),
      );
    });
    this.under[2].put(hip.x, hip.z, 0, 1.5 * k, 1.5 * k, 0.26 * Math.exp(-Math.max(0, hip.y - k) / 0.4));
  }
  /* on the wrist of his free hand, turned with the back of it */
  strap() {
    const s = this.left ? 'r' : 'l',
      hand = this.bone('hand_' + s),
      along = hand.p
        .clone()
        .sub(this.bone('lowerarm_' + s).p)
        .normalize(),
      back = this.solver.side[s].palm.clone().negate().applyQuaternion(hand.q);
    back.addScaledVector(along, -back.dot(along)).normalize();
    this.watch.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(along, back), along, back));
    this.watch.position
      .copy(hand.p)
      .addScaledVector(along, -0.043 * this.k)
      .addScaledVector(back, 0.0015 * this.k);
  }
  /* lets hems and cuffs swing on; dt: seconds that have passed on the court */
  swing(dt) {
    const at = n => this.bone(n).p,
      l = this.left ? 'r' : 'l',
      r = this.left ? 'l' : 'r';
    this.figure.hang.move(
      [
        at('pelvis').clone(),
        at('lowerarm_' + l)
          .clone()
          .lerp(at('upperarm_' + l), 0.45),
        at('lowerarm_' + r)
          .clone()
          .lerp(at('upperarm_' + r), 0.45),
        at('calf_' + l).clone(),
        at('calf_' + r).clone(),
      ],
      dt,
    );
  }
  bone(name) {
    return this.places[this.names.indexOf(name)];
  }
  /* where a ball lies in the hand without the racket */
  palm() {
    const s = this.left ? 'r' : 'l',
      m = this.solver.side[s],
      b = this.bone('hand_' + s);
    return b.p.clone().add(
      new Vector3()
        .addScaledVector(m.along, m.reach * 1.05)
        .addScaledVector(m.palm, 0.05 * this.k)
        .applyQuaternion(b.q),
    );
  }
  eyes() {
    const b = this.bone('head');
    return b.p.clone().add(V(0, 0.075, 0.1).multiplyScalar(this.k).applyQuaternion(b.q));
  }
}
