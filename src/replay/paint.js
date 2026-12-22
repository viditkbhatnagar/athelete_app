// Surfaces painted in code: grit, plaster, railings, striped panels, windows, leaves. Nothing is downloaded.
import { CanvasTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace } from 'three';
import { seeded } from './rally.js';

export function painted(w, h, draw, { repeat, linear, soft = 8 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d', { willReadFrequently: !!linear }), w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = linear ? NoColorSpace : SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(...repeat);
  }
  t.anisotropy = soft;
  return t;
}
/* turns light and dark in a picture into bumps, wrapping round at the edges */
export function bumps(w, h, draw, strength, { flat, ...o } = {}) {
  return painted(
    w,
    h,
    c => {
      draw(c, w, h);
      const p = c.getImageData(0, 0, w, h),
        a = p.data,
        z = new Float32Array(w * h);
      for (let i = 0; i < z.length; i++) z[i] = a[i * 4] / 255;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const l = z[y * w + ((x + w - 1) % w)],
            r = z[y * w + ((x + 1) % w)],
            u = z[((y + h - 1) % h) * w + x],
            d = z[((y + 1) % h) * w + x],
            nx = (l - r) * strength,
            ny = (d - u) * strength,
            n = Math.hypot(nx, ny, 1),
            i = (y * w + x) * 4;
          a[i] = 127.5 + (nx / n) * 127.5;
          a[i + 1] = 127.5 + (ny / n) * 127.5;
          a[i + 2] = 127.5 + (1 / n) * 127.5;
          a[i + 3] = 255;
        }
      c.putImageData(p, 0, 0);
    },
    { linear: true, repeat: flat ? undefined : [1, 1], ...o },
  );
}
const speckle = (rnd, n, size, alpha) => (c, w, h) => {
  c.fillStyle = '#808080';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const v = Math.floor(rnd() * 255),
      s = size * (0.6 + rnd());
    c.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    c.fillRect(rnd() * w, rnd() * h, s, s);
  }
};
/* the sandy paint of a hard court */
export const grit = small => bumps(small ? 256 : 512, small ? 256 : 512, speckle(seeded('grit'), small ? 9000 : 36000, 1.7, 0.55), 0.85);
export const weave = () =>
  bumps(
    128,
    128,
    (c, w, h) => {
      for (let y = 0; y < h; y += 4)
        for (let x = 0; x < w; x += 4) {
          const v = (x / 4 + y / 4) % 2 ? 150 : 95;
          c.fillStyle = `rgb(${v},${v},${v})`;
          c.fillRect(x, y, 4, 4);
          c.fillStyle = 'rgba(0,0,0,.25)';
          c.fillRect(x + 3, y, 1, 4);
          c.fillRect(x, y + 3, 4, 1);
        }
    },
    1.1,
    { repeat: [26, 26] },
  );

/* marks on a hard court, four kinds: the scrape of a shoe, the print of a ball, a smudge, a film of dust */
export const scuffs = () =>
  painted(512, 512, (c, w) => {
    const rnd = seeded('scuffs'),
      h = w / 2,
      /* a soft patch made of many faint ones */
      cloud = (x, y, rx, ry, a, n) => {
        for (let i = 0; i < n; i++) {
          const t = rnd() * 6.283,
            d = rnd() ** 0.8,
            r = Math.min(rx, ry) * (0.12 + rnd() * 0.4) * (1.1 - d * 0.6),
            px = x + Math.cos(t) * d * (rx - r),
            py = y + Math.sin(t) * d * (ry - r),
            s = c.createRadialGradient(px, py, 0, px, py, r);
          s.addColorStop(0, `rgba(232,229,220,${a * (0.4 + rnd() * 0.6)})`);
          s.addColorStop(1, 'rgba(232,229,220,0)');
          c.fillStyle = s;
          c.fillRect(px - r, py - r, r * 2, r * 2);
        }
      };
    c.clearRect(0, 0, w, w);
    for (let i = 0; i < 7; i++) {
      const y = h * (0.32 + rnd() * 0.36),
        x = h * (0.08 + rnd() * 0.25),
        l = h * (0.35 + rnd() * 0.3);
      for (let k = 0; k < 300; k++) {
        const s = rnd();
        c.fillStyle = `rgba(236,232,224,${0.2 * (1 - Math.abs(s - 0.4))})`;
        c.fillRect(x + s * l, y + (rnd() - 0.5) * h * 0.05 + Math.sin(s * 3) * 5, 3 + rnd() * 8, 1);
      }
    }
    cloud(h * 1.5, h * 0.5, h * 0.34, h * 0.28, 0.13, 60);
    cloud(h * 0.5, h * 1.5, h * 0.42, h * 0.16, 0.11, 46);
    cloud(h * 1.5, h * 1.5, h * 0.48, h * 0.44, 0.035, 110);
  });

