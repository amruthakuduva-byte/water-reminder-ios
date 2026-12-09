import * as THREE from 'three';
import type { LiquidLook } from '../drinks';
import { latteArt } from './models/latteArt';
import { base64ToBytes } from './glassShapes';

// The drink's own look, written as a small shader so it can do what liquids do:
// - darker and richer the deeper you look into it, lighter near the top
// - see-through in the middle, more solid at the edges (where you look through more of it)
// - a glossy top and sides that mirror a small studio (see studioEnv.ts), most at low angles
// - clear drinks bend the room behind them, like real water does
// - the silvery line just under the surface you see through the side of a glass
// It's plain WebGL 1, so it runs in Expo Go, the simulator and the browser.

const vertexShader = /* glsl */ `
  attribute float aTop;
  uniform float uFloor;
  uniform float uTop;
  varying vec3 vNormal;
  varying vec3 vView;
  varying float vDepth;
  varying float vTop;
  varying vec2 vXZ;

  void main() {
    vXZ = position.xz;
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-viewPosition.xyz);
    // 0 at the bottom of the drink, 1 at the top.
    vDepth = clamp((position.y - uFloor) / max(uTop - uFloor, 0.001), 0.0, 1.0);
    vTop = aTop;
    gl_Position = projectionMatrix * viewPosition;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSurface;
  uniform float uClarity;
  uniform samplerCube uEnv;
  uniform sampler2D uArt;
  uniform float uArtOn;
  uniform float uArtR;
  varying vec2 vXZ;
  varying vec3 vNormal;
  varying vec3 vView;
  varying float vDepth;
  varying float vTop;

  void main() {
    vec3 n = normalize(vNormal);
    if (!gl_FrontFacing) n = -n;
    vec3 v = normalize(vView);
    float facing = clamp(dot(n, v), 0.0, 1.0);
    float fresnel = pow(1.0 - facing, 3.0);

    // Colour: deep at the bottom, lighter near the top, the surface a touch lighter still.
    vec3 body = mix(uDeep, uShallow, smoothstep(0.0, 1.0, vDepth));
    vec3 color = mix(body, uSurface, vTop * 0.35);
    // Latte art: the picture laid flat on the top surface.
    if (uArtOn > 0.5 && vTop > 0.5) {
      vec2 auv = vec2(vXZ.x, -vXZ.y) / (2.0 * uArtR) + 0.5;
      vec3 art = pow(texture2D(uArt, clamp(auv, 0.0, 1.0)).rgb, vec3(2.2));
      color = art * 0.92;
    }

    // Richer colour for drinks you can't see through (juice, coffee, milk), so they don't look grey.
    float luma = dot(color, vec3(0.3, 0.59, 0.11));
    color = max(mix(vec3(luma), color, 1.0 + 0.4 * (1.0 - uClarity)), 0.0);

    // Clear drinks bend the room behind them (refraction), tinted by the drink.
    vec3 bent = textureCube(uEnv, refract(-v, n, 0.75)).rgb;
    color = mix(color, color * (0.55 + 0.7 * bent), uClarity * 0.8);

    // Soft studio light (fixed to the camera, like the glass's lights).
    vec3 key = normalize(vec3(-0.45, 0.75, 0.5));
    vec3 fill = normalize(vec3(0.6, 0.35, 0.45));
    float light = 0.78 + 0.22 * max(dot(n, key), 0.0);
    color *= light;

    // Clear drinks: a little caustic glow on the bottom, light focused by the surface.
    color += uClarity * 0.14 * pow(1.0 - vDepth, 6.0) * (1.0 - vTop);

    // The thin silvery line just under the surface, seen through the side.
    float underline = smoothstep(0.965, 1.0, vDepth) * (1.0 - vTop);
    color = mix(color, vec3(1.0), underline * (0.12 + 0.25 * uClarity));

    // Mirror of the room: strong at grazing angles (fresnel), clearest on the flat top.
    vec3 room = textureCube(uEnv, reflect(-v, n)).rgb;
    // Opaque drinks (tea, juice) mirror less on the sides, and what they mirror is tinted by the drink,
    // otherwise the grey room washes the colour out.
    room = mix(room, room * (color * 1.8 + 0.1), 0.6 * (1.0 - uClarity) * (1.0 - vTop));
    float mirror = 0.04 + 0.96 * fresnel;
    mirror *= mix(mix(0.45, 1.0, uClarity), 1.0, vTop);
    color = mix(color, room, mirror * mix(0.45, 0.85, vTop));

    // Highlights: tight and bright on the top, softer on the sides.
    vec3 h1 = normalize(key + v);
    vec3 h2 = normalize(fill + v);
    float shine = mix(80.0, 260.0, vTop);
    float spec = pow(max(dot(n, h1), 0.0), shine) * mix(0.45, 1.2, vTop)
               + pow(max(dot(n, h2), 0.0), shine * 0.5) * 0.2;
    color += vec3(spec);

    // See-through in the middle, more solid at the edges. The top is no more solid than the body.
    float clear = mix(0.97, 0.38, uClarity);
    float alpha = clear + (1.0 - clear) * fresnel * 0.9;
    alpha = mix(alpha, min(1.0, clear + 0.08 + 0.3 * fresnel), vTop);
    alpha = max(alpha, min(spec, 1.0));

    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

export function makeLiquidMaterial(env: THREE.CubeTexture) {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uDeep: { value: new THREE.Color() },
      uShallow: { value: new THREE.Color() },
      uSurface: { value: new THREE.Color() },
      uClarity: { value: 0.7 },
      uArt: { value: null },
      uArtOn: { value: 0 },
      uArtR: { value: 100 },
      uEnv: { value: env },
      uFloor: { value: 0 },
      uTop: { value: 1 },
    },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: true,
  });
}

export function setLiquidLook(material: THREE.ShaderMaterial, look: LiquidLook) {
  (material.uniforms.uDeep.value as THREE.Color).set(look.deep);
  (material.uniforms.uShallow.value as THREE.Color).set(look.shallow);
  (material.uniforms.uSurface.value as THREE.Color).set(look.surface);
  material.uniforms.uClarity.value = look.clarity;
  material.uniforms.uArtOn.value = look.art ? 1 : 0;
  if (look.art && !material.uniforms.uArt.value) material.uniforms.uArt.value = makeLatteTexture();
}

let latteTexture: THREE.DataTexture | null = null;
function makeLatteTexture() {
  if (latteTexture) return latteTexture;
  const bytes = base64ToBytes(latteArt.rgb);
  latteTexture = new THREE.DataTexture(bytes, latteArt.size, latteArt.size, THREE.RGBAFormat);
  latteTexture.minFilter = THREE.LinearFilter;
  latteTexture.magFilter = THREE.LinearFilter;
  latteTexture.needsUpdate = true;
  return latteTexture;
}
