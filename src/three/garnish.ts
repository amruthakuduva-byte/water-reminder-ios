import * as THREE from 'three';
import { decodeModel } from './glassShapes';
import { teaBagSack, teaBagSeeds, teaBagString, teaBagTag } from './models/teabag';

// Little extras that sit on a glass, built from code (no model files):
// - an orange slice on the rim of the juice glass
// - a tea bag hanging in the cup with its string and tag over the rim
// Each returns a group in the glass's own units (y up from the bottom of the glass).

const phong = (extra: THREE.MeshPhongMaterialParameters = {}) =>
  new THREE.MeshPhongMaterial({ shininess: 60, specular: '#ffffff', side: THREE.DoubleSide, transparent: true, opacity: 1, ...extra });

/** A cheap seeded random number, so the slice looks the same every time. */
function rand(i: number) {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * An orange wheel standing up on the rim, with a slit the rim slides into.
 * `rimRadius` is how far the rim is from the middle of the glass, `rimY` its height.
 */
export function makeOrangeSlice(rimRadius: number, rimY: number, size = 31): THREE.Group {
  const R = size;
  const T = 7; // thickness
  const RINGS = 16;
  const SECTORS = 108;
  const SEGMENTS = 9;
  const slitHalf = 3.2;
  const slitTop = -0.5 * R; // the rim sits at the top of the slit

  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();

  const cellColor = (rr: number, a: number, id: number) => {
    // rr = 0..1 from the middle out, a = angle in radians
    if (rr > 0.94) return c.set('#F5841A');
    if (rr > 0.885) return c.set('#FFF0C8'); // pith
    if (rr < 0.07) return c.set('#FFF3D2'); // the core
    // Segments with thin pale walls between them.
    const w = (a / (Math.PI * 2)) * SEGMENTS;
    const f = Math.abs(w - Math.round(w)); // 0 at a wall
    const wall = 0.045 + 0.05 * rr;
    if (f < wall) return c.set('#FFE7B0');
    // The juicy pulp: a little lighter near the rind, with tiny differences from cell to cell.
    const base = new THREE.Color('#FF9A1F').lerp(new THREE.Color('#FFB840'), rr * 0.8);
    const k = 0.94 + 0.12 * rand(id);
    return c.copy(base).multiplyScalar(k);
  };

  const quad = (p: THREE.Vector3[], n: THREE.Vector3, color: THREE.Color) => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(p[i].x, p[i].y, p[i].z);
      nor.push(n.x, n.y, n.z);
      col.push(color.r, color.g, color.b);
    }
  };

  const at = (rr: number, a: number, z: number) => new THREE.Vector3(Math.cos(a) * rr * R, Math.sin(a) * rr * R, z);

  for (let i = 0; i < RINGS; i++) {
    const r0 = i / RINGS;
    const r1 = (i + 1) / RINGS;
    for (let j = 0; j < SECTORS; j++) {
      const a0 = (j / SECTORS) * Math.PI * 2;
      const a1 = ((j + 1) / SECTORS) * Math.PI * 2;
      const mid = at((r0 + r1) / 2, (a0 + a1) / 2, 0);
      if (Math.abs(mid.x) < slitHalf && mid.y < slitTop) continue; // the slit
      const color = cellColor((r0 + r1) / 2, (a0 + a1) / 2, i * SECTORS + j).clone();
      quad([at(r0, a0, T / 2), at(r1, a0, T / 2), at(r1, a1, T / 2), at(r0, a1, T / 2)], new THREE.Vector3(0, 0, 1), color);
      quad([at(r0, a1, -T / 2), at(r1, a1, -T / 2), at(r1, a0, -T / 2), at(r0, a0, -T / 2)], new THREE.Vector3(0, 0, -1), color);
    }
  }
  // The rind all the way round the edge.
  const rind = new THREE.Color('#F0780F');
  for (let j = 0; j < SECTORS; j++) {
    const a0 = (j / SECTORS) * Math.PI * 2;
    const a1 = ((j + 1) / SECTORS) * Math.PI * 2;
    const mid = at(1, (a0 + a1) / 2, 0);
    if (Math.abs(mid.x) < slitHalf && mid.y < slitTop) continue;
    const n = new THREE.Vector3(Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2), 0);
    quad([at(1, a0, -T / 2), at(1, a1, -T / 2), at(1, a1, T / 2), at(1, a0, T / 2)], n, rind);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(geometry, phong({ vertexColors: true, shininess: 80 }));

  const group = new THREE.Group();
  group.add(mesh);
  // The rim sits in the slit: the slice is centred over the rim, half a radius above it.
  group.position.set(rimRadius, rimY - slitTop, 0);
  group.rotation.z = -0.12; // leans out a little
  return group;
}