/* a balcony railing: upright bars between two rails */
export const railing = (colour, bars = 12) =>
  painted(
    256,
    128,
    (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = colour;
      c.fillRect(0, 0, w, 11);
      c.fillRect(0, h - 16, w, 8);
      for (let i = 0; i < bars; i++) c.fillRect(((i + 0.5) / bars) * w - 2.5, 0, 5, h - 8);
    },
    { repeat: [1, 1] },
  );

/* smooth noise on a grid that repeats after `rx` and `ry` cells */
function cloth2(seed, rx, ry) {
  const rnd = seeded(seed),
    g = Float32Array.from({ length: rx * ry }, () => rnd());
  return (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = x - i,
      v = y - j,
      a = u * u * (3 - 2 * u),
      b = v * v * (3 - 2 * v),
      at = (p, q) => g[(((q % ry) + ry) % ry) * rx + (((p % rx) + rx) % rx)];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}
/* the pattern of a striped coat, cut into plaster: bands that swell, thin out and fork. `twin` mirrors it left to right, as on the wall
   behind the second court */
function coat(c, w, h, { bands, seed, twin, light, ink }) {
  const n1 = cloth2(seed + 'a', 4, 16),
    n2 = cloth2(seed + 'b', 8, 32),
    p = c.createImageData(w, h),
    A = light.match(/\w\w/g).map(x => parseInt(x, 16)),
    B = ink.match(/\w\w/g).map(x => parseInt(x, 16));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = twin ? Math.abs((x + 0.5) / w - 0.5) * 2 : (x + 0.5) / w,
        v = y / h,
        warp =
          (n1(u * 2 + 0.7, v * 16) - 0.5) * (twin ? 0.95 : 1.7) +
          (n2(u * 4, v * 32) - 0.5) * (twin ? 0.7 : 0.55) +
          (twin ? 0.9 * Math.sin(u * 4.2) * 0.42 : 0.35 * Math.sin(u * 3.1 + 1)),
        band = Math.sin((v * bands + warp) * 2 * Math.PI),
        /* thinner toward the edges, and broken here and there */
        rim = twin ? 0.24 + 0.5 * u ** 4 : 0.42 * Math.abs(u * 2 - 1) ** 3,
        gap = (n2(u * 3 + 3, v * 32 + 5) - 0.5) * (twin ? 0.8 : 1.15),
        k = Math.min(1, Math.max(0, (band - rim - gap - 0.02) * 5 + 0.5)),
        i = (y * w + x) * 4,
        dirt = 0.94 + 0.12 * n2(u * 7, v * 32);
      for (let j = 0; j < 3; j++) p.data[i + j] = (A[j] * (1 - k) + B[j] * k) * dirt;
      p.data[i + 3] = 255;
    }
  c.putImageData(p, 0, 0);
}
/* 1 m wide and 4.4 m high */
export const stripes = () =>
  painted(128, 512, (c, w, h) => coat(c, w, h, { bands: 19, seed: 'stripes', light: 'd8cdbc', ink: '26231f' }), { repeat: [1, 1] });
/* 1.2 m wide and 3.5 m high */
export const tiger = () =>
  painted(256, 512, (c, w, h) => coat(c, w, h, { bands: 17, seed: 'tiger', twin: true, light: 'cdb98f', ink: '231d18' }), {
    repeat: [1, 1],
  });

/* a wall cast in the shape of long blocks, 4.8 m square: its colour and its bumps */
const blocks = draw => (c, w, h) => {
  const rnd = seeded('blocks');
  let y = 0;
  while (y < h - 4) {
    const t = Math.min(h - y, h * (rnd() < 0.35 ? 0.062 : 0.125));
    let x = -rnd() * w * 0.4;
    const from = x;
    while (x < from + w) {
      let l = w * (0.16 + rnd() * 0.34);
      if (from + w - x - l < w * 0.12) l = from + w - x;
      for (const o of [0, w]) draw(c, x + o, y, l, t, rnd);
      x += l;
    }
    y += t;
  }
};
export const wall = () =>
  painted(
    512,
    512,
    (c, w, h) => {
      c.fillStyle = '#c4b99f';
      c.fillRect(0, 0, w, h);
      blocks((c, x, y, l, t, rnd) => {
        const v = Math.round(150 + rnd() * 70);
        c.fillStyle = `rgba(${v},${v - 8},${v - 30},.13)`;
        c.fillRect(x, y, l, t);
        c.strokeStyle = 'rgba(80,68,48,.42)';
        c.lineWidth = 1.6;
        c.strokeRect(x + 0.8, y + 0.8, l, t);
      })(c, w, h);
    },
    { repeat: [1, 1] },
  );
