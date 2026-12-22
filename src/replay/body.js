// Turns a few choices (where the hips, chest, hands, racket and feet are) into a turn and a place for every bone.
import { Matrix4, Quaternion, Vector3 } from 'three';

export const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
export const THUMB = [-0.95, 0.12, 0.45, 0.5]; // how the thumb closes, in radians
const UP = V(0, 1, 0),
  cross = (a, b) => V().crossVectors(a, b),
  unit = v => v.clone().normalize(),
  clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  mix = (a, b, k) => a + (b - a) * k;
export const about = (axis, angle) => new Quaternion().setFromAxisAngle(axis, angle);
/* the turn whose own up axis is `along` and whose own right axis is as close as it can be to `side` */
function frame(along, side) {
  const y = unit(along),
    x = side.clone().addScaledVector(y, -side.dot(y)).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, cross(x, y)));
}
const times = (a, b) => a.clone().multiply(b),
  back = q => q.clone().invert(),
  moved = (q, v) => v.clone().applyQuaternion(q);
/* how far q turns around an axis */
function twist(q, axis) {
  const d = q.x * axis.x + q.y * axis.y + q.z * axis.z;
  let a = 2 * Math.atan2(d, q.w);
  if (a > Math.PI) a -= 2 * Math.PI;
  if (a < -Math.PI) a += 2 * Math.PI;
  return a;
}
/* the joint between two limbs of fixed length, bent toward `pole`. Where the pole runs along the limb it says little about the way to bend,
   and `rest` takes over little by little, so an elbow swings round instead of jumping */
function bend(from, to, a, b, pole, rest) {
  const line = to.clone().sub(from),
    far = line.length() || 1e-6,
    d = clamp(far, Math.abs(a - b) + 0.02, (a + b) * 0.9992),
    dir = line.divideScalar(far),
    across = v => v.addScaledVector(dir, -v.dot(dir)),
    side = across(unit(pole));
  if (rest) {
    const s = clamp((0.6 - side.length()) / 0.5, 0, 1);
    if (s > 0) side.addScaledVector(across(unit(rest)), s * s * (3 - 2 * s) * 0.7);
  }
  side.normalize();
  const along = (a * a + d * d - b * b) / (2 * d),
    out = Math.sqrt(Math.max(0, a * a - along * along)),
    mid = from.clone().addScaledVector(dir, along).addScaledVector(side, out),
    end = from.clone().addScaledVector(dir, d);
  return { mid, end, hinge: cross(side, dir), short: far - d };
}

