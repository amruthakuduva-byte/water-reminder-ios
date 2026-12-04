import * as THREE from 'three';

// A tiny "photo studio" painted into a cube map: a bright white room with soft light boxes.
// Glass and water reflect it, and clear drinks bend it (that's what makes them look like liquid
// and not coloured plastic). It's drawn in code, 6 x 32 x 32 pixels, so it loads instantly and
// works on every phone (no HDR files, no WebGL 2 needed).

const SIZE = 32;

function smooth(a: number, b: number, x: number) {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

/** A soft-edged box of light: how lit direction (a, b) is, for a box centred at (ca, cb). */
function box(a: number, b: number, ca: number, cb: number, ha: number, hb: number) {
  return (1 - smooth(ha * 0.7, ha, Math.abs(a - ca))) * (1 - smooth(hb * 0.7, hb, Math.abs(b - cb)));
}

/** How bright the room is in direction (x, y, z), 0...1 (linear light). */
function room(x: number, y: number, z: number) {
  const len = Math.hypot(x, y, z);
  x /= len;
  y /= len;
  z /= len;
  // Pale grey floor, white ceiling.
  let v = 0.42 + 0.48 * smooth(-0.4, 0.7, y);
  // Key light: a tall soft box up and to the left.
  if (x < -0.3) v = Math.max(v, box(z / -x, y / -x, 0.2, 0.25, 0.55, 0.8));
  // A thin strip light on the right, for the bright edge of the glass.
  if (x > 0.3) v = Math.max(v, 0.95 * box(z / x, y / x, -0.1, 0.1, 0.12, 0.9));
  // A light panel overhead.
  if (y > 0.3) v = Math.max(v, box(x / y, z / y, 0, 0, 0.6, 0.45));
  // A window behind.
  if (z < -0.3) v = Math.max(v, 0.85 * box(x / -z, y / -z, -0.15, 0.15, 0.5, 0.45));
  return Math.min(v, 1);
}

export function makeStudioEnv() {
  // Cube face directions, in WebGL's order: +x, -x, +y, -y, +z, -z.
  const faces: ((u: number, v: number) => [number, number, number])[] = [
    (u, v) => [1, -v, -u],
    (u, v) => [-1, -v, u],
    (u, v) => [u, 1, v],
    (u, v) => [u, -1, -v],
    (u, v) => [u, -v, 1],
    (u, v) => [-u, -v, -1],
  ];
  const images = faces.map((dir) => {
    const data = new Uint8Array(SIZE * SIZE * 4);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const [dx, dy, dz] = dir((2 * (x + 0.5)) / SIZE - 1, (2 * (y + 0.5)) / SIZE - 1);
        const l = room(dx, dy, dz);
        const i = (y * SIZE + x) * 4;
        // A faint cool tint, like daylight.
        data[i] = Math.round(255 * l * 0.97);
        data[i + 1] = Math.round(255 * l * 0.985);
        data[i + 2] = Math.round(255 * l);
        data[i + 3] = 255;
      }
    }
    const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
    t.needsUpdate = true;
    return t;
  });
  const cube = new THREE.CubeTexture(images as unknown as HTMLImageElement[]);
  cube.format = THREE.RGBAFormat;
  cube.generateMipmaps = false;
  cube.minFilter = THREE.LinearFilter;
  cube.magFilter = THREE.LinearFilter;
  cube.needsUpdate = true;
  return cube;
}
