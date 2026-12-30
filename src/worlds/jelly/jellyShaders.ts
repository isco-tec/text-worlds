import { COVER, CROWD, INK } from '../shared/glsl.js';

/** Deep water, with a little light from far above and snow that sinks. */
export const DEEP_FRAGMENT = `${COVER}${INK}
/** A huge one, far away and out of focus. */
vec3 giant(vec2 p, vec2 at, float size, float phase, vec3 tint) {
  vec2 q = (p - at) / size; float pump = 0.5 + 0.5 * sin(phase), wide = 1.0 - 0.13 * pump;
  float bell = length(vec2(q.x / wide, q.y / (0.72 + 0.12 * pump))), up = smoothstep(0.16, -0.1, q.y);
  float light = (smoothstep(1.12, 0.75, bell) * 0.35 + near(bell - 0.93, 0.13) * 0.7) * up;
  for (int i = 0; i < 6; i++) {
    float n = float(i) - 2.5, x = n * 0.27 * wide + 0.13 * q.y * sin(q.y * 2.3 - phase + n);
    light += near(q.x - x, 0.05 + 0.03 * q.y) * smoothstep(0.0, 0.25, q.y) * smoothstep(3.4, 0.2, q.y) * 0.3;
  }
  return tint * light;
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen; float ratio = uScreen.x / uScreen.y; vec2 p = vec2((at.x - 0.5) * ratio, at.y);
  vec3 light = mix(vec3(0.004, 0.034, 0.085), vec3(0.001, 0.004, 0.018), smoothstep(0.0, 0.85, at.y));
  // Shafts of light from the surface.
  float way = p.x / (at.y + 0.75) * 6.0, shafts = fbm3(vec2(way * 1.6 + uTime * 0.05, uTime * 0.06)) * fbm3(vec2(way * 3.7 - uTime * 0.07, 4.0));
  light += vec3(0.05, 0.24, 0.36) * smoothstep(0.2, 0.55, shafts) * exp(-at.y * 2.7) * 0.7;
  float t = uTime * 0.7;
  light += giant(p, vec2(-0.66 + 0.04 * sin(uTime * 0.11), 0.26 + 0.03 * sin(t)), 0.15, t * 1.6, vec3(0.05, 0.15, 0.34));
  light += giant(p, vec2(0.72, 0.62 + 0.03 * sin(t + 2.0)), 0.21, t * 1.3 + 2.0, vec3(0.17, 0.05, 0.27));
  light += giant(p, vec2(0.2 + 0.05 * sin(uTime * 0.07), 0.93), 0.11, t * 1.9 + 4.0, vec3(0.03, 0.19, 0.24));
  // Snow of the deep sea.
  for (int i = 0; i < 3; i++) {
    float n = float(i), scale = 15.0 - 4.0 * n; vec2 g = p * scale + vec2(0.3 * sin(uTime * 0.2 + n), -uTime * (0.09 + 0.06 * n)) + n * 7.0, id = floor(g);
    float d = length(fract(g) - 0.2 - 0.6 * chance2(id + n));
    light += vec3(0.32, 0.55, 0.66) * smoothstep(0.05 + 0.03 * n, 0.01, d) * step(0.45, chance(id + n * 3.0)) * (0.06 + 0.05 * n);
  }
  // A soft shine of their light in the water around the words.
  float depth = words(spot) / uFont;
  light += vec3(0.02, 0.075, 0.13) * exp(min(depth, 0.0) * 9.0) * smoothstep(0.5, 3.5, uAge) * uChange;
  colour = vec4(light, 1.0);
}`;

export const JELLY_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, lean
layout(location=1) in vec4 aKind; // pump, seed, light, letter
out vec2 vAt;
flat out vec4 vKind;
void main() {
  vec2 at = corner() * vec2(1.75, 2.9) + vec2(0.0, 1.55);
  float c = cos(aSpot.w), s = sin(aSpot.w);
  gl_Position = place(aSpot.xy + mat2(c, s, -s, c) * at * aSpot.z);
  vAt = at;
  vKind = aKind;
}`;

export const JELLY_FRAGMENT = `#version 300 es
precision highp float;
uniform float uTime;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
float near(float far, float wide) { return exp(-far * far / (wide * wide)); }
vec3 tint(float k) {
  k = mod(k, 5.0);
  return k < 0.5 ? vec3(0.12, 0.72, 1.0) : k < 1.5 ? vec3(1.0, 0.26, 0.72) : k < 2.5 ? vec3(0.55, 0.38, 1.0) : k < 3.5 ? vec3(0.15, 1.0, 0.72) : vec3(1.0, 0.55, 0.28);
}
void main() {
  float pump = 0.5 + 0.5 * sin(vKind.x), seed = vKind.y * 6.28;
  // It opens slowly and closes fast.
  pump = pump * pump;
  float wide = 1.06 - 0.24 * pump, high = 0.86 + 0.24 * pump;
  vec2 q = vAt; vec3 body = tint(floor(vKind.w + 0.5)), pale = mix(body, vec3(1.0), 0.34);
  float around = clamp(q.x / wide, -1.0, 1.0), rim = 0.2 + 0.07 * cos(around * 15.0) - 0.16 * around * around;
  float bell = length(vec2(q.x / (wide * (1.0 - 0.1 * smoothstep(-0.1, 0.25, q.y) * pump)), min(q.y, 0.0) / high));
  float inside = smoothstep(1.02, 0.96, bell) * smoothstep(rim + 0.03, rim - 0.03, q.y);
  float ribs = 0.72 + 0.28 * cos(asin(around) * 15.0);
  vec3 light = body * (0.36 + 0.3 * ribs) * inside;
  light += pale * inside * (near(bell - 0.93, 0.1) * 0.95 + near(q.y - rim + 0.05, 0.07) * 1.1);
  // Four bright rings inside of it.
  vec2 o = vec2(abs(abs(q.x) - 0.22) , q.y + 0.34); float organ = length(o * vec2(1.0, 1.25)) - 0.15;
  light += pale * near(organ, 0.055) * inside * 0.85;
  light += vec3(1.0) * near(length((q - vec2(-0.4, -0.52)) * vec2(1.0, 1.6)), 0.15) * inside * 0.5;
  float cover = inside * 0.7;
  float down = q.y - rim + 0.05;
  if (down > 0.0) {
    float fade = smoothstep(4.0, 0.2, q.y), wave = sin(down * 2.1 - vKind.x + seed);
    for (int i = 0; i < 7; i++) {
      float n = float(i) - 3.0, x = n * 0.29 * wide * (1.0 - 0.09 * down) + 0.085 * down * sin(down * 2.7 - vKind.x * 0.9 + n * 1.3 + seed) + 0.04 * wave;
      light += body * near(q.x - x, 0.026 + 0.012 * down) * fade * fade * 0.5;
    }
    // Soft frilled arms in the middle.
    for (int i = 0; i < 2; i++) {
      float n = float(i) * 2.0 - 1.0, x = n * 0.15 + 0.1 * down * sin(down * 1.9 - vKind.x + n), frill = 0.085 + 0.035 * sin(down * 13.0 + n * 2.0 - vKind.x);
      light += pale * smoothstep(frill, 0.0, abs(q.x - x)) * smoothstep(2.3, 0.1, q.y) * 0.38;
    }
  }
  light *= vKind.z * 0.72;
  colour = vec4(light, cover * min(1.0, vKind.z));
}`;
