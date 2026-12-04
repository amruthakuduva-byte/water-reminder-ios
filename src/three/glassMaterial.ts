import * as THREE from 'three';

// The glass itself, as a small shader (plain WebGL 1, so it runs everywhere):
// - almost clear in the middle, with bright edges where you look through more glass (fresnel)
// - mirrors the little studio (see studioEnv.ts), so the wavy base and rim catch crisp highlights
// - a light blue-grey tint so it still reads on a light card

const vertexShader = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-viewPosition.xyz);
    gl_Position = projectionMatrix * viewPosition;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uTint;
  uniform float uEdge;
  uniform float uFrost;
  uniform samplerCube uEnv;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec3 n = normalize(vNormal);
    if (!gl_FrontFacing) n = -n;
    vec3 v = normalize(vView);
    float facing = clamp(dot(n, v), 0.0, 1.0);
    float fresnel = pow(1.0 - facing, 2.2);

    vec3 room = textureCube(uEnv, reflect(-v, n)).rgb;
    vec3 key = normalize(vec3(-0.45, 0.75, 0.5));
    vec3 fill = normalize(vec3(0.6, 0.35, 0.45));
    float spec = pow(max(dot(n, normalize(key + v)), 0.0), 180.0) * 0.9
               + pow(max(dot(n, normalize(fill + v)), 0.0), 90.0) * 0.35;

    // Thin glass: a faint tint, bright reflections strongest at the edges.
    vec3 color = uTint * 0.75 + room * (0.1 + 0.9 * fresnel) + vec3(spec);
    float alpha = 0.1 + 0.6 * fresnel + 0.25 * length(room) * fresnel;
    alpha = clamp(alpha + spec, 0.0, 0.92);
    // Frosted glass: a milky haze you can still see through.
    // The haze is light in the middle (so the drink keeps its bright colour) and stronger at the edges,
    // and the far wall adds hardly any, otherwise the drink looks washed out and muddy.
    float haze = uFrost * (gl_FrontFacing ? 1.0 : 0.2);
    color = mix(color, vec3(0.92, 0.94, 0.97), haze * (0.2 + 0.4 * fresnel));
    alpha = max(alpha, haze * (0.07 + 0.3 * fresnel));
    // Thick glass shows a thin dark line where you look along its wall (the rim and saucer edge).
    float line = uEdge * smoothstep(0.8, 0.96, 1.0 - facing);
    color = mix(color, vec3(0.22), line * 0.8);
    alpha = mix(alpha, 0.95, line);
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

export function makeGlassMaterial(env: THREE.CubeTexture) {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { uTint: { value: new THREE.Color('#dfe8f3') }, uEdge: { value: 0 }, uFrost: { value: 0 }, uEnv: { value: env } },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}
