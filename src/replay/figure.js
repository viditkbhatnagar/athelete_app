// The player's body: a skinned model with 52 bones, all driven from the outside. The model comes from tools/avatar/build.py.
import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Matrix4,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Skeleton,
  SkinnedMesh,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
} from 'three';
import { clothed, Hang, skinned } from './dress.js';
import { bumps } from './paint.js';

const picture = async (url, linear) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  const map = new Texture(image);
  if (!linear) map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
};
const fetched = async url => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return r.json();
};
export async function loadBody(at = 'replay/') {
  const [head, ...maps] = await Promise.all([
      fetched(at + 'player.json'),
      ...['skin.jpg', 'eye.jpg', 'brow.webp', 'lash.webp', 'hair.webp', 'hair2.webp', 'cloth.jpg', 'shoe.jpg', 'shoe2.jpg'].map(n =>
        picture(at + n),
      ),
      picture(at + 'folds.jpg', true),
    ]),
    raw = Uint8Array.from(atob(head.data), c => c.charCodeAt(0)).buffer,
    read = (Type, [from, n]) => new Type(raw.slice(from, from + n * Type.BYTES_PER_ELEMENT));
  const shapes = {};
  for (const p of head.parts) {
    const g = new BufferGeometry(),
      q = read(Uint16Array, p.pos),
      pos = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) pos[i] = p.lo[i % 3] + q[i] * p.s;
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('normal', new BufferAttribute(read(Int8Array, p.nrm), 3, true));
    g.setAttribute('uv', new BufferAttribute(read(Uint16Array, p.uv), 2, true));
    g.setAttribute('skinIndex', new BufferAttribute(read(Uint8Array, p.bone), 4));
    g.setAttribute('skinWeight', new BufferAttribute(read(Uint8Array, p.w), 4, true));
    g.setIndex(new BufferAttribute(read(Uint16Array, p.idx), 1));
    shapes[p.n] = g;
  }
  const [skin, eye, brow, lash, hair, hair2, cloth, shoe, shoe2, folds] = maps,
    /* pores and creases, from the light and dark of the skin's own picture */
    pores = bumps(1024, 1024, (c, w, h) => (c.translate(0, h), c.scale(1, -1), c.drawImage(skin.image, 0, 0, w, h)), 1.5, {
      repeat: undefined,
      flat: true,
    });
  return {
    bones: head.bones,
    height: head.height,
    marks: head.marks,
    shapes,
    maps: { skin, eye, brow, lash, hair, hair2, cloth, shoe, shoe2, folds, pores },
  };
}

/* one person made from the body: his own colours and height, and a place for every bone */
export class Figure {
  constructor(
    body,
    {
      height = body.height,
      skin = '#c3c6b8',
      shirt = '#ecebe6',
      trim = '#ecebe6',
      shorts = '#1d2736',
      shoes = '#ffffff',
      hair = '#c8c4c0',
      cut = 'hair', // which of the two heads of hair
      pair = 'shoe', // which pair of shoes
      beard = 0, // 0 is shaved, 1 is a few days without
      brow = '#ffffff',
    } = {},
  ) {
    this.body = body;
    this.k = height / body.height;
    this.bones = body.bones.map(b => {
      const bone = new Bone();
      bone.name = b.n;
      bone.matrixAutoUpdate = false;
      return bone;
    });
    this.rest = body.bones.map(b => new Matrix4().makeTranslation(-b.a[0], -b.a[1], -b.a[2]));
    this.skeleton = new Skeleton(this.bones, this.rest);
    this.hang = new Hang(height);
    const m = body.maps,
      soft = o => new MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o }),
      whole = o => soft({ alphaTest: 0.01, side: DoubleSide, alphaToCoverage: true, ...o }), // hair, eyes and shoes share a shader
      cloth = (kind, colour, folds) =>
        clothed(
          new MeshPhysicalMaterial({
            map: m.cloth,
            normalMap: m.folds,
            normalScale: new Vector2(folds, folds),
            color: new Color(colour),
            roughness: 0.86,
            metalness: 0,
            side: DoubleSide,
            sheen: 0.35,
            sheenRoughness: 0.7,
            sheenColor: new Color(colour).lerp(new Color('#ffffff'), 0.4),
          }),
          kind,
          this.hang.by,
          new Color(trim),
        ),
      look = {
        skin: skinned(
          new MeshPhysicalMaterial({
            map: m.skin,
            normalMap: m.pores,
            normalScale: new Vector2(0.5, 0.5),
            color: new Color(skin),
            roughness: 0.54,
            metalness: 0,
            specularIntensity: 0.75,
            clearcoat: 0.16,
            clearcoatRoughness: 0.36,
          }),
          beard,
        ),
        /* a little light of their own, or the shade of the brow makes them black holes */
        eyes: whole({ map: m.eye, emissive: new Color('#1b1a18'), roughness: 0.14 }),
        brows: soft({ map: m.brow, color: new Color(brow), transparent: true, alphaTest: 0.25, depthWrite: false }),
        lashes: soft({ map: m.lash, transparent: true, alphaTest: 0.3, depthWrite: false }),
        hair: whole({ map: m[cut], color: new Color(hair), alphaTest: 0.36, roughness: 0.62 }),
        shirt: cloth('shirt', shirt, 1.7),
        shorts: cloth('shorts', shorts, 1.4),
        shoes: whole({ map: m[pair], color: new Color(shoes), roughness: 0.6 }),
      };
    this.look = look;
    this.meshes = Object.entries(body.shapes)
      .filter(([n]) => !n.startsWith('hair') || n === cut)
      .map(([name, g]) => {
        const n = name === cut ? 'hair' : name,
          mesh = new SkinnedMesh(g, look[n]);
        mesh.name = n;
        mesh.bindMode = 'detached';
        mesh.bind(this.skeleton, new Matrix4());
        mesh.frustumCulled = false;
        mesh.castShadow = !/brows|lashes|eyes/.test(n);
        mesh.receiveShadow = !/brows|lashes|eyes/.test(n);
        return mesh;
      });
  }
  /* places[i] = {p: where the bone's joint is, q: how far it has turned from the rest pose} */
  place(places) {
    const s = new Vector3(this.k, this.k, this.k);
    places.forEach((x, i) => this.bones[i].matrixWorld.compose(x.p, x.q, s));
  }
  /* where something worn on a bone belongs, given in the measure of the model at rest */
  worn(name, out) {
    const i = this.body.bones.findIndex(b => b.n === name);
    return out.multiplyMatrices(this.bones[i].matrixWorld, this.rest[i]);
  }
}
