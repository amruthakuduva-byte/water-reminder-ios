import * as THREE from 'three';
import type { DrinkId } from '../drinks';
import { blenderGlass } from './models/blenderGlass';
import { teacup } from './models/teacup';
import { cappuccino } from './models/cappuccino';
import { carton } from './models/carton';
import { cartonCap } from './models/cartonCap';
import type { Surface } from './physics';

// The glasses, built in code by spinning an outline around the middle (like a potter's wheel),
// plus the downloaded water glass for water. The drink inside is its own mesh that
// is updated every frame, so it can ripple, tilt and slosh.

/**
 * A round glass described by its outline, in a 170 x 300 design box (y goes down, like a drawing).
 * radius(y) is the outside radius at that height.
 */
export type GlassProfile = {
  top: number; // y of the rim
  bottom: number; // y of the very bottom
  floor: number; // y where the drink sits (top of the thick base, or bottom of a bowl)
  wall: number; // glass thickness
  radius: (y: number) => number;
  handle?: [number, number]; // a mug handle on the right, from y to y
};

/** Where the drink can go, measured up from the bottom of the glass. */
export type LiquidShape = {
  floor: number; // where the drink sits
  full: number; // the highest it goes
  inner: (y: number) => number; // inside radius at a height
  squareness?: number; // 2 = round (default); 4 = a rounded square (the carton)
  turn?: number; // turn the square round the middle (radians): the carton sits diamond-wise
};

const straight = (top: number, span: number, base: number, flare: number) => (y: number) =>
  base + flare * (1 - (y - top) / span);

export const PROFILES: Record<DrinkId, GlassProfile> = {
  water: { top: 34, bottom: 272, floor: 248, wall: 3, radius: straight(34, 238, 40, 6) },
  sparkling: { top: 34, bottom: 272, floor: 248, wall: 3, radius: straight(34, 238, 40, 6) },
  milk: { top: 24, bottom: 276, floor: 254, wall: 3, radius: straight(24, 252, 40, 4) },
  // A stemmed glass, like a spritz glass.
  juice: { top: 46, bottom: 280, floor: 184, wall: 2.5, radius: stemmed },
  smoothie: { top: 46, bottom: 280, floor: 184, wall: 2.5, radius: stemmed },
  tea: {
    top: 150,
    bottom: 238,
    floor: 228,
    wall: 3,
    radius: (y) => {
      const t = (y - 150) / 88;
      return 46 + 18 * (1 - t * t);
    },
    handle: [166, 208],
  },
  coffee: { top: 116, bottom: 244, floor: 232, wall: 4.5, radius: (y) => 50 - (3 * (y - 116)) / 128, handle: [138, 214] },
};

function stemmed(y: number) {
  if (y <= 190) {
    const t = (y - 46) / 144;
    return 6 + 52 * Math.sqrt(Math.max(0, 1 - t ** 4)) * (0.9 + 0.14 * t);
  }
  if (y <= 264) return 5;
  return 5 + 38 * Math.sqrt((y - 264) / 16);
}

// MARK: - Lathe

type Point = { r: number; y: number };
type Strip = { points: Point[]; offset?: (i: number, angle: number) => number };

export const SEGMENTS = 72;