export const wallBumps = () =>
  bumps(
    512,
    512,
    (c, w, h) => {
      speckle(seeded('render'), 9000, 5, 0.12)(c, w, h);
      blocks((c, x, y, l, t, rnd) => {
        const v = Math.round(118 + rnd() * 26);
        c.fillStyle = `rgba(${v},${v},${v},.5)`;
        c.fillRect(x, y, l, t);
        c.strokeStyle = 'rgba(20,20,20,.75)';
        c.lineWidth = 2.6;
        c.strokeRect(x + 1, y + 1, l, t);
      })(c, w, h);
    },
    2.2,
  );
/* a knee-high iron fence: crossed bars between two rails */
export const lattice = () =>
  painted(
    128,
    128,
    (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.strokeStyle = '#1d2622';
      c.lineWidth = 7;
      for (const y of [5, h * 0.3, h - 8]) (c.beginPath(), c.moveTo(0, y), c.lineTo(w, y), c.stroke());
      c.lineWidth = 5;
      for (const [a, b] of [
        [0, w],
        [w, 0],
      ])
        (c.beginPath(), c.moveTo(a, h * 0.3), c.lineTo(b, h - 8), c.stroke());
      for (const x of [2, w / 2]) (c.beginPath(), c.moveTo(x, 0), c.lineTo(x, h), c.stroke());
    },
    { repeat: [1, 1] },
  );

/* windows and balcony doors in their white frames, four kinds side by side. lit: rooms with the light on, behind their curtains */
export const panes = lit =>
  painted(1024, 256, c => {
    [2, 3, 2, 4].forEach((n, i) => {
      c.save();
      c.translate(i * 256, 0);
      c.scale(2, 2);
      c.beginPath();
      c.rect(0, 0, 128, 128);
      c.clip();
      window_(c, 128, 128, n, lit, i);
      c.restore();
    });
  });
function window_(c, w, h, panes, lit, seed) {
  const rnd = seeded('pane' + seed),
    s = c.createLinearGradient(0, 0, 0, h);
  if (lit) {
    s.addColorStop(0, '#ffffff');
    s.addColorStop(0.55, '#f1f1f1');
    s.addColorStop(1, '#b8b8b8');
  } else {
    s.addColorStop(0, '#5d6a6a');
    s.addColorStop(0.5, '#36403f');
    s.addColorStop(1, '#2a3130');
  }
  c.fillStyle = s;
  c.fillRect(0, 0, w, h);
  /* curtains */
  for (let i = 0; i < 16; i++) {
    const x = rnd() * w;
    if (x > w * 0.3 && x < w * 0.72 && rnd() < 0.75) continue;
    c.fillStyle = lit ? `rgba(120,90,60,${0.1 + rnd() * 0.18})` : `rgba(210,200,180,${0.06 + rnd() * 0.16})`;
    c.fillRect(x, 0, 4 + rnd() * 9, h);
  }
  c.strokeStyle = lit ? '#8d8a84' : '#e7e4dc';
  c.lineWidth = 9;
  c.strokeRect(0, 0, w, h);
  c.lineWidth = 6;
  for (let i = 1; i < panes; i++) (c.beginPath(), c.moveTo((i / panes) * w, 0), c.lineTo((i / panes) * w, h), c.stroke());
}

/* sprays of leaves on nothing, four to a picture */
export const leaves = tone =>
  painted(512, 512, (c, w) => {
    const rnd = seeded('leaves' + tone);
    c.clearRect(0, 0, w, w);
    for (let q = 0; q < 4; q++) {
      const ox = (q % 2) * 256 + 128,
        oy = (q >> 1) * 256 + 128;
      for (let i = 0; i < 95; i++) {
        const a = rnd() * 6.283,
          r = Math.sqrt(rnd()) * 100,
          x = ox + Math.cos(a) * r,
          y = oy + Math.sin(a) * r,
          l = 13 + rnd() * 13,
          t = rnd() * 6.283,
          b = 0.55 + 0.45 * rnd();
        c.save();
        c.translate(x, y);
        c.rotate(t);
        c.fillStyle = `hsl(${tone + rnd() * 24 - 12} ${26 + rnd() * 16}% ${Math.round(17 + 23 * b)}%)`;
        c.beginPath();
        c.moveTo(-l, 0);
        c.quadraticCurveTo(0, -l * 0.52, l, 0);
        c.quadraticCurveTo(0, l * 0.52, -l, 0);
        c.fill();
        c.strokeStyle = 'rgba(230,240,190,.18)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(-l, 0);
        c.lineTo(l, 0);
        c.stroke();
        c.restore();
      }
    }
  });
