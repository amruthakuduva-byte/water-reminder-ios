import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { Canvas, Fill, Shader, Skia, useClock } from '@shopify/react-native-skia';
import { useDerivedValue } from 'react-native-reanimated';
import type { ChromeProps } from './LiquidChrome';

// The home water: a soft, grainy gradient grid that flows slowly. Its nine colours come from the drinks you had.
// It is only painted below the water surface, with a gently rolling edge.
// (The earlier "liquid chrome" shader is in git history, in the commit before this one.)
const SOURCE = Skia.RuntimeEffect.Make(`
uniform float2 uResolution;
uniform float uTime;
uniform float uSurface;
uniform float3 uC1;
uniform float3 uC2;
uniform float3 uC3;
uniform float3 uC4;
uniform float3 uC5;
uniform float3 uC6;
uniform float3 uC7;
uniform float3 uC8;
uniform float3 uC9;

const float speed = 2.65;
const float flow = 2.0;
const float grain = 16.0;
const float brightness = 1.0;

float gg_h00(float x) { return 2.0 * x * x * x - 3.0 * x * x + 1.0; }
float gg_h10(float x) { return x * x * x - 2.0 * x * x + x; }
float gg_h01(float x) { return 3.0 * x * x - 2.0 * x * x * x; }
float gg_h11(float x) { return x * x * x - x * x; }

float gg_hermite(float p0, float p1, float m0, float m1, float x) {
    return p0 * gg_h00(x) + m0 * gg_h10(x) + p1 * gg_h01(x) + m1 * gg_h11(x);
}

int gg_index(int x, int y) {
    int i = y * 3 + x;
    return i < 0 ? 0 : (i > 8 ? 8 : i);
}

float3 gg_pal(int i) {
    return i == 0 ? uC1
         : i == 1 ? uC2
         : i == 2 ? uC3
         : i == 3 ? uC4
         : i == 4 ? uC5
         : i == 5 ? uC6
         : i == 6 ? uC7
         : i == 7 ? uC8
         :          uC9;
}

float3 gg_grid(float2 coords0, float t) {
    float a = sin(t * 1.0) * 0.5 + 0.5;
    float b = sin(t * 1.5) * 0.5 + 0.5;
    float c = sin(t * 2.0) * 0.5 + 0.5;
    float d = sin(t * 2.5) * 0.5 + 0.5;

    float y0 = mix(a, b, coords0.x);
    float y1 = mix(c, d, coords0.x);
    float x0 = mix(a, c, coords0.y);
    float x1 = mix(b, d, coords0.y);

    float cx = gg_hermite(0.0, 1.0, flow * x0, flow * x1, coords0.x);
    float cy = gg_hermite(0.0, 1.0, flow * y0, flow * y1, coords0.y);

    float2 gridCoords = float2(cx, cy) * 2.0;
    int2 idStart = int2(gridCoords);
    int2 idEnd   = int2(ceil(gridCoords));

    float2 factors = smoothstep(float2(0.0), float2(1.0), fract(gridCoords));

    float3 r0 = mix(gg_pal(gg_index(idStart.x, idStart.y)), gg_pal(gg_index(idEnd.x, idStart.y)), factors.x);
    float3 r1 = mix(gg_pal(gg_index(idStart.x, idEnd.y)),   gg_pal(gg_index(idEnd.x, idEnd.y)),   factors.x);
    return mix(r0, r1, factors.y);
}

half4 main(float2 position) {
    float2 size = uResolution;
    // The gradient is laid out over the water you can see, so every colour shows even when it is shallow.
    float2 uv = float2(position.x / size.x, clamp((position.y - uSurface) / max(size.y - uSurface, 1.0), 0.0, 1.0));

    float3 col = gg_grid(uv, uTime * speed * 0.20) * brightness;

    float x = (uv.x + 4.0) * (uv.y + 4.0) * 10.0;
    float g = mod((mod(x, 13.0) + 1.0) * (mod(x, 123.0) + 1.0), 0.01) - 0.005;
    col += g * grain;

    // Only below the surface, which rolls a little. A light line runs along the top.
    float wx = position.x / size.x * 6.2832;
    float wave = sin(wx * 1.7 + uTime * 0.9) * 9.0 + sin(wx * 3.1 - uTime * 1.4) * 4.0;
    float d = position.y - (uSurface + wave);
    float a = smoothstep(0.0, 3.0, d);
    float rim = (1.0 - smoothstep(0.0, 16.0, d)) * a;
    col = mix(col, uC2, rim * 0.5);

    col = clamp(col, 0.0, 1.0);
    return half4(half3(col * a), half(a));
}
`);

export const HAS_CHROME = SOURCE != null;

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
}

export function LiquidChrome({ width, height, surface, stir, colours }: ChromeProps) {
  const clock = useClock();
  const c = useMemo(() => colours.map(rgb), [colours]);
  const uniforms = useDerivedValue(() => ({
    uResolution: [width, height],
    // Adding a drink stirs it: the flow runs ahead for a moment, then settles.
    uTime: clock.value / 1000 + stir.value * 0.35,
    uSurface: surface.value,
    uC1: c[0],
    uC2: c[1],
    uC3: c[2],
    uC4: c[3],
    uC5: c[4],
    uC6: c[5],
    uC7: c[6],
    uC8: c[7],
    uC9: c[8],
  }));
  if (!SOURCE) return null;
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Fill>
        <Shader source={SOURCE} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
}
