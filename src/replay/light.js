// The sky and what lights the court: the real height of the sun for the hour and month, haze, dusk, and the floodlights after dark.
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  CircleGeometry,
  Color,
  DirectionalLight,
  FogExp2,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Scene,
  ShaderChunk,
  ShaderMaterial,
  SphereGeometry,
  SpotLight,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';
import { YARD } from './flight.js';
import { halo } from './paint.js';

/* more looks at the shadow map for every dot, so that soft edges come out smooth instead of grainy */
export function smoothShadows(looks) {
  ShaderChunk.shadowmap_pars_fragment = ShaderChunk.shadowmap_pars_fragment.replace(
    /shadow = \(\s*texture[\s\S]*?\) \* 0\.2;/,
    `shadow = 0.0;
    for ( int i = 0; i < ${looks}; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, ${looks}, phi ) * radius, shadowCoord.z ) );
    shadow /= ${looks}.0;`,
  );
}

const D = Math.PI / 180,
  clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  soft = (a, b, x) => {
    const s = clamp((x - a) / (b - a), 0, 1);
    return s * s * (3 - 2 * s);
  };

/* where the sun stands over the north of India, for a clock hour and a month (0 is January). x runs west, z north */
export function sunAt(hour, month) {
  const day = 30.4 * month + 15,
    tilt = 23.44 * Math.sin(((day - 81) / 365) * 2 * Math.PI) * D,
    b = ((day - 81) / 365) * 2 * Math.PI,
    drift = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b) - 20.4, // minutes the sundial is off the clock
    turn = (hour + drift / 60 - 12) * 15 * D,
    lat = 28.6 * D,
    y = Math.sin(lat) * Math.sin(tilt) + Math.cos(lat) * Math.cos(tilt) * Math.cos(turn),
    west = Math.cos(tilt) * Math.sin(turn),
    north = Math.cos(lat) * Math.sin(tilt) - Math.sin(lat) * Math.cos(tilt) * Math.cos(turn);
  return { x: west, y, z: north, high: Math.asin(y) / D };
}

/* colours of the sky by the height of the sun: straight up, half way, at the horizon, the glow round the sun, and how strong its light is */
const SKY = [
    [-16, '#090d17', '#141827', '#3d3431', '#000000', 0],
    [-9, '#101a30', '#232c44', '#5b4a47', '#2a1410', 0],
    [-5, '#23365a', '#48577a', '#a07a6a', '#8a4526', 0],
    [-1, '#4a688f', '#8395aa', '#e0a883', '#d8743a', 0.12],
    [3, '#6485ab', '#a5b3bd', '#f0c9a0', '#ffb067', 0.9],
    [9, '#7a9bbd', '#bccad2', '#efdcc3', '#ffd9a6', 2.1],
    [25, '#84a7c9', '#c6d5dd', '#ece6da', '#fff0d2', 3],
    [70, '#7fa6cc', '#c3d5e0', '#eae7de', '#fff6e4', 3.4],
  ],
  /* the same on a clear day, straight up, half way and at the horizon; the haze of winter lies over it */
  CLEAR = [
    [3, '#4f7cb0', '#93aac0', '#f3cda2'],
    [12, '#3a70b2', '#7ea6d0', '#d9ddda'],
    [70, '#3570b8', '#72a0d0', '#cfdce6'],
  ],
  /* how hazy the months are over the plains, and how much cloud they bring */
  MURK = [0.95, 0.7, 0.45, 0.5, 0.55, 0.5, 0.4, 0.35, 0.4, 0.75, 1, 1],
  CLOUD = [0.1, 0.3, 0.32, 0.22, 0.2, 0.4, 0.55, 0.55, 0.42, 0.12, 0.05, 0.08],
  WARM = [
    [-1, '#ff8a4a'],
    [4, '#ffb27a'],
    [12, '#ffd9b0'],
    [35, '#fff0dc'],
  ];
function between(rows, x) {
  let i = 0;
  while (i < rows.length - 2 && rows[i + 1][0] < x) i++;
  const a = rows[i],
    b = rows[i + 1],
    k = clamp((x - a[0]) / (b[0] - a[0]), 0, 1);
  return a.slice(1).map((v, n) => (typeof v === 'number' ? v + (b[n + 1] - v) * k : new Color(v).lerp(new Color(b[n + 1]), k)));
}