export const frond = () =>
  painted(128, 512, (c, w, h) => {
    const rnd = seeded('frond');
    c.clearRect(0, 0, w, h);
    for (let y = 14; y < h - 6; y += 6)
      for (const s of [-1, 1]) {
        const l = (w / 2 - 2) * Math.sin(Math.PI * Math.min(1, 0.12 + (y / h) * 0.95)) ** 0.6;
        c.fillStyle = `hsl(${88 + rnd() * 16} 30% ${20 + rnd() * 16}%)`;
        c.beginPath();
        c.moveTo(w / 2, y);
        c.lineTo(w / 2 + s * l, y - 24 - rnd() * 8);
        c.lineTo(w / 2, y + 6);
        c.fill();
      }
    c.fillStyle = '#7c8a4d';
    c.fillRect(w / 2 - 2, 0, 4, h);
  });
/* brick-shaped paving */
export const paving = () =>
  painted(
    256,
    256,
    (c, w, h) => {
      const rnd = seeded('paving');
      c.fillStyle = '#6f6660';
      c.fillRect(0, 0, w, h);
      for (let y = 0; y < 8; y++)
        for (let x = -1; x < 5; x++) {
          const v = rnd();
          c.fillStyle = v < 0.5 ? `hsl(12 14% ${44 + v * 14}%)` : `hsl(28 7% ${48 + v * 10}%)`;
          c.fillRect(x * 64 + (y % 2) * 32 + 1.5, y * 32 + 1.5, 61, 29);
        }
    },
    { repeat: [1, 1] },
  );
/* a tower seen from far away: `kind` 0 has curved balconies in bands, 1 has plain ones in stacks */
export const farTower = (kind, night, seed) =>
  painted(
    256,
    512,
    (c, w, h) => {
      const rnd = seeded('far' + kind + seed),
        floors = 16,
        f = h / floors;
      c.fillStyle = night ? '#2f2b2c' : kind ? '#d8cbb9' : '#dccfbd';
      c.fillRect(0, 0, w, h);
      for (let y = 0; y < floors; y++)
        for (let x = 0; x < 8; x++) {
          const on = night && rnd() < 0.34,
            k = rnd();
          c.fillStyle = on
            ? `hsl(${k < 0.7 ? 34 + k * 14 : 205} ${k < 0.7 ? 85 : 30}% ${62 + rnd() * 22}%)`
            : night
              ? '#1a1c22'
              : `hsl(190 8% ${36 + k * 16}%)`;
          c.fillRect((x + 0.24) * (w / 8), y * f + f * 0.3, (w / 8) * 0.52, f * 0.52);
        }
      for (let y = 0; y <= floors; y++)
        for (let x = 0; x < (kind ? 4 : 5); x++) {
          const bw = w / (kind ? 4 : 5);
          if (kind && x % 2) continue;
          const ox = kind ? x * bw + bw * 0.1 : x * bw + ((y % 2) * bw) / 2 - bw * 0.2;
          c.fillStyle = night ? '#4b4541' : '#eee4d6';
          c.fillRect(ox, y * f - 4, bw * 0.86, 7);
          c.fillStyle = night ? 'rgba(20,20,24,.5)' : 'rgba(90,84,78,.34)';
          c.fillRect(ox, y * f - f * 0.32, bw * 0.86, f * 0.24);
        }
      if (!kind) {
        c.fillStyle = night ? '#57504a' : '#e9dfce';
        c.fillRect(w * 0.47, 0, w * 0.06, h);
      }
    },
    { repeat: [1, 1] },
  );
