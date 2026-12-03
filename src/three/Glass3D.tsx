import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import * as THREE from 'three';
import { DRINKS, DrinkId } from '../drinks';
import { Canvas, useFrame, useThree } from './GlassCanvas';
import { glassGeometry, liquidGeometry, LiquidShape, liquidShapeFor, modelFor, PROFILES, studioScene } from './glassShapes';
import { Slosh, Spin } from './physics';

/** Shared between the drag gesture and the 3D scene, without re-rendering React on every move. */
export type GlassControl = {
  fill: number; // 0...1
  spin: Spin;
};

export function useGlassControl(fill: number): GlassControl {
  const ref = useRef<GlassControl>({ fill, spin: new Spin() });
  ref.current.fill = fill;
  return ref.current;
}

/**
 * A real 3D glass of the picked drink. The drink inside ripples, tilts and sloshes when
 * the amount changes, and the glass turns with your finger and springs back when you let go.
 */
export function Glass3D({ drink, control }: { drink: DrinkId; control: GlassControl }) {
  return (
    // Touches go to the card around the glass, not the 3D view.
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Canvas
        flat
        gl={{ antialias: true, alpha: true }}
        camera={{ fov: 24, near: 0.05, far: 50, position: [0, 0.78, 3.9] }}
        onCreated={({ camera, gl }) => {
          camera.lookAt(0, -0.03, 0);
          gl.setClearColor(0x000000, 0);
        }}
      >
        <GlassScene drink={drink} control={control} />
      </Canvas>
    </View>
  );
}

function GlassScene({ drink, control }: { drink: DrinkId; control: GlassControl }) {
  const { gl, scene } = useThree();
  const spinner = useRef<THREE.Group>(null);
  const turntable = useRef<THREE.Group>(null);
  const liquid = useRef<THREE.Mesh>(null);
  const slosh = useMemo(() => new Slosh(), [drink]); // eslint-disable-line react-hooks/exhaustive-deps
  const clock = useRef({ time: 0, sway: 0 });

  // Reflections from a soft studio, made once.
  useEffect(() => {
    try {
      const pmrem = new THREE.PMREMGenerator(gl);
      const env = pmrem.fromScene(studioScene(), 0.04).texture;
      scene.environment = env;
      pmrem.dispose();
      return () => {
        scene.environment = null;
        env.dispose();
      };
    } catch {
      // Some devices can't make the reflection map. The lights below still work.
    }
  }, [gl, scene]);

  const materials = useMemo(() => {
    const d = DRINKS[drink];
    // Clear glass: a light blue-grey tint so it reads on white, see-through, glossy.
    const glass = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#d4e0f7'),
      roughness: 0.05,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.6,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    // The drink: smooth and a little glossy, with a glow so it stays bright behind the glass.
    const drinkMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(d.color),
      emissive: new THREE.Color(d.soft),
      emissiveIntensity: 0.2,
      roughness: 0.3,
      metalness: 0,
      envMapIntensity: 0.45,
      side: THREE.DoubleSide,
    });
    return { glass, drink: drinkMaterial };
  }, [drink]);

  // The glass and how big to draw it, so it fits a 1 x 1 box in the middle.
  const built = useMemo(() => {
    const model = modelFor(drink);
    if (model) {
      const s = 1 / Math.max(model.height, 2 * model.radius * 0.95);
      return { parts: [{ geometry: model.geometry(), position: [0, 0, 0] as const }], shape: model.liquid, scale: s, height: model.height, shiftX: 0, shared: true };
    }
    const p = PROFILES[drink];
    const height = p.bottom - p.top;
    let maxR = 0;
    for (let i = 0; i <= 40; i++) maxR = Math.max(maxR, p.radius(p.top + (height * i) / 40));
    // How far the glass reaches left and right (a mug handle sticks out on the right).
    const ring = p.handle ? (p.handle[1] - p.handle[0]) * 0.34 : 0;
    const handleReach = p.handle ? p.radius((p.handle[0] + p.handle[1]) / 2) + 2 * ring - 6 + 4.5 : maxR;
    const width = maxR + handleReach;
    const s = 1 / Math.max(height, width * 0.95);
    const parts: { geometry: THREE.BufferGeometry; position: readonly [number, number, number] }[] = [
      { geometry: glassGeometry(p), position: [0, 0, 0] },
    ];
    if (p.handle) {
      // A mug handle: a ring half sunk into the side.
      const [a, b] = p.handle;
      const mid = (a + b) / 2;
      parts.push({
        geometry: new THREE.TorusGeometry(ring, 4.5, 24, 64),
        position: [p.radius(mid) + ring - 6, p.bottom - mid, 0],
      });
    }
    return { parts, shape: liquidShapeFor(p) as LiquidShape, scale: s, height: p.bottom - p.top, shiftX: (maxR - handleReach) / 2, shared: false };
  }, [drink]);

  // Free the drawn glass when you pick another drink (the downloaded model is kept for next time).
  useEffect(() => () => {
    if (!built.shared) built.parts.forEach((part) => part.geometry.dispose());
  }, [built]);
  useEffect(() => () => {
    materials.glass.dispose();
    materials.drink.dispose();
  }, [materials]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 30);
    const c = clock.current;
    c.time += dt;
    const turned = control.spin.step(dt);
    if (spinner.current) spinner.current.rotation.set(turned.pitch, turned.yaw, 0);
    // A gentle idle sway, which waits while you hold the glass.
    if (!control.spin.drag) c.sway += dt;
    if (turntable.current) turntable.current.rotation.y = -0.5 * Math.cos((Math.PI * c.sway) / 3.4);

    const state = slosh.step(control.fill, dt);
    // Turning the glass stirs the surface a little.
    const ripple = state.ripple + Math.min(turned.speed * 0.5, 2.5);
    if (liquid.current) {
      liquidGeometry(built.shape, state.level, state.tilt, ripple, c.time, liquid.current.geometry);
    }
  });

  return (
    <>
      <directionalLight position={[-2.5, 3, 2]} intensity={1.6} />
      <directionalLight position={[3, 1, 1.5]} intensity={0.5} />
      <ambientLight intensity={0.55} />
      <group ref={spinner}>
        <group scale={built.scale} position={[built.shiftX * built.scale, -0.5 * built.height * built.scale, 0]}>
          <group ref={turntable}>
            <mesh ref={liquid} material={materials.drink} renderOrder={0} frustumCulled={false}>
              <bufferGeometry />
            </mesh>
            {built.parts.map((part, i) => (
              <mesh
                key={`${drink}-${i}`}
                geometry={part.geometry}
                material={materials.glass}
                position={part.position as [number, number, number]}
                renderOrder={10}
              />
            ))}
          </group>
        </group>
      </group>
    </>
  );
}
