import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { Canvas, Fill, Shader, Skia, useClock } from '@shopify/react-native-skia';
import { useDerivedValue } from 'react-native-reanimated';
import type { ChromeProps } from './LiquidChrome';

// The "liquid chrome" water: a warped noise that flows slowly. The four colours come from the drinks you had.
// It is only painted below the water surface, with a gently rolling edge and a bit of grain.
const SOURCE = Skia.RuntimeEffect.Make(`
uniform float2 uResolution;
uniform float uTime;
uniform float uSurface;
uniform float3 uShadow;
uniform float3 uSilver;
uniform float3 uHighlight;
uniform float3 uTint;

const float speed = 0.5;
const float scale = 1.0;
const float warp = 3.45;
const float contrast = 1.1;
const float specPower = 15.5;
const float specStrength = 0.3;
const float tintStrength = 0.15;

float lc_hash(float2 p) {
    p = fract(p * float2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

float lc_noise(float2 p) {
    float2 i = floor(p);
    float2 f = fract(p);
    float2 u = f * f * (3.0 - 2.0 * f);
    float a = lc_hash(i);
    float b = lc_hash(i + float2(1.0, 0.0));
    float c = lc_hash(i + float2(0.0, 1.0));
    float d = lc_hash(i + float2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

half4 main(float2 position) {
    float2 size = uResolution;
    float2 uv = (position * 2.0 - size) / max(min(size.x, size.y), 1.0);

    float t = uTime * speed;

    float2 p  = uv * max(scale, 0.0001);
    float  n1 = lc_noise(p + float2(t, t * 0.6));
    float  n2 = lc_noise(p + n1 * warp + float2(-t * 0.4, t * 0.3));
    float  n3 = lc_noise(p * 1.5 + n2 * warp + float2(t * 0.2, -t * 0.5));

    float chrome = clamp(n3 * 0.5 + 0.5, 0.0, 1.0);
    chrome = pow(chrome, max(contrast, 0.001));

    float3 col = mix(uShadow, uSilver, chrome);
    col = mix(col, uHighlight, smoothstep(0.8, 0.98, chrome));
    col += uTint * smoothstep(0.3, 0.6, n1) * tintStrength;

    float spec = pow(max(chrome, 0.0), max(specPower, 0.001));
    col += float3(0.6, 0.6, 0.8) * spec * specStrength;

    // Film grain.
    col += (lc_hash(position * 0.71) - 0.5) * 0.06;

    // Only below the surface, which rolls a little. A light line runs along the top.
    float x = position.x / size.x * 6.2832;
    float wave = sin(x * 1.7 + uTime * 0.9) * 9.0 + sin(x * 3.1 - uTime * 1.4) * 4.0;
    float d = position.y - (uSurface + wave);
    float a = smoothstep(0.0, 3.0, d);
    float rim = (1.0 - smoothstep(0.0, 16.0, d)) * a;
    col = mix(col, uHighlight, rim * 0.55);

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
  const c = useMemo(
    () => ({ shadow: rgb(colours.shadow), silver: rgb(colours.silver), highlight: rgb(colours.highlight), tint: rgb(colours.tint) }),
    [colours.shadow, colours.silver, colours.highlight, colours.tint],
  );
  const uniforms = useDerivedValue(() => ({
    uResolution: [width, height],
    // Adding a drink stirs it: the flow runs ahead for a moment, then settles.
    uTime: clock.value / 1000 + stir.value * 0.35,
    uSurface: surface.value,
    uShadow: c.shadow,
    uSilver: c.silver,
    uHighlight: c.highlight,
    uTint: c.tint,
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
