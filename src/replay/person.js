// One player on the court: takes his moment from the track and puts body and racket there.
import { Quaternion, Vector3 } from 'three';
import { Figure } from './figure.js';
import { about, Solver, torso, V } from './body.js';
import { racket } from './kit.js';

const D = Math.PI / 180,
  UP = V(0, 1, 0),
  HALF = new Quaternion(0, 1, 0, 0),
  put = (p, yaw, x, z) => V(p[0] * Math.cos(yaw) - p[2] * Math.sin(yaw) + x, p[1], -p[0] * Math.sin(yaw) - p[2] * Math.cos(yaw) + z);

export class Person {
  constructor(scene, body, { height, far = false, left = false, looks = {}, frame, grip }) {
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
    scene.add(...this.figure.meshes, this.racket);
  }
  show(on) {
    for (const m of this.figure.meshes) m.visible = on;
    this.racket.visible = on;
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
      at = put(
        p.hand.map(x => x * k),
        yaw,
        s.x + s.fix[0],
        s.z + s.fix[2],
      );
    at.y += s.fix[1];
    const q = up.clone().multiply(p.q),
      shaft = V(0, 1, 0).applyQuaternion(q),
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
        l: { wrist: free.lerp(l.wrist, p.on), q: l.q, on: p.on, grip: 0.28 + 0.62 * p.on, pole: pole(p.el) },
        feet: { r: foot(s.feet.r), l: foot(s.feet.l) },
      }),
      out = this.left ? this.twin.map(i => ({ p: places[i].p.clone(), q: places[i].q.clone() })) : places;
    if (this.left) for (const x of out) ((x.p.x *= -1), x.q.set(x.q.x, -x.q.y, -x.q.z, x.q.w));
    if (this.left) ((at.x *= -1), q.set(q.x, -q.y, -q.z, q.w));
    if (this.far) {
      for (const x of out) ((x.p.x *= -1), (x.p.z *= -1), x.q.premultiply(HALF));
      at.x *= -1;
      at.z *= -1;
      q.premultiply(HALF);
    }
    this.figure.place(out);
    this.racket.position.copy(at);
    this.racket.quaternion.copy(q);
    this.places = out;
    this.hand = at;
    return this;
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
