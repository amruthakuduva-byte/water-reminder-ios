import { ExpoWebGLRenderingContext, GLView } from 'expo-gl';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import * as THREE from 'three';
import { DrinkId } from '../drinks';
import { GlassStage } from './GlassStage';
import { Spin } from './physics';

/** Shared between the drag gesture and the 3D scene, without re-rendering React on every move. */
export type GlassControl = {
  fill: number; // 0...1
  over: number; // 0...1: how hard you are pouring past the rim (0 = not at all)
  spin: Spin;
};

export function useGlassControl(fill: number): GlassControl {
  const ref = useRef<GlassControl>({ fill, over: 0, spin: new Spin() });
  ref.current.fill = fill;
  return ref.current;
}

/**
 * A real 3D glass of the picked drink. The drink inside ripples, tilts and sloshes when
 * the amount changes, and the glass turns with your finger and springs back when you let go.
 *
 * Draws with three.js straight into an expo-gl view (no extra React layer in between).
 * If the 3D view can't start, `onProblem` is called with the reason, so the card can show it.
 */
export function Glass3D({ drink, control, onProblem }: { drink: DrinkId; control: GlassControl; onProblem?: (why: string) => void }) {
  const drinkRef = useRef(drink);
  drinkRef.current = drink;
  const status = useRef({ started: false, frames: 0, stopped: false, frame: 0 });

  // Keep the first problem: it's the real reason (later ones are just knock-on effects).
  const firstProblem = useRef<string | null>(null);
  const report = (why: string) => {
    console.warn(`[Sip 3D] ${why}`);
    if (firstProblem.current) return;
    firstProblem.current = why;
    onProblem?.(why);
  };

  // Say so if the 3D view never starts or never draws, instead of leaving the card empty.
  useEffect(() => {
    const s = status.current;
    const timer = setTimeout(() => {
      if (!s.started) report("the 3D view didn't start (no GL context). Try a real iPhone: the simulator's OpenGL is unreliable.");
      else if (s.frames === 0) report('the 3D view started but drew nothing');
    }, 4000);
    return () => {
      clearTimeout(timer);
      s.stopped = true;
      cancelAnimationFrame(s.frame);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function onContextCreate(gl: ExpoWebGLRenderingContext) {
    const s = status.current;
    s.started = true;
    try {
      console.log(`[Sip 3D] started: ${gl.drawingBufferWidth}x${gl.drawingBufferHeight}, WebGL ${(gl as unknown as { supportsWebGL2?: boolean }).supportsWebGL2 === false ? '1' : '2'}`);
      const width = gl.drawingBufferWidth;
      const height = gl.drawingBufferHeight;
      // three.js wants a <canvas>; on the phone there isn't one, so give it a stand-in.
      const canvas = {
        width,
        height,
        style: {},
        clientWidth: width,
        clientHeight: height,
        addEventListener: () => {},
        removeEventListener: () => {},
        getContext: () => gl,
      } as unknown as HTMLCanvasElement;
      const renderer = new THREE.WebGLRenderer({ canvas, context: gl as unknown as WebGL2RenderingContext, antialias: false, alpha: true });
      // expo-gl doesn't return shader logs, and three.js would crash reading them.
      renderer.debug.checkShaderErrors = false;
      renderer.setPixelRatio(1);
      renderer.setSize(width, height, false);
      renderer.setClearColor(0x000000, 0);

      const stage = new GlassStage();
      stage.setSize(width, height);

      let last = Date.now();
      const draw = () => {
        if (s.stopped) {
          stage.dispose();
          renderer.dispose();
          return;
        }
        s.frame = requestAnimationFrame(draw);
        try {
          const now = Date.now();
          stage.setDrink(drinkRef.current);
          stage.update((now - last) / 1000, control.fill, control.spin, control.over);
          last = now;
          renderer.render(stage.scene, stage.camera);
          gl.endFrameEXP?.();
          s.frames++;
        } catch (error) {
          s.stopped = true;
          report(error instanceof Error ? error.message : String(error));
        }
      };
      draw();
    } catch (error) {
      report(error instanceof Error ? error.message : String(error));
    }
  }

  return (
    // Touches go to the card around the glass, not the 3D view.
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
    </View>
  );
}