/** Builds (or refreshes) a mesh by spinning strips of points around the y axis. */
function lathe(strips: Strip[], into?: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = SEGMENTS;
  const count = strips.reduce((sum, s) => sum + s.points.length * (n + 1), 0);
  const geometry = into ?? new THREE.BufferGeometry();
  let position = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
  let normal = geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const fresh = !position || position.count !== count;
  if (fresh) {
    position = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    normal = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    position.setUsage(THREE.DynamicDrawUsage);
    normal.setUsage(THREE.DynamicDrawUsage);
  }
  const pos = position!.array as Float32Array;
  const nor = normal!.array as Float32Array;
  const indices: number[] = [];
  let v = 0;

  for (const strip of strips) {
    const pts = strip.points;
    const base = v;
    for (let i = 0; i < pts.length; i++) {
      // The outline's normal: the direction it travels, turned a quarter.
      const a = pts[Math.max(i - 1, 0)];
      const b = pts[Math.min(i + 1, pts.length - 1)];
      let nr = -(b.y - a.y);
      let ny = b.r - a.r;
      const len = Math.max(Math.hypot(nr, ny), 0.0001);
      nr /= len;
      ny /= len;
      for (let j = 0; j <= n; j++) {
        const angle = (j / n) * Math.PI * 2;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const dy = strip.offset ? strip.offset(i, angle) : 0;
        pos[v * 3] = pts[i].r * c;
        pos[v * 3 + 1] = pts[i].y + dy;
        pos[v * 3 + 2] = pts[i].r * s;
        nor[v * 3] = nr * c;
        nor[v * 3 + 1] = ny;
        nor[v * 3 + 2] = nr * s;
        v++;
      }
    }
    if (fresh) {
      const row = n + 1;
      for (let i = 0; i < pts.length - 1; i++) {
        for (let j = 0; j < n; j++) {
          const p = base + i * row + j;
          const q = p + row;
          indices.push(p, p + 1, q, p + 1, q + 1, q);
        }
      }
    }
  }
  if (fresh) {
    geometry.setAttribute('position', position!);
    geometry.setAttribute('normal', normal!);
    geometry.setIndex(indices);
  } else {
    position!.needsUpdate = true;
    normal!.needsUpdate = true;
  }
  geometry.computeBoundingSphere();
  return geometry;
}

const range = (count: number, f: (t: number, i: number) => Point) =>
  Array.from({ length: count + 1 }, (_, i) => f(i / count, i));

/** The glass itself: outside, underneath, the floor, the inside wall and a rounded rim. */
export function glassGeometry(p: GlassProfile) {
  const y = (v: number) => p.bottom - v; // flip: up is positive
  const r = (v: number) => p.radius(v);
  const inner = (v: number) => Math.max(r(v) - p.wall, 0.5);
  const steps = 60;
  const outer = range(steps, (t) => ({ r: r(p.top + (p.bottom - p.top) * t), y: y(p.top + (p.bottom - p.top) * t) }));
  const under = range(12, (t) => ({ r: r(p.bottom) * (1 - t), y: y(p.bottom) }));
  const floor = range(12, (t) => ({ r: inner(p.floor) * t, y: y(p.floor) }));
  const wall = range(steps, (t) => {
    const v = p.floor - (p.floor - p.top) * t;
    return { r: inner(v), y: y(v) };
  });
  const rimIn = inner(p.top);
  const rimOut = r(p.top);
  const mid = (rimIn + rimOut) / 2;
  const half = (rimOut - rimIn) / 2;
  const rim = range(10, (t) => {
    const a = Math.PI - Math.PI * t;
    return { r: mid + half * Math.cos(a), y: y(p.top) + half * Math.sin(a) };
  });
  return lathe([{ points: outer }, { points: under }, { points: floor }, { points: wall }, { points: rim }]);
}

export function liquidShapeFor(p: GlassProfile): LiquidShape {
  return {
    floor: p.bottom - p.floor,
    full: p.bottom - (p.top + 6), // just under the rim
    inner: (y) => Math.max(p.radius(p.bottom - y) - p.wall - 0.6, 0.5),
  };
}

/**
 * How high the drink stands when the glass is `fill` full (0...1), by volume, not height:
 * a glass that's wider at the top fills more slowly near the rim, like a real one.
 */
const heightTables = new WeakMap<LiquidShape, Float32Array>();
function heightFor(shape: LiquidShape, fill: number) {
  let table = heightTables.get(shape);
  if (!table) {
    // Volume of each thin slice, added up from the floor to the "full" line.
    const n = 200;
    const dy = (shape.full - shape.floor) / n;
    const volume = new Float32Array(n + 1);
    for (let i = 1; i <= n; i++) {
      const r = shape.inner(shape.floor + (i - 0.5) * dy);
      volume[i] = volume[i - 1] + r * r * dy;
    }
    for (let i = 0; i <= n; i++) volume[i] /= volume[n];
    table = volume;
    heightTables.set(shape, table);
  }
  const n = table.length - 1;
  const span = shape.full - shape.floor;
  if (fill >= 1) return shape.full + (fill - 1) * span; // a slosh above the line
  let lo = 0;
  let hi = n;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (table[mid] < fill) lo = mid;
    else hi = mid;
  }
  const t = (fill - table[lo]) / Math.max(table[hi] - table[lo], 1e-6);
  return shape.floor + ((lo + t) / n) * span;
}