function dome(top, mid, edge, glow, sun, dark, cloud = 0) {
  return new Mesh(
    new SphereGeometry(420, 40, 24),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: true,
      uniforms: {
        top: { value: top },
        mid: { value: mid },
        edge: { value: edge },
        glow: { value: glow },
        sun: { value: sun },
        dark: { value: dark },
        cloud: { value: cloud },
      },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 d; uniform vec3 top, mid, edge, glow, sun; uniform float dark, cloud;
float cell(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float puff(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cell(i), cell(i + vec2(1, 0)), f.x), mix(cell(i + vec2(0, 1)), cell(i + vec2(1, 1)), f.x), f.y); }
void main(){ vec3 n = normalize(d); float h = clamp(n.y, 0.0, 1.0);
  vec3 c = mix(edge, mid, smoothstep(0.0, 0.27, h)); c = mix(c, top, smoothstep(0.16, 0.85, h));
  float a = max(dot(n, sun), 0.0), low = 1.0 - smoothstep(0.0, 0.5, h);
  if (cloud > 0.0 && n.y > 0.02) {
    vec2 p = n.xz / (n.y + 0.16) * vec2(1.5, 2.3) + 7.0;
    float q = puff(p) * 0.5 + puff(p * 2.1 + 3.0) * 0.26 + puff(p * 4.7 + 9.0) * 0.15 + puff(p * 11.0 + 1.0) * 0.09;
    float k = smoothstep(0.96 - cloud * 0.9, 1.16 - cloud * 0.5, q + 0.2) * smoothstep(0.03, 0.3, h);
    c = mix(c, mix(edge * 0.94, vec3(1.0, 0.985, 0.96), 0.55) * (0.86 + 0.2 * q), k * 0.8);
  }
  c += glow * (0.5 * pow(a, 7.0) * mix(1.0, low, dark) + 0.45 * pow(a, 60.0) * (1.0 - dark));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }),
  );
}

/* how many rooms round the courts have their light on after dark */
export const roomsLit = hour => (hour > 22.5 || hour < 4.5 ? 0.12 : hour < 9 ? 0.24 : hour > 21.5 ? 0.34 : 0.46);
/* two sessions with the same answer look the same: full night is one, otherwise it goes by where the sun stands */
export function lightOf(hour, month) {
  const { high, x } = sunAt(hour, month),
    air = `${MURK[month]}/${CLOUD[month]}`;
  return high < -15
    ? `night ${roomsLit(hour)} ${MURK[month]}`
    : `${Math.round(high)} ${Math.round(x * 12)} ${high < 3 ? roomsLit(hour) : ''} ${air}`;
}
/* the masts at the side fences: where each stands, and which part of the courts it lights. The middle one on either side only glows:
   its light is counted with that of its neighbours */
export const MASTS = [
  { x: 23.75, z: -7.2, to: [14.4, 0, -7.2], cd: 330, sharp: true },
  { x: 23.75, z: 7.1, to: [14.4, 0, 7.2], cd: 330, sharp: true },
  { x: -9.12, z: -7.3, to: [10.8, 0, -4.4], cd: 900 },
  { x: -9.12, z: 7.5, to: [10.8, 0, 4.4], cd: 900 },
  { x: 23.75, z: -0.2, to: [14.4, 0, -0.2] },
  { x: -9.12, z: 0.2, to: [10.8, 0, 0.2] },
];
export const MAST = 6.45; // how high the lamps hang

/* o: {hour, month, small, gl}. Puts sky, haze, sun or floodlights into the scene. Sky and sun go into `group`, whose middle is his court;
   the lamps go into `yard`, which is measured as YARD is */
