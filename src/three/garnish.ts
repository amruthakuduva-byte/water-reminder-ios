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
export function makeOrangeSlice(rimRadius: number, rimY: number, size = 22): THREE.Group {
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

/** The tea bag, with a way to let it hang from the surface of the tea as the cup fills. */
export type TeaBag = { inside: THREE.Group; outside: THREE.Group; setLevel: (topY: number) => void };

/**
 * The tea bag from the user's Blender "Cup of tea": the bag with its tea leaves, the string and the paper tag.
 * The bag hangs from the string with its top just under the surface of the tea, wherever the tea comes up to,
 * and the string runs from the top of the bag, pulled straight with a small sag, up to the tag.
 * It is drawn after the tea but hidden wherever the tea is in front of it, so the tea covers the part under the surface.
 * When there is little tea the bag rests on the bottom of the cup and its top shows above the tea.
 */
export function makeTeaBag(): TeaBag {
  const SIZE = 0.62; // the bag is smaller than in the model, so it can hang fully under the surface in most of the cup
  const FLOOR = 52; // the bag never goes lower than this (the cup's floor is at 49)

  const sackGeometry = decodeModel(teaBagSack, 1);
  sackGeometry.computeBoundingBox();
  const box = sackGeometry.boundingBox!;
  // The bag turns and scales about the middle of its top.
  const pivot = new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y, (box.min.z + box.max.z) / 2);
  const bagHeight = (box.max.y - box.min.y) * SIZE;

  const inside = new THREE.Group();
  inside.scale.setScalar(SIZE);
  const leaves = new THREE.Mesh(decodeModel(teaBagSeeds, 1), phong({ color: '#E2A23A', emissive: '#4A2E08', shininess: 25, depthWrite: false }));
  leaves.renderOrder = 5;
  leaves.frustumCulled = false;
  const sack = new THREE.Mesh(sackGeometry, phong({ color: '#FFFDF8', emissive: '#3A3834', shininess: 20, specular: '#555555', opacity: 0.8, depthWrite: false }));
  sack.renderOrder = 6;
  sack.frustumCulled = false;
  inside.add(leaves, sack);

  // The two ends of the string in the model: the knot in the top of the bag, and the tag.
  const modelString = decodeModel(teaBagString, 1);
  const sp = modelString.getAttribute('position') as THREE.BufferAttribute;
  let lowY = Infinity;
  let highY = -Infinity;
  for (let k = 0; k < sp.count; k++) {
    lowY = Math.min(lowY, sp.getY(k));
    highY = Math.max(highY, sp.getY(k));
  }
  const knot = new THREE.Vector3();
  const tagEnd = new THREE.Vector3();
  let nLow = 0;
  let nHigh = 0;
  for (let k = 0; k < sp.count; k++) {
    if (sp.getY(k) < lowY + 6) (knot.x += sp.getX(k), knot.y += sp.getY(k), knot.z += sp.getZ(k), nLow++);
    if (sp.getY(k) > highY - 6) (tagEnd.x += sp.getX(k), tagEnd.y += sp.getY(k), tagEnd.z += sp.getZ(k), nHigh++);
  }
  knot.divideScalar(nLow);
  tagEnd.divideScalar(nHigh);
  modelString.dispose();

  const outside = new THREE.Group();
  const stringMaterial = phong({ color: '#EADFCB', emissive: '#2A2620', shininess: 20 });
  const string = new THREE.Mesh(new THREE.BufferGeometry(), stringMaterial);
  string.renderOrder = 20;
  string.frustumCulled = false;
  const tag = new THREE.Mesh(decodeModel(teaBagTag, 1), phong({ color: '#FBF9F4', emissive: '#2E2C28', shininess: 25, specular: '#666666' }));
  tag.renderOrder = 20;
  // The tag hangs down the outside of the cup from the string, like in the Blender picture: moved down so its top is
  // just above the rim, and out so it clears the glass wall.
  const azimuth = Math.atan2(tagEnd.z, tagEnd.x);
  const tagShift = new THREE.Vector3(Math.cos(azimuth) * 42, -(tagEnd.y - 204), Math.sin(azimuth) * 42);
  tag.position.copy(tagShift);
  const hole = tagEnd.clone().add(tagShift);
  const rimTop = new THREE.Vector3(Math.cos(azimuth) * 176, 207, Math.sin(azimuth) * 176); // where the string crosses the rim
  outside.add(string, tag);

  let lastTop = NaN;
  const setLevel = (topY: number) => {
    if (Math.abs(topY - lastTop) < 1) return;
    lastTop = topY;
    // Hang the bag with its top a touch under the surface, but resting on the floor when there is little tea.
    const top = Math.max(topY - 7, FLOOR + bagHeight);
    inside.position.set(pivot.x - pivot.x * SIZE, top - pivot.y * SIZE, pivot.z - pivot.z * SIZE);
    // The string goes from the knot in the bag to the tag, pulled fairly straight with just a small sag.
    const a = new THREE.Vector3(
      pivot.x + (knot.x - pivot.x) * SIZE,
      top + (knot.y - pivot.y) * SIZE,
      pivot.z + (knot.z - pivot.z) * SIZE,
    );
    // A slack string with a soft curve: it leaves the tea, arches over the rim and comes down to the hole in the tag.
    const toRim = rimTop.clone().sub(a);
    const side = new THREE.Vector3(-toRim.z, 0, toRim.x).normalize();
    const along = (t: number, up: number, out: number) => a.clone().addScaledVector(toRim, t).add(new THREE.Vector3(0, up, 0)).addScaledVector(side, out);
    const curve = new THREE.CatmullRomCurve3(
      [a, along(0.18, 26, 5), along(0.5, 22, 7), along(0.82, 12, 3), rimTop, rimTop.clone().lerp(hole, 0.55).add(new THREE.Vector3(Math.cos(azimuth) * 6, 2, Math.sin(azimuth) * 6)), hole],
      false,
      'centripetal',
    );
    string.geometry.dispose();
    string.geometry = new THREE.TubeGeometry(curve, 64, 2.1, 8, false);
  };
  setLevel(190);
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