/* a row of low houses, five floors with long balconies */
export const villa = night =>
  painted(
    512,
    512,
    (c, w, h) => {
      const rnd = seeded('villa'),
        f = h / 5.2;
      c.fillStyle = night ? '#2c2828' : '#d6c9b7';
      c.fillRect(0, 0, w, h);
      for (let y = 0; y < 5; y++) {
        const top = h - (y + 1) * f;
        for (let x = 0; x < 5; x++) {
          const l = (x + 0.12) * (w / 5),
            b = (w / 5) * 0.76,
            on = night && rnd() < 0.42;
          c.fillStyle = night ? '#1a191c' : '#a4978a';
          c.fillRect(l, top + f * 0.1, b, f * 0.8);
          c.fillStyle = on ? `hsl(${32 + rnd() * 12} 85% ${58 + rnd() * 22}%)` : night ? '#101216' : '#4c5250';
          c.fillRect(l + b * 0.2, top + f * 0.28, b * 0.5, f * 0.56);
          c.fillStyle = night ? 'rgba(80,72,66,.75)' : 'rgba(226,217,203,.85)';
          for (let i = 0; i < 14; i++) c.fillRect(l + (b * i) / 14, top + f * 0.62, 2.4, f * 0.3);
          c.fillRect(l, top + f * 0.6, b, 4);
        }
        c.fillStyle = night ? '#3a3533' : '#e6dccd';
        c.fillRect(0, top + f * 0.92, w, f * 0.1);
      }
      c.fillStyle = night ? '#252223' : '#bfb2a1';
      c.fillRect(0, 0, w, h - 5 * f + f * 0.08);
    },
    { repeat: [1, 1] },
  );
/* bare runners and leaves on a wall */
export const vines = () =>
  painted(
    1024,
    512,
    (c, w, h) => {
      const rnd = seeded('vines');
      c.clearRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) {
        let x = rnd() * w,
          y = 0,
          a = Math.PI / 2;
        const long = h * (0.35 + rnd() * 0.7);
        c.strokeStyle = `hsl(${40 + rnd() * 40} 18% ${20 + rnd() * 16}%)`;
        c.lineWidth = 1.6 + rnd() * 2;
        c.beginPath();
        c.moveTo(x, y);
        while (y < long) {
          a += (rnd() - 0.5) * 0.9;
          a = Math.min(2.7, Math.max(0.45, a));
          x += Math.cos(a) * 14;
          y += Math.sin(a) * 14;
          c.lineTo(x, y);
        }
        c.stroke();
      }
      for (let i = 0; i < 900; i++) {
        const y = h * rnd() ** 2.8,
          x = rnd() * w,
          l = 5 + rnd() * 7;
        c.save();
        c.translate(x, y);
        c.rotate(rnd() * 6.3);
        c.fillStyle = `hsl(${82 + rnd() * 26} ${22 + rnd() * 16}% ${16 + rnd() * 22}%)`;
        c.beginPath();
        c.ellipse(0, 0, l, l * 0.55, 0, 0, 6.3);
        c.fill();
        c.restore();
      }
    },
    { repeat: [1, 1] },
  );
/* a soft dark spot: what a thing takes away from the light of the sky right under it */
export const shade = () =>
  painted(64, 64, (c, w, h) => {
    const s = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    for (const [at, a] of [
      [0, 1],
      [0.25, 0.86],
      [0.5, 0.5],
      [0.75, 0.15],
      [1, 0],
    ])
      s.addColorStop(at, `rgba(0,0,0,${a})`);
    c.fillStyle = s;
    c.fillRect(0, 0, w, h);
  });
export const halo = () =>
  painted(128, 128, (c, w, h) => {
    const s = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    s.addColorStop(0, 'rgba(255,255,255,1)');
    s.addColorStop(0.12, 'rgba(255,255,255,.55)');
    s.addColorStop(0.4, 'rgba(255,255,255,.12)');
    s.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = s;
    c.fillRect(0, 0, w, h);
  });

/* age and weather over a large surface: blotches, streaks running down walls, scuffs. It is worked out from the place itself, so it
   never repeats like a tile would */
export function weather(m, { blot = 0.08, streak = 0, scale = 0.35, dirt = '' } = {}) {
  m.onBeforeCompile = s => {
    s.uniforms.wear = { value: [blot * 2, streak, scale] };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvPlace = transformed;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vPlace;
uniform float wear[3];
float hash3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
{ vec3 w = vPlace * wear[2];
  float n = noise3(w) * 0.55 + noise3(w * 2.7 + 4.0) * 0.3 + noise3(w * 7.1 + 9.0) * 0.15;
  diffuseColor.rgb *= 1.0 + (n - 0.5) * wear[0];
  if (wear[1] > 0.0) diffuseColor.rgb *= 1.0 - wear[1] * smoothstep(0.5, 0.95, noise3(vec3(vPlace.x * 2.6, vPlace.y * 0.16, vPlace.z * 2.6)));
  ${dirt} }`,
      );
  };
  m.customProgramCacheKey = () => 'weather' + dirt;
  return m;
}