/** The tea bag, with a way to sink it into the tea as the cup fills. */
export type TeaBag = { inside: THREE.Group; outside: THREE.Group; setLevel: (topY: number) => void };

/**
 * The tea bag from the user's Blender "Cup of tea", exactly as it is there: the bag with its tea leaves,
 * the string over the rim and the paper tag. The bag hangs in the tea, just under the surface, wherever the
 * tea comes up to (see setLevel), and is tinted golden like it is when you look at it through the tea.
 */
export function makeTeaBag(): TeaBag {
  const BAG_TOP = 188; // where the bag's top sits in the model (the tea surface was at 190)
  const FLOOR = 52; // the bag never goes lower than this (the cup's floor is at 49)
  const BAG_BOTTOM = 57; // the lowest point of the bag in the model

  const inside = new THREE.Group();
  const leaves = new THREE.Mesh(decodeModel(teaBagSeeds, 1), phong({ color: '#D9992E', emissive: '#6A4210', shininess: 25, depthTest: false, depthWrite: false }));
  leaves.renderOrder = 5;
  leaves.frustumCulled = false;
  const sack = new THREE.Mesh(decodeModel(teaBagSack, 1), phong({ color: '#F6D79A', emissive: '#6E5530', shininess: 20, specular: '#555555', opacity: 0.82, depthTest: false, depthWrite: false }));
  sack.renderOrder = 6;
  sack.frustumCulled = false;
  inside.add(leaves, sack);

  // The string and the tag.
  const outside = new THREE.Group();
  const stringGeometry = decodeModel(teaBagString, 1);
  const stringPos = stringGeometry.getAttribute('position') as THREE.BufferAttribute;
  const stringStart = Float32Array.from(stringPos.array as Float32Array);
  const string = new THREE.Mesh(stringGeometry, phong({ color: '#EADFCB', emissive: '#2A2620', shininess: 20 }));
  const tag = new THREE.Mesh(decodeModel(teaBagTag, 1), phong({ color: '#FBF9F4', emissive: '#2E2C28', shininess: 25, specular: '#666666' }));
  string.renderOrder = 20;
  tag.renderOrder = 20;
  string.frustumCulled = false;
  outside.add(string, tag);

  let lastTop = NaN;
  const setLevel = (topY: number) => {
    if (Math.abs(topY - lastTop) < 1) return;
    lastTop = topY;
    // Sink the bag with the tea, but not through the floor of the cup.
    const offset = Math.max(topY - BAG_TOP, FLOOR - BAG_BOTTOM);
    inside.position.y = offset;
    // The string stays hooked to the bag: the part near the bag moves with it, the part over the rim stays.
    for (let k = 0; k < stringPos.count; k++) {
      const y = stringStart[k * 3 + 1];
      const w = THREE.MathUtils.clamp((232 - y) / 46, 0, 1);
      stringPos.setY(k, y + offset * w);
    }
    stringPos.needsUpdate = true;
  };
  setLevel(BAG_TOP + 2);
  return { inside, outside, setLevel };
}

export function disposeGroup(group: THREE.Object3D) {
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(m)) m.forEach((x) => x.dispose());
    else m?.dispose();
  });
}