/** How many rings the drink's top has, from the middle out (more = smoother waves). */
const TOP_RINGS = 16;
/** Vertices in the top of the drink (they come first in the mesh). */
export const TOP_VERTICES = (TOP_RINGS + 1) * (SEGMENTS + 1);

/**
 * The drink: a top that follows the physics (level with the ground, sloshing, ripples,
 * and a soft meniscus where it climbs the glass), a side that follows the glass down,
 * and a bottom. Call again every frame with the same geometry to move it.
 */
export function liquidGeometry(shape: LiquidShape, surface: Surface, into?: THREE.BufferGeometry) {
  const topY = heightFor(shape, Math.max(surface.level, 0.02));
  const floorY = shape.floor + 0.3;
  const rTop = shape.inner(topY);
  const { slopeX, slopeZ, ring, ringAge, swirl, swirlAngle, time } = surface;

  // Meniscus: water creeps a little way up the glass at the edge.
  const flat = !!shape.squareness && shape.squareness > 2; // a square container: keep the top flat
  const meniscusHeight = flat ? 0 : rTop * 0.045;
  const meniscusWidth = rTop * 0.06;

  /** Height of the surface above `topY` at a point (x, z) inside the glass. */
  const height = (x: number, z: number) => {
    const r = Math.min(Math.hypot(x, z), rTop);
    const u = r / Math.max(rTop, 0.001); // 0 middle, 1 edge
    const angle = Math.atan2(z, x);
    let h = flat ? 0 : slopeX * x + slopeZ * z; // a square container: the milk turns with it, so it never pokes out of the walls
    // Ripples running out from a pour.
    if (!flat && ring > 0.0002) h += rTop * ring * Math.sin(u * 14 - ringAge * 11) * Math.exp(-ringAge * 0.6) * (0.35 + 0.65 * u);
    // A swirl from spinning the glass, strongest at the edge.
    if (!flat) h += rTop * swirl * u * u * Math.cos(2 * (angle - swirlAngle));
    // A faint, slow shimmer so it never looks frozen.
    if (!flat) h += rTop * 0.004 * u * u * Math.sin(3 * angle + time * 1.3);
    h += meniscusHeight * Math.exp(-(rTop - r) / meniscusWidth);
    return h;
  };

  const topPoints = range(TOP_RINGS, (t) => ({ r: rTop * Math.sqrt(t), y: topY }));
  const steps = 24;
  const sidePoints = range(steps, (t) => {
    const yy = topY - (topY - floorY) * t;
    return { r: shape.inner(yy), y: yy };
  });
  const rFloor = shape.inner(floorY);
  const bottom = range(6, (t) => ({ r: rFloor * (1 - t), y: floorY }));
  const geometry = lathe(
    [
      { points: topPoints, offset: (i, angle) => height(topPoints[i].r * Math.cos(angle), topPoints[i].r * Math.sin(angle)) },
      {
        points: sidePoints,
        // The side's top edge meets the surface; lower down it fades to the glass's shape.
        offset: (i, angle) => height(rTop * Math.cos(angle), rTop * Math.sin(angle)) * Math.max(0, 1 - (i / steps) * 4),
      },
      { points: bottom },
    ],
    into,
  );

  // Proper normals for the top, from the slope of the surface, so highlights move with the waves.
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
  const nor = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const e = rTop * 0.02;
  for (let v = 0; v < TOP_VERTICES; v++) {
    const x = pos.getX(v);
    const z = pos.getZ(v);
    const dx = (height(x + e, z) - height(x - e, z)) / (2 * e);
    const dz = (height(x, z + e) - height(x, z - e)) / (2 * e);
    const len = Math.hypot(dx, 1, dz);
    nor.setXYZ(v, -dx / len, 1 / len, -dz / len);
  }
  nor.needsUpdate = true;

  // A square-ish container: stretch the round drink out into a rounded square.
  if (shape.squareness && shape.squareness > 2) {
    const n = shape.squareness;
    const turn = shape.turn ?? 0;
    for (let v = 0; v < pos.count; v++) {
      const x = pos.getX(v);
      const z = pos.getZ(v);
      const r = Math.hypot(x, z);
      if (r < 1e-6) continue;
      const f = 1 / Math.pow(Math.pow(Math.abs(x / r), n) + Math.pow(Math.abs(z / r), n), 1 / n);
      const sx = x * f;
      const sz = z * f;
      const c = Math.cos(turn);
      const sn = Math.sin(turn);
      pos.setX(v, sx * c - sz * sn);
      pos.setZ(v, sx * sn + sz * c);
    }
    pos.needsUpdate = true;
  }

  // Mark which vertices are the top (the shader makes the surface brighter and glossier).
  if (!geometry.getAttribute('aTop')) {
    const top = new Float32Array(pos.count);
    top.fill(1, 0, TOP_VERTICES);
    geometry.setAttribute('aTop', new THREE.BufferAttribute(top, 1));
  }
  return { geometry, topY, floorY };
}