export function light(scene, group, yard, { hour, month, small, gl }) {
  const sun = sunAt(hour, month),
    [top, mid, edge, glow, power] = between(SKY, sun.high),
    [warm] = between(WARM, sun.high),
    lamps = sun.high < 2.5, // the floodlights are on
    night = 1 - soft(-8, 1, sun.high),
    way = new Vector3(sun.x, Math.max(sun.y, -0.06), sun.z).normalize(),
    murk = MURK[month] ?? 0.6,
    fair = soft(1, 7, sun.high) * (1 - murk);
  between(CLEAR, sun.high).forEach((c, i) => [top, mid, edge][i].lerp(c, fair));
  const sky = dome(top, mid, edge, glow, way, night, (CLOUD[month] ?? 0.2) * soft(-6, 2, sun.high));
  group.add(sky);
  /* the haze over the city takes the colour of the horizon */
  const haze = edge.clone().lerp(mid, 0.35);
  scene.fog = new FogExp2(haze, (0.0022 + 0.0046 * murk) * (1 - 0.2 * night));

  const casters = [],
    halos = [];
  if (power > 0.02) {
    const key = new DirectionalLight(warm, power * 1.15);
    key.position.copy(way.clone().setY(Math.max(way.y, 0.16)).normalize()).multiplyScalar(26);
    key.castShadow = true;
    key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
    key.shadow.normalBias = 0.022;
    key.shadow.bias = -0.0003;
    key.shadow.radius = small ? 2.2 : 3.4;
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 5, bottom: -4, near: 1, far: 70 });
    group.add(key, key.target);
    casters.push({ light: key, sun: true, from: key.position.clone() });
  }
  if (lamps) {
    const spot = halo();
    for (const m of MASTS) {
      const h = new Sprite(
        new SpriteMaterial({
          map: spot,
          color: new Color('#dfe8ff').multiplyScalar(0.5 + 0.3 * night),
          blending: AdditiveBlending,
          transparent: true,
          depthWrite: false,
          fog: false,
        }),
      );
      h.position.set(m.x + Math.sign(m.to[0] - m.x) * 0.5, MAST, m.z);
      h.scale.setScalar(7);
      h.renderOrder = 4;
      halos.push(h);
      yard.add(h);
      if (!m.cd) continue;
      const s = new SpotLight('#f4f4f2', m.cd * (0.6 + 0.4 * night), 95, m.sharp ? 1.12 : 0.86, 0.8, 2);
      s.position.copy(h.position);
      s.target.position.set(...m.to);
      if (m.sharp || !small) {
        s.castShadow = true;
        s.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
        s.shadow.focus = m.sharp ? 0.67 : 0.62; // only the part of the cone where the players are, so that it is drawn finer
        s.shadow.normalBias = 0.02;
        s.shadow.bias = -0.0004;
        s.shadow.radius = small ? 2 : m.sharp ? 3.2 : 4.4;
        s.shadow.camera.near = 2;
        s.shadow.camera.far = 60;
        casters.push({ light: s });
      }
      yard.add(s, s.target);
    }
  }

  /* what shines on everything from all sides: this sky, the ground, the towers and the lamps, seen from the middle of the court */
  const round = new Scene(),
    gen = new PMREMGenerator(gl),
    flat = (geo, colour, x, y, z) => {
      const m = new Mesh(geo, new MeshBasicMaterial({ color: colour, side: BackSide, fog: false }));
      m.material.side = 2;
      m.position.set(x, y, z);
      round.add(m);
      return m;
    },
    lit = new Color('#ffffff').lerp(warm, 0.4).multiplyScalar(0.12 + power * 0.2);
  /* the eye soon gets used to the blue of the sky, so the shade is tinted by only half of it */
  const plain = c => c.clone().lerp(new Color().setScalar(c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722), 0.55 * (1 - night));
  round.add(dome(plain(top), plain(mid), plain(edge), glow, way, night));
  const floor = flat(
    new CircleGeometry(60, 32),
    new Color('#77736f').multiply(lamps ? new Color('#c9d2e6').multiplyScalar(0.62) : lit.clone().multiplyScalar(1.15)),
    0,
    -1.6,
    0,
  );
  floor.rotation.x = -Math.PI / 2;
  const wall = new Color('#cdbfae').multiply(
    lamps ? new Color('#8f93a8').multiplyScalar(0.3 + 0.25 * (1 - night)) : lit.clone().multiplyScalar(0.95),
  );
  for (const [w, h, d, x, z] of [
    [16, 66, 12, 3, -26],
    [36, 66, 10, 3, -39],
    [42, 52, 12, 12, 29],
    [36, 3, 1.6, 7, 17.4],
    [10, 8, 36, 36, -7],
  ])
    flat(new BoxGeometry(w, h, d), wall, x - YARD.home, h / 2 - 1.6, z);
  if (lamps)
    for (const m of MASTS)
      flat(new SphereGeometry(m.sharp ? 0.9 : 1.1, 10, 8), new Color('#eef3ff').multiplyScalar(26), m.x - YARD.home, MAST - 1.6, m.z);
  const env = gen.fromScene(round, 0.02, 0.1, 500);
  round.traverse(o => (o.geometry?.dispose(), o.material?.dispose()));
  gen.dispose();
  scene.environment = env.texture;
  scene.environmentIntensity = lamps ? 0.42 + 0.7 * (1 - night) : 1;
  return { sun, night, lamps, power, casters, halos, haze, sky, env, way };
}
