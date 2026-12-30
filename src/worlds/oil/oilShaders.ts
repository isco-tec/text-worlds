import { COVER, CROWD, GRAIN } from '../shared/glsl.js';

/** One stroke of a brush. `vAt` runs along it and across it, from -1 to 1. */
export const STROKE_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, the way it goes, seed
layout(location=1) in vec4 aKind; // red, green, blue, how long it is
uniform float uWide;
out vec2 vAt;
flat out vec4 vKind;
void main() {
  vec2 at = corner(); float c = cos(aSpot.z), s = sin(aSpot.z), bend = (aSpot.w - 0.5) * 0.35;
  vec2 q = vec2(at.x * aKind.w, at.y * aKind.w * uWide);
  gl_Position = place(aSpot.xy + mat2(c, s, -s, c) * q);
  vAt = at + vec2(0.0, bend * (at.x * at.x - 0.4)); vKind = vec4(aKind.rgb, aSpot.w);
}`;

const BRISTLES = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
float chance(vec2 n) { vec3 p = fract(vec3(n.xyx) * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec2 at) { vec2 c = floor(at), f = fract(at); f = f * f * (3.0 - 2.0 * f); return mix(mix(chance(c), chance(c + vec2(1, 0)), f.x), mix(chance(c + vec2(0, 1)), chance(c + vec2(1, 1)), f.x), f.y); }
float hair() { float y = vAt.y + 0.06 * sin(vAt.x * 3.0 + vKind.w * 20.0); return 0.6 * noise(vec2(vAt.x * 1.6 + vKind.w * 60.0, y * 7.0)) + 0.4 * noise(vec2(vAt.x * 2.6, y * 17.0 + vKind.w * 90.0)); }
/** Full where the brush starts, and ragged where it leaves. */
float solid(float h) {
  float side = smoothstep(1.0, 0.8, abs(vAt.y) + 0.16 * (h - 0.5)), start = smoothstep(-1.0, -0.9, vAt.x + 0.1 * h - 0.09 * vAt.y * vAt.y), end = smoothstep(1.0, 0.72, vAt.x + 0.62 * (0.62 - h) * smoothstep(-0.2, 1.0, vAt.x));
  return side * start * end;
}`;

export const STROKE_COLOUR = `${BRISTLES}
void main() {
  float h = hair(), there = solid(h); vec3 tint = vKind.rgb * (0.8 + 0.4 * h) + 0.05 * (noise(vec2(vAt.y * 9.0, vKind.w * 70.0)) - 0.5);
  colour = vec4(tint * there, there);
}`;

export const STROKE_HEIGHT = `${BRISTLES}
void main() {
  float h = hair(), there = solid(h), ridge = 0.32 * smoothstep(0.55, 0.85, abs(vAt.y)) + 0.35 * smoothstep(0.3, 0.8, vAt.x);
  colour = vec4(vec3(0.25 + 0.55 * h + ridge * (0.5 + h)) * there, there);
}`;

/** Wet paint that moves with the finger. */
export const SMEAR_FRAGMENT = `${COVER}
uniform sampler2D uSheet;
uniform float uStep;
void main() {
  vec2 spot = spotAt(), pull = uSwipe * uStep * 0.9 * uHand.z * near(length(spot - uHand.xy) / uFont, 0.17);
  for (int i = 0; i < 4; i++) {
    float age = uTaps[i].z; if (age > 0.9) continue;
    vec2 d = spot - uTaps[i].xy; float far = length(d) / uFont, strength = near(far, 0.34) * (1.0 - age / 0.9) * uStep;
    pull += (vec2(-d.y, d.x) * 7.5 + d * 1.6) * strength;
  }
  float hair = 0.72 + 0.56 * noise(spot * 0.3);
  colour = vec4(texture(uSheet, uvOf(spot - pull * hair)).rgb, 1.0);
}`;

export const CANVAS_FRAGMENT = `${COVER}${GRAIN}
uniform sampler2D uPaint, uHigh;
void main() {
  vec2 spot = spotAt(), at = spot / uScreen; vec4 paint = texture(uPaint, vAt);
  float cell = max(1.0, uRatio) * 0.5; vec2 e = vec2(1.0 / uRatio * cell, 0.0) / uScreen, f = vec2(0.0, 1.0 / uRatio * cell) / uScreen;
  vec2 wv = spot * 0.42; float weave = 0.5 + 0.25 * (sin(wv.x * 6.2832) * sign(sin(wv.y * 3.1416)) + sin(wv.y * 6.2832) * sign(sin(wv.x * 3.1416)));
  float mid = texture(uHigh, vAt).r;
  vec2 slope = vec2(texture(uHigh, vAt + e).r - texture(uHigh, vAt - e).r, texture(uHigh, vAt - f).r - texture(uHigh, vAt + f).r);
  vec2 wide = vec2(texture(uHigh, vAt + 3.0 * e).r - texture(uHigh, vAt - 3.0 * e).r, texture(uHigh, vAt - 3.0 * f).r - texture(uHigh, vAt + 3.0 * f).r);
  vec3 facing = normalize(vec3(-slope * 1.5 - wide * 0.6, 1.0)), lamp = normalize(vec3(-0.55, -0.7, 0.62 + 0.1 * sin(uTime * 0.3)));
  vec3 cloth = vec3(0.86, 0.81, 0.71) * (0.86 + 0.16 * weave);
  float sun = max(0.0, dot(facing, lamp)) / 0.58;
  vec3 light = mix(cloth, paint.rgb / max(paint.a, 0.02), smoothstep(0.0, 0.5, paint.a));
  light *= 0.35 + 0.68 * sun; light *= 0.86 + 0.2 * mid;
  light += vec3(1.0, 0.96, 0.88) * pow(max(0.0, dot(facing, normalize(lamp + vec3(0.0, 0.0, 1.0)))), 46.0) * 0.32 * smoothstep(0.05, 0.3, length(slope));
  light *= 1.06 - 0.36 * smoothstep(0.14, 0.72, dot(at - 0.5, at - 0.5) * 1.7);
  colour = vec4(grain(clamp(light, 0.0, 1.0)), 1.0);
}`;