// MARK: - The downloaded water glass

/** A downloaded 3D glass and the space inside it (measured from the model). */
export type ModelGlass = {
  geometry: () => THREE.BufferGeometry;
  height: number; // we scale the model to this height
  radius: number; // its widest outer radius at that height
  liquid: LiquidShape;
  edge?: number; // 0 to 1: a thin dark line along the glass edges
  frost?: number; // 0 to 1: how milky the glass is
  lift?: number; // moves the model up in the card
  solid?: { geometry: () => THREE.BufferGeometry; color: string }; // a solid coloured part (the carton cap)
  zoom?: number; // makes the model bigger in the card (default 1)
  cameraY?: number; // how high the camera sits (default 0.78)
};

let glassCache: THREE.BufferGeometry | null = null;

/** The water glass Amrutha picked in Blender: "Glass of water" by Nico (BlenderKit, royalty free; credited in Settings). 300 tall. */
export const WATER_GLASS: ModelGlass = {
  height: 300,
  radius: 137,
  geometry: () => (glassCache ??= decodeModel(blenderGlass, 300 / 1.0894)),
  liquid: (() => {
    // Inside radius up the glass (height, radius), measured from the model's water, kept just inside the wall.
    const table = [
      [32, 84], [41, 100], [55, 105], [69, 110], [96, 114], [110, 118], [138, 121], [151, 122], [179, 123], [207, 124], [275, 124], [300, 124],
    ];
    return {
      floor: 32,
      full: 293, // right up under the lip (the rim is at 300)
      inner: (y: number) => {
        const i = table.findIndex(([ty]) => ty >= y);
        if (i === -1) return table[table.length - 1][1];
        if (i === 0) return table[0][1];
        const [ay, ar] = table[i - 1];
        const [by, br] = table[i];
        return ar + ((br - ar) * (y - ay)) / (by - ay);
      },
    };
  })(),
};

let cartonCapCache: THREE.BufferGeometry | null = null;
let cartonCache: THREE.BufferGeometry | null = null;
let cappuccinoCache: THREE.BufferGeometry | null = null;
let teacupCache: THREE.BufferGeometry | null = null;

/** A clear glass teacup on a saucer (Amrutha's Cup.blend). About 224 tall at this scale. */
export const TEACUP: ModelGlass = {
  cameraY: 1.8,
  edge: 1,
  frost: 1,
  lift: 0.1,
  height: 195,
  radius: 235, // the saucer (a bit less, so the cup fills the card)
  geometry: () => (teacupCache ??= decodeModel(teacup, 157.5)),
  liquid: (() => {
    // Inside radius up the bowl (height, radius), a little inside the glass wall.
    const table = [
      [49, 50], [53, 80], [88, 133], [155, 161], [195, 168],
    ];
    return {
      floor: 49,
      full: 180, // just under the rim (the rim is at 195)
      inner: (y: number) => {
        const i = table.findIndex(([ty]) => ty >= y);
        if (i === -1) return table[table.length - 1][1];
        if (i === 0) return table[0][1];
        const [ay, ar] = table[i - 1];
        const [by, br] = table[i];
        return ar + ((br - ar) * (y - ay)) / (by - ay);
      },
    };
  })(),
};