/* everything that depends only on the model and the person's height */
export class Solver {
  constructor(body, height) {
    const k = (this.k = height / body.height),
      B = (this.B = Object.fromEntries(
        body.bones.map((b, i) => [b.n, { i, p: b.p, a: V(...b.a).multiplyScalar(k), b: V(...b.b).multiplyScalar(k) }]),
      ));
    this.names = body.bones.map(b => b.n);
    this.parents = body.bones.map(b => b.p);
    this.a = body.bones.map(b => V(...b.a).multiplyScalar(k));
    const limb = (one, two, end) => {
      const d1 = B[two].a.clone().sub(B[one].a),
        d2 = B[end].a.clone().sub(B[two].a),
        hinge = unit(cross(d1, d2));
      return { one, two, end, l1: d1.length(), l2: d2.length(), q1: back(frame(d1, hinge)), q2: back(frame(d2, hinge)), d2: unit(d2) };
    };
    this.side = {};
    for (const s of ['l', 'r']) {
      const hand = B['hand_' + s].a,
        along = unit(B['middle_01_' + s].a.clone().sub(hand)),
        thumb = unit(B['index_01_' + s].a.clone().sub(B['pinky_01_' + s].a)),
        palm = unit(s === 'r' ? cross(thumb, along) : cross(along, thumb)),
        flat = unit(cross(palm, along));
      this.side[s] = {
        arm: limb('upperarm_' + s, 'lowerarm_' + s, 'hand_' + s),
        leg: limb('thigh_' + s, 'calf_' + s, 'foot_' + s),
        /* the hand at rest: fingers along, thumb side, palm out */
        ...{ along, palm, across: s === 'r' ? cross(along, palm) : cross(palm, along), flat },
        curl: unit(cross(along, palm)),
        reach: B['middle_01_' + s].a.distanceTo(hand),
      };
    }
    this.hip = B.pelvis.a.y;
    this.ballUp = B.ball_l.a.y;
  }
  /* The hand that holds a handle. `shaft` points from the butt to the head, `face` is the side of the strings the palm sits behind,
     `grip` turns the palm around the handle and `slant` is how diagonally the handle lies across the palm. */
  holding(s, at, shaft, face, grip, slant) {
    const m = this.side[s],
      sign = s === 'r' ? 1 : -1,
      palm = moved(about(unit(shaft), grip), unit(face)),
      across = moved(about(palm, -slant * sign), unit(shaft)),
      along = s === 'r' ? cross(palm, across) : cross(across, palm),
      q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(across, along, palm)),
      rest = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(m.across, m.along, m.palm));
    if (s === 'l') {
      // a left hand's own axes are left-handed, so its thumb side is flipped in both frames
      q.setFromRotationMatrix(new Matrix4().makeBasis(across.clone().negate(), along, palm));
      rest.setFromRotationMatrix(new Matrix4().makeBasis(m.across.clone().negate(), m.along, m.palm));
    }
    return {
      q: times(q, back(rest)),
      wrist: at
        .clone()
        .addScaledVector(along, -m.reach * 0.84)
        .addScaledVector(palm, -0.032 * this.k),
    };
  }
  /* c: {pelvis, hips, chest, look, r: {wrist, q, pole, grip}, l: {…}, feet: {r: {at, yaw, heel}, l: {…}}} */
  solve(c) {
    const { B, side } = this,
      P = new Array(this.names.length),
      Q = new Array(this.names.length),
      set = (n, p, q) => ((P[B[n].i] = p), (Q[B[n].i] = q)),
      follow = (n, q) => {
        // the joint sits where its parent carries it
        const b = B[n];
        set(n, P[b.p].clone().add(moved(Q[b.p], b.a.clone().sub(this.a[b.p]))), q);
      };
    set('pelvis', c.pelvis.clone(), c.hips);
    follow('spine_01', c.hips.clone().slerp(c.chest, 0.28));
    follow('spine_02', c.hips.clone().slerp(c.chest, 0.62));
    follow('spine_03', c.chest);
    const headQ = this.head(c, P[B.spine_03.i]);
    follow('neck_01', c.chest.clone().slerp(headQ, 0.45));
    follow('head', headQ);

    for (const s of ['r', 'l']) {
      const h = c[s],
        m = side[s],
        arm = m.arm,
        out = s === 'r' ? 1 : -1;
      follow('clavicle_' + s, c.chest.clone());
      /* the shoulder lifts and reaches with the arm */
      const socket = B[arm.one].a.clone().sub(B['clavicle_' + s].a),
        base = P[B['clavicle_' + s].i],
        first = base.clone().add(moved(c.chest, socket)),
        aim = moved(back(c.chest), unit(h.wrist.clone().sub(first))), // in the chest's own frame: he faces +z, his left is +x
        given = c.sh?.w || 0, // how much of the way the shoulder sits was recorded
        lift = mix(clamp(aim.y * 0.55 + 0.12, -0.08, 0.5), c.sh?.[s][0] ?? 0, given),
        ahead = mix(clamp(aim.z * 0.32 + aim.x * out * 0.12, -0.22, 0.42), c.sh?.[s][1] ?? 0, given),
        q = times(c.chest, times(about(V(0, 0, 1), -out * lift), about(V(0, 1, 0), out * ahead)));
      set('clavicle_' + s, base, q);
      const from = base.clone().add(moved(q, socket)),
        j = bend(from, h.wrist, arm.l1, arm.l2, h.pole, moved(c.chest, V(out * 0.6, -0.62, -0.5))),
        upper = times(frame(j.mid.clone().sub(from), j.hinge), arm.q1),
        lower = times(frame(j.end.clone().sub(j.mid), j.hinge), arm.q2),
        axis = unit(j.end.clone().sub(j.mid)),
        hand = h.q ? lower.clone().slerp(h.q, h.on ?? 1) : lower.clone();
      if (h.down) {
        /* the palm turns to the ground, by as much as a forearm can */
        const palm = moved(hand, m.palm).addScaledVector(axis, -moved(hand, m.palm).dot(axis)).normalize(),
          low = V(0, -1, 0).addScaledVector(axis, axis.y).normalize(),
          turn = Math.atan2(cross(palm, low).dot(axis), palm.dot(low));
        hand.premultiply(about(axis, clamp(turn, -1.9, 1.9) * h.down));
      }
      const spin = twist(times(hand, back(lower)), axis);
      set(arm.one, from, upper);
      set(arm.two, j.mid, times(about(axis, spin * 0.5), lower));
      set(arm.end, j.end, hand);
      this.fingers(s, h.grip ?? 0.25, hand, follow);
    }

    for (const s of ['r', 'l']) {
      const f = c.feet[s],
        m = side[s],
        leg = m.leg;
      follow(leg.one, c.hips); // only for the place of the hip joint
      const hip = P[B[leg.one].i],
        yaw = about(UP, Math.PI + f.yaw),
        toBall = B['ball_' + s].a.clone().sub(B[leg.end].a),
        ball = f.at.clone();
      ball.y += this.ballUp;
      let heel = f.heel || 0,
        q,
        ankle;
      const tip = h => {
          heel = h;
          q = times(yaw, about(V(1, 0, 0), h));
          ankle = ball.clone().sub(moved(q, toBall));
          return hip.distanceTo(ankle) < (leg.l1 + leg.l2) * 0.997;
        },
        first = heel;
      /* a leg that can't reach lifts its heel, just as far as it has to */
      if (!tip(first) && first < 1.15) {
        let lo = first,
          hi = 1.15;
        if (tip(hi)) for (let n = 0; n < 12; n++) tip((lo + hi) / 2) ? (hi = heel) : (lo = heel);
        tip(hi);
      }
      const ahead = moved(yaw, V(0, 0, 1))
        .multiplyScalar(0.75)
        .add(moved(c.hips, V(s === 'l' ? 0.22 : -0.22, 0, 1)).multiplyScalar(0.6));
      ahead.y = 0;
      if (c.knee?.w) ahead.normalize().lerp(c.knee[s], c.knee.w);
      const j = bend(hip, ankle, leg.l1, leg.l2, ahead);
      set(leg.one, hip, times(frame(j.mid.clone().sub(hip), j.hinge), leg.q1));
      set(leg.two, j.mid, times(frame(j.end.clone().sub(j.mid), j.hinge), leg.q2));
      set(leg.end, j.end, q);
      /* the toes stay on the ground while the heel comes up, and point along the foot once it is in the air */
      const toes = heel > 0 ? times(yaw, about(V(1, 0, 0), Math.max(0, heel - 0.9))) : q;
      follow('ball_' + s, toes.slerp(q, clamp(f.at.y / 0.07, 0, 0.8)));
    }
    return P.map((p, i) => ({ p, q: Q[i] }));
  }
  /* the head follows the eyes, and stays more upright than the shoulders */
  head(c, chestAt) {
    const ahead = moved(c.chest, V(0, 0, 1)),
      level = c.chest.clone().slerp(about(UP, Math.atan2(ahead.x, ahead.z)), 0.7),
      eyes = chestAt.clone().add(moved(c.chest, V(0, 0.42 * this.k, 0.06))),
      to = moved(back(level), c.look.clone().sub(eyes)),
      yaw = clamp(Math.atan2(to.x, to.z), -1.25, 1.25),
      pitch = clamp(-Math.atan2(to.y, Math.hypot(to.x, to.z)), -0.85, 0.75);
    return times(level, times(about(V(0, 1, 0), yaw), about(V(1, 0, 0), pitch)));
  }
  /* 0 is an open hand, 1 a fist around a handle */
  fingers(s, grip, hand, follow) {
    const m = this.side[s];
    for (const [f, bends, spread] of [
      ['index', [0.9, 1.2, 0.7], 0.1],
      ['middle', [1.15, 1.25, 0.7], 0.02],
      ['ring', [1.25, 1.25, 0.75], -0.05],
      ['pinky', [1.3, 1.2, 0.8], -0.12],
    ]) {
      let sum = 0;
      bends.forEach((b, k) => {
        sum += b * grip;
        follow(`${f}_0${k + 1}_${s}`, times(hand, times(about(m.palm, (s === 'r' ? -1 : 1) * spread * (1 - grip)), about(m.curl, sum))));
      });
    }
    /* the thumb swings across the palm and closes over the fingers */
    const sign = s === 'r' ? 1 : -1,
      [across, toward, one, two] = THUMB,
      root = times(about(m.along, sign * across * grip), about(m.palm, sign * toward * grip));
    [0, one, one + two].forEach((b, k) => follow(`thumb_0${k + 1}_${s}`, times(hand, times(about(m.across, -b * grip * 0.9), root))));
  }
}
/* hips or chest: turned by yaw (left is positive), leaning forward by pitch and to his right by roll */
export const torso = (yaw, pitch = 0, roll = 0) =>
  times(about(UP, Math.PI + yaw), times(about(V(1, 0, 0), pitch), about(V(0, 0, 1), roll)));
