// How the player's skin and clothes take the light, and how loosely the clothes hang: hems and cuffs trail behind the body when he moves.
import { ShaderChunk, Vector3 } from 'three';

/* light goes a little way into skin and comes out redder, so its edge between light and shade is soft and warm */
const DEEP = ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
  `vec3 deep = vec3( 0.24, 0.08, 0.045 );
	reflectedLight.directDiffuse += clamp( ( dot( geometryNormal, directLight.direction ) + deep ) / ( 1.0 + deep ), 0.0, 1.0 ) * directLight.color * diffuseBRDF * ( 1.0 - F );`,
);
/* beard: how long since he shaved. It grows on the jaw, the chin and the upper lip, up to a line from the ear to the corner of the mouth */
export function skinned(m, beard = 0) {
  m.onBeforeCompile = s => {
    s.uniforms.beard = { value: beard };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', DEEP)
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nuniform float beard;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
if ( vRest.y > 1.6 && beard > 0.0 ) {
  float x = abs( vRest.x ), up = vRest.y, on = vRest.z;
  float line = 1.783 - 0.78 * ( on - 0.05 );
  float grow = smoothstep( line + 0.012, line - 0.03, up ) * smoothstep( 0.03, 0.055, on ) * smoothstep( 1.628, 1.656, up + 0.12 * on );
  grow *= 0.55 + 0.45 * max( smoothstep( 1.69, 1.672, up ), smoothstep( 0.03, 0.018, x ) );
  float lips = length( vec2( x / 0.0275, ( up - 1.699 ) / 0.0125 ) );
  grow *= smoothstep( 0.95, 1.18, lips ) * ( 1.0 - 0.75 * smoothstep( 0.012, 0.02, x ) * smoothstep( 0.031, 0.024, x ) * smoothstep( 1.69, 1.686, up ) );
  /* the hair in front of the ears */
  grow = max( grow, 1.35 * smoothstep( 0.058, 0.066, x ) * smoothstep( 0.086, 0.08, x ) * smoothstep( 0.084, 0.074, on ) * smoothstep( 0.052, 0.057, on ) * smoothstep( 1.732, 1.752, up ) * smoothstep( 1.83, 1.8, up ) );
  diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.82, 0.74, 0.76 ), smoothstep( 1.15, 0.9, lips ) );
  float hair = fract( sin( dot( floor( vRest * 1100.0 ), vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 );
  diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.36, 0.38, 0.42 ), clamp( beard * grow * ( 0.62 + 0.5 * hair ), 0.0, 0.92 ) );
}`,
      );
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
  by = hang[ 0 ] * low * low + ( position.x > 0.0 ? hang[ 1 ] : hang[ 2 ] ) * end * end;`,
    shorts: `float low = smoothstep( 0.98, 0.62, position.y );
  by = ( position.x > 0.0 ? hang[ 3 ] : hang[ 4 ] ) * low * low;`,
  };
export function clothed(m, kind, hang, trim) {
  m.onBeforeCompile = s => {
    s.uniforms.hang = { value: hang };
    s.uniforms.trim = { value: trim };
    s.uniforms.part = { value: kind === 'shirt' ? 0 : 1 }; // one shader for both, so the graphics card has less to prepare
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nuniform vec3 hang[ 5 ];\nuniform float part;')
      .replace(
        '#include <skinning_vertex>',
        `#include <skinning_vertex>
{ vRest = position;
  vec3 by;
  if ( part < 0.5 ) { ${HANG.shirt} } else { ${HANG.shorts} }
  /* it swings out and along, but never into the body */
  vec3 out1 = normalize( objectNormal );
  float in1 = min( dot( by, out1 ), 0.0 );
  transformed += by - out1 * in1 * 0.92; }`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nuniform vec3 trim;\nuniform float part;')
      .replace('#include <map_fragment>', `#include <map_fragment>\nif ( part < 0.5 ) { ${SHAPE.shirt} } else { ${SHAPE.shorts} }`);
  };
  m.customProgramCacheKey = () => 'cloth';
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