/** The glass cappuccino cup (cup shape from the downloaded "Cup of coffee", glass saucer): space inside measured from the model. */
export const COFFEE_CUP: ModelGlass = {
  cameraY: 1.5,
  edge: 1,
  frost: 0.8,
  lift: 0.08,
  height: 196,
  radius: 175,
  geometry: () => (cappuccinoCache ??= decodeModel(cappuccino, 100)),
  liquid: (() => {
    const table = [
      [44, 50], [50, 88], [64, 100], [196, 102],
    ];
    return {
      floor: 44,
      full: 170, // just under the rim (the rim is at 196)
      inner: (y: number) => {
        const i = table.findIndex(([ty]) => ty >= y);
        if (i === -1) return table[table.length - 1][1];
        if (i === 0) return table[0][1];
        const [ay, ar] = table[i - 1];
        const [by, br] = table[i];
        return ar + ((br - ar) * (y - ay)) / (by - ay);
      },
    };
  })(),
};

/** The clear milk carton bottle: a rounded-square body with a gable top and a cap. */
export const MILK_CARTON: ModelGlass = {
  cameraY: 1.2,
  zoom: 1.25,
  lift: 0.12,
  edge: 1,
  frost: 0.9,
  height: 372,
  radius: 85,
  geometry: () => (cartonCache ??= decodeModel(carton, 172)),
  solid: { geometry: () => (cartonCapCache ??= decodeModel(cartonCap, 172)), color: '#2F6FE0' },
  liquid: {
    floor: 8,
    full: 276, // up to the base of the gable top (the roof starts at about 282)
    inner: () => 54, // the carton is a square standing on its corner, about 60 from the middle to each face
    squareness: 6,
    turn: Math.PI / 4 + 0.07,
  },
};

export function modelFor(drink: DrinkId): ModelGlass | null {
  if (drink === 'water' || drink === 'sparkling') return WATER_GLASS;
  if (drink === 'tea') return TEACUP;
  if (drink === 'coffee') return COFFEE_CUP;
  if (drink === 'milk') return MILK_CARTON;
  return null;
}

export function decodeModel(m: { min: number[]; max: number[]; index32: boolean; positions: string; normals: string; indices: string }, scale: number) {
  const q = new Uint16Array(base64ToBytes(m.positions).buffer);
  const nq = new Int8Array(base64ToBytes(m.normals).buffer);
  const idxBytes = base64ToBytes(m.indices).buffer;
  const index = m.index32 ? new Uint32Array(idxBytes) : new Uint16Array(idxBytes);
  // (The decoded buffers are padded to 4 bytes, so round down to whole vertices and triangles.)
  const count = Math.floor(q.length / 3);
  const indexCount = Math.floor(index.length / 3) * 3;
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) {
      pos[i * 3 + k] = (m.min[k] + (q[i * 3 + k] / 65535) * (m.max[k] - m.min[k])) * scale;
      nor[i * 3 + k] = nq[i * 3 + k] / 127;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(new THREE.BufferAttribute(index.slice(0, indexCount), 1));
  g.computeBoundingSphere();
  return g;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function base64ToBytes(text: string) {
  const lookup = new Uint8Array(128);
  for (let i = 0; i < B64.length; i++) lookup[B64.charCodeAt(i)] = i;
  let len = (text.length * 3) / 4;
  if (text.endsWith('==')) len -= 2;
  else if (text.endsWith('=')) len -= 1;
  // A fresh, aligned buffer so it can be read as 16/32-bit numbers.
  const out = new Uint8Array(Math.ceil(len / 4) * 4);
  let o = 0;
  for (let i = 0; i < text.length; i += 4) {
    const a = lookup[text.charCodeAt(i)];
    const b = lookup[text.charCodeAt(i + 1)];
    const c = lookup[text.charCodeAt(i + 2)];
    const d = lookup[text.charCodeAt(i + 3)];
    out[o++] = (a << 2) | (b >> 4);
    if (o < len) out[o++] = ((b & 15) << 4) | (c >> 2);
    if (o < len) out[o++] = ((c & 3) << 6) | d;
  }
  return out.slice(0, Math.ceil(len / 4) * 4);
}
