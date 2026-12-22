// How the player's skin and clothes take the light, and how loosely the clothes hang: hems and cuffs trail behind the body when he moves.
import { ShaderChunk, Vector3 } from 'three';

/* light goes a little way into skin and comes out redder, so its edge between light and shade is soft and warm */
const DEEP = ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
  `vec3 deep = vec3( 0.24, 0.08, 0.045 );
	reflectedLight.directDiffuse += clamp( ( dot( geometryNormal, directLight.direction ) + deep ) / ( 1.0 + deep ), 0.0, 1.0 ) * directLight.color * diffuseBRDF * ( 1.0 - F );`,
);
export function skinned(m) {
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', DEEP);
  };
  m.customProgramCacheKey = () => 'skin';
  return m;
}

/* measured on the body as it stands at rest: the arm from the shoulder down, and where cuffs, hems and collar are */
const SHAPE = {
    shirt: `vec3 a = vec3( abs( vRest.x ), vRest.yz ) - vec3( 0.212, 1.526, 0.02 );
  float cuff = dot( a, vec3( 0.657, -0.754, 0.004 ) ), hem = vRest.y - 1.006;
  float ring = length( vec2( vRest.x, ( vRest.z - 0.018 ) * 0.86 ) ) + ( 1.6 - vRest.y ) * 0.62;
  float seam = 1.0 - smoothstep( 0.0008, 0.0024, abs( cuff - 0.136 ) );
  seam = max( seam, ( 1.0 - smoothstep( 0.0008, 0.0026, abs( hem - 0.024 ) ) ) * step( cuff, 0.05 ) );
  float rib = smoothstep( 0.105, 0.102, ring );
  seam = max( seam, 1.0 - smoothstep( 0.0008, 0.0024, abs( ring - 0.104 ) ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, trim, max( rib, step( 0.1375, cuff ) * step( 0.2, abs( vRest.x ) ) ) * 0.94 );
  diffuseColor.rgb *= 1.0 - 0.3 * seam;`,
    shorts: `float hem = vRest.y - 0.62, side = abs( vRest.x );
  diffuseColor.rgb *= 1.0 - 0.34 * ( 1.0 - smoothstep( 0.0008, 0.0026, abs( hem - 0.022 ) ) );`,
  },
  /* how far each point of the cloth follows the hem or cuff it belongs to */
  HANG = {
    shirt: `float arm = dot( vec3( abs( position.x ), position.yz ) - vec3( 0.212, 1.526, 0.02 ), vec3( 0.657, -0.754, 0.004 ) );
  float low = smoothstep( 1.3, 1.0, position.y ) * step( abs( position.x ), 0.235 ), end = smoothstep( 0.02, 0.156, arm ) * step( 0.2, abs( position.x ) );
  vec3 by = hang[ 0 ] * low * low + ( position.x > 0.0 ? hang[ 1 ] : hang[ 2 ] ) * end * end;`,
    shorts: `float low = smoothstep( 0.98, 0.62, position.y );
  vec3 by = ( position.x > 0.0 ? hang[ 3 ] : hang[ 4 ] ) * low * low;`,
  };
export function clothed(m, kind, hang, trim) {
  m.onBeforeCompile = s => {
    s.uniforms.hang = { value: hang };
    s.uniforms.trim = { value: trim };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nuniform vec3 hang[ 5 ];').replace(
      '#include <skinning_vertex>',
      `#include <skinning_vertex>
{ vRest = position;
  ${HANG[kind]}
  /* it swings out and along, but never into the body */
  vec3 out1 = normalize( objectNormal );
  float in1 = min( dot( by, out1 ), 0.0 );
  transformed += by - out1 * in1 * 0.92; }`,
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nuniform vec3 trim;')
      .replace('#include <map_fragment>', `#include <map_fragment>\n{ ${SHAPE[kind]} }`);
  };
  m.customProgramCacheKey = () => 'cloth-' + kind;
  return m;
}

/* five weights on springs: the hem of the shirt, both cuffs, both legs of the shorts */
export class Hang {
  constructor(size) {
    this.k = size / 1.88;
    this.by = Array.from({ length: 5 }, () => new Vector3());
    this.at = Array.from({ length: 5 }, () => new Vector3());
    this.v = Array.from({ length: 5 }, () => new Vector3());
    this.fresh = true;
  }
  /* holds: where the five are pulled to now; dt: how much time has passed on the court */
  move(holds, dt) {
    if (this.fresh || dt <= 0 || dt > 0.2 || holds.some((h, i) => h.distanceTo(this.at[i]) > 1.2)) {
      if (this.fresh || dt > 0.2 || dt < 0 || holds.some((h, i) => h.distanceTo(this.at[i]) > 0.02))
        holds.forEach((h, i) => (this.at[i].copy(h), this.v[i].set(0, 0, 0), this.by[i].set(0, 0, 0)));
      this.fresh = false;
      return;
    }
    const steps = Math.ceil(dt / 0.004),
      d = dt / steps;
    holds.forEach((h, i) => {
      const [stiff, damp, most] = i ? (i < 3 ? [900, 34, 0.03] : [620, 27, 0.05]) : [520, 24, 0.055],
        from = (this.was ||= [])[i] || h,
        at = this.at[i],
        v = this.v[i];
      for (let n = 1; n <= steps; n++) {
        const s = n / steps,
          x = from.x + (h.x - from.x) * s,
          y = from.y + (h.y - from.y) * s,
          z = from.z + (h.z - from.z) * s;
        /* damped against the body, not against the air, plus a little drag of the air */
        const bx = (h.x - from.x) / dt,
          by = (h.y - from.y) / dt,
          bz = (h.z - from.z) / dt;
        v.x += ((x - at.x) * stiff + (bx - v.x) * damp - v.x * 1.8) * d;
        v.y += ((y - at.y) * stiff + (by - v.y) * damp - v.y * 1.8) * d;
        v.z += ((z - at.z) * stiff + (bz - v.z) * damp - v.z * 1.8) * d;
        at.addScaledVector(v, d);
      }
      const o = this.by[i].copy(at).sub(h),
        l = o.length(),
        top = most * this.k;
      if (l > 1e-5) o.multiplyScalar((top * (1 - Math.exp(-l / top))) / l);
      this.was[i] = h.clone();
    });
  }
}
