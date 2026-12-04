import * as THREE from 'three';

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

/** A pillow-shaped paper tea bag (a front and a back that meet at the seam). */
function teaBagBody(w: number, h: number, depth: number) {
  const SX = 14;
  const SY = 18;
  const geo = (side: 1 | -1) => {
    const g = new THREE.PlaneGeometry(w, h, SX, SY);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(p.count * 3);
    const paper = new THREE.Color('#FFF6E0');
    const stained = new THREE.Color('#F0B15A');
    const seam = new THREE.Color('#E9D8B0');
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const u = (p.getX(i) / w) * 2; // -1..1
      const v = (p.getY(i) / h) * 2; // -1 (bottom) .. 1 (top)
      const edge = Math.max(0, 1 - u * u) * Math.max(0, 1 - v * v);
      let z = depth * Math.pow(edge, 0.45);
      // The folded top strip is flat.
      if (v > 0.74) z = depth * 0.18 * Math.max(0, 1 - u * u);
      p.setZ(i, side * z);
      // Paper at the top, stained with tea lower down.
      const stain = THREE.MathUtils.smoothstep(0.35 - v, 0, 1.2) * 0.55;
      c.copy(paper).lerp(stained, stain);
      if (Math.abs(v - 0.74) < 0.04) c.copy(seam);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  };
  const group = new THREE.Group();
  // Drawn over the drink without depth testing, so the bag shows through the tea instead of hiding in it.
  const material = phong({ vertexColors: true, shininess: 12, specular: '#444444', depthTest: false, opacity: 0.92 });
  const front = new THREE.Mesh(geo(1), material);
  const back = new THREE.Mesh(geo(-1), material);
  group.add(front, back);
  return group;
}

/**
 * A tea bag hanging in the cup, its string over the rim on the front left and a paper tag
 * hanging down the outside. `rimY` is the top of the cup. `radiusAt(y)` is the outside radius.
 */
export function makeTeaBag(rimY: number, rimRadius: number, outerRadiusAt: (y: number) => number): { inside: THREE.Group; outside: THREE.Group } {
  const angle = -0.62; // round the cup from the front towards the left (radians)
  // A spot on the cup: r from the middle, y up from the bottom.
  const point = (r: number, y: number) => new THREE.Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r);

  const stringMaterial = phong({ color: '#F7F2E8', shininess: 20 });

  // --- inside: the bag and the first part of the string ---
  const inside = new THREE.Group();
  const bagW = 86;
  const bagH = 104;
  const bag = teaBagBody(bagW, bagH, 15);
  const bagTop = rimY - 34;
  const bagPos = new THREE.Vector3(Math.sin(angle) * 62, bagTop - bagH / 2, Math.cos(angle) * 62);
  bag.position.copy(bagPos);
  bag.rotation.y = -0.18;
  bag.rotation.z = 0.05;
  inside.add(bag);

  const top = new THREE.Vector3(bagPos.x, bagTop + 2, bagPos.z);
  const lip = point(rimRadius - 3, rimY + 3);
  const insideCurve = new THREE.CatmullRomCurve3([top, top.clone().lerp(lip, 0.5).add(new THREE.Vector3(0, 4, 0)), lip]);
  inside.add(new THREE.Mesh(new THREE.TubeGeometry(insideCurve, 24, 2.1, 8), stringMaterial));

  // --- outside: over the rim, down the wall, and the tag ---
  const outside = new THREE.Group();
  const pts: THREE.Vector3[] = [lip, point(rimRadius + 1.5, rimY + 6), point(rimRadius + 6, rimY + 1)];
  const tagTopY = rimY - 50;
  for (let y = rimY - 8; y >= tagTopY; y -= 14) pts.push(point(outerRadiusAt(y) + 2.5, y));
  const outsideCurve = new THREE.CatmullRomCurve3(pts);
  outside.add(new THREE.Mesh(new THREE.TubeGeometry(outsideCurve, 48, 2.1, 8), stringMaterial));

  const tag = new THREE.Group();
  const tagW = 46;
  const tagH = 60;
  const paper = new THREE.Mesh(new THREE.BoxGeometry(tagW, tagH, 2), phong({ color: '#FBF7EE', shininess: 25, specular: '#666666' }));
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(tagW, 14, 2.4), phong({ color: '#3E9B5F', shininess: 40 }));
  stripe.position.y = -tagH / 2 + 9;
  const leaf = new THREE.Mesh(new THREE.CircleGeometry(5, 20), phong({ color: '#3E9B5F' }));
  leaf.position.set(0, 8, 1.3);
  leaf.scale.set(0.7, 1.15, 1);
  tag.add(paper, stripe, leaf);
  const tagBase = point(outerRadiusAt(tagTopY - tagH / 2) + 4.5, tagTopY - tagH / 2 + 4);
  tag.position.copy(tagBase);
  tag.rotation.y = angle; // faces away from the middle of the cup
  tag.rotation.x = -0.1; // follows the wall as it curves out
  outside.add(tag);

  return { inside, outside };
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
