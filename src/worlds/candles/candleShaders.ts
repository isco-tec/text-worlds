import { COVER, CROWD, INK } from '../shared/glsl.js';

/** A cake with frosting, in the light of its own candles. */
export const CAKE_FRAGMENT = `${COVER}${INK}
uniform sampler2D uGlow0, uGlow1, uGlow2;
uniform float uShell; // how large the piped shells are
/** Strokes of a knife in soft cream. */
float cream(vec2 at) {
  vec2 swirl = at + 0.35 * vec2(fbm3(at * 1.3), fbm3(at * 1.3 + 9.0));
  float stroke = fbm3(vec2(dot(swirl, vec2(0.92, 0.38)) * 1.6, dot(swirl, vec2(-0.38, 0.92)) * 8.5));
  return stroke * 0.4 + 0.5 * fbm3(swirl * 1.6);
}
/** How far a place is from the rim of the cake, which runs along the screen. */
float rim(vec2 spot) {
  vec2 d = abs(spot - uScreen * 0.5) - uScreen * 0.5 + uShell * 3.2;
  return uShell * 3.2 - length(max(d, 0.0)) - min(max(d.x, d.y), 0.0);
}
/** Piped shells along the rim: how high they are, or -1 where there are none. */
float shells(vec2 spot) {
  vec2 d = abs(spot - uScreen * 0.5) - uScreen * 0.5 + uShell * 3.2;
  float along = d.x > 0.0 && d.y > 0.0 ? atan(d.y, d.x) * 3.0 * uShell : d.x > d.y ? spot.y : spot.x;
  float f = fract(along / (uShell * 1.9)) - 0.5, across = (rim(spot) - uShell * 1.15) / uShell;
  float body = 1.0 - (f * f * 3.4 + across * across);
  return body > 0.0 ? sqrt(body) * (0.88 + 0.12 * sin((f * 1.5 + across * 0.6) * 15.0)) : -1.0;
}
void main() {
  vec2 spot = spotAt();
  float edge = rim(spot) / uShell;
  vec2 at = spot / uFont;
  vec3 wide = texture(uGlow2, vAt).rgb, mid = texture(uGlow1, vAt).rgb, tight = texture(uGlow0, vAt).rgb;
  float e = 0.006, here = cream(at * 1.7);
  vec2 lean = vec2(cream(at * 1.7 + vec2(e, 0)) - here, cream(at * 1.7 + vec2(0, e)) - here) / e;
  vec3 tone = mix(vec3(0.15, 0.1, 0.42), vec3(0.36, 0.25, 0.74), here);
  float shell = shells(spot), hollow = 1.0;
  // The words are written with white icing, so they can be read when the candles are out.
  float depth = words(spot) / uFont, icing = smoothstep(-0.012, 0.004, depth);
  if (shell > 0.0) {
    lean = vec2(shells(spot + vec2(1.5, 0.0)) - shell, shells(spot + vec2(0.0, 1.5)) - shell) * uShell * 0.55;
    tone = vec3(1.0, 0.8, 0.86);
    hollow = 0.6 + 0.6 * smoothstep(0.0, 0.7, shell);
  } else {
    hollow = 0.45 + 0.55 * smoothstep(2.0, 3.6, edge);
    hollow *= 1.0 - 0.5 * smoothstep(-0.05, 0.0, words(spot - vec2(0.012, 0.022) * uFont) / uFont) * (1.0 - icing);
    tone = mix(tone, vec3(1.0, 0.93, 0.9), icing);
    lean = mix(lean, -inward(spot, uFont * 0.01) * (1.0 - smoothstep(0.0, 0.05, depth)) * 1.6, icing);
  }
    // Sprinkles, thrown all over.
    vec3 sugar = vec3(0.0);
    float isSugar = 0.0, under = 0.0;
    vec2 grid = at * 11.0, id = floor(grid);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 cell = id + vec2(i, j);
      float seed = chance(cell + 0.5);
      if (seed < 0.72 || edge < 3.0) continue;
      vec2 d = (grid - cell - 0.2 - 0.6 * chance2(cell)) * turn(seed * 70.0);
      float bar = length(vec2(max(0.0, abs(d.x) - 0.24), d.y)) - 0.075;
      vec2 shifted = d - vec2(0.03, 0.05) * turn(seed * 70.0);
      under = max(under, smoothstep(0.07, -0.02, length(vec2(max(0.0, abs(shifted.x) - 0.24), shifted.y)) - 0.075));
      if (bar < 0.0) {
        isSugar = smoothstep(0.0, -0.02, bar);
        sugar = 0.5 + 0.48 * cos(6.283 * (seed * 7.0 + vec3(0.0, 0.33, 0.62)));
        sugar *= 0.75 + 0.5 * smoothstep(-0.075, 0.0, -d.y);
      }
    }
    vec2 px = vec2(uFont * 0.07) / uScreen;
    vec2 from = vec2(dot(texture(uGlow1, vAt + vec2(px.x, 0)).rgb - texture(uGlow1, vAt - vec2(px.x, 0)).rgb, vec3(1)), -dot(texture(uGlow1, vAt + vec2(0, px.y)).rgb - texture(uGlow1, vAt - vec2(0, px.y)).rgb, vec3(1)));
    float side = clamp(0.8 + dot(-lean * 0.32, from) * 2.6 - lean.y * 0.045, 0.3, 1.6);
    isSugar *= 1.0 - icing; under *= 1.0 - icing;
    tone = mix(tone * (1.0 - 0.45 * under), sugar, isSugar);
    vec3 light = (wide * 8.0 + mid * 2.0) * side + tight * 0.4;
    // Eyes get used to candle light, so white things still look white in it.
    light = mix(light, vec3(dot(light, vec3(0.4, 0.45, 0.15))), 0.6) * vec3(1.2, 1.0, 0.92) + vec3(0.36, 0.3, 0.36) * (0.7 + 0.3 * side);
    vec3 picture = tone * light * hollow;
    picture += vec3(1.0, 0.75, 0.5) * pow(max(0.0, side - 0.9), 2.0) * 0.1 * mid;
  colour = vec4(picture, 1.0);
}`;

const CANDLE_ROW = `
layout(location=0) in vec4 aSpot; // x and y of its foot, height, flame
layout(location=1) in vec4 aKind; // seed, lean of the flame, 0, 0
out vec2 vAt;
flat out vec4 vKind;`;

export const WAX_VERTEX = `${CROWD}${CANDLE_ROW}
uniform float uWide;
void main() {
  vec2 at = corner();
  gl_Position = place(aSpot.xy + vec2(at.x * uWide * 1.5, -aSpot.z * 0.5 + at.y * (aSpot.z * 0.5 + uWide * 1.2)));
  vAt = vec2(at.x * 1.5, at.y * (aSpot.z * 0.5 + uWide * 1.2) / uWide);
  vKind = vec4(aKind.x, aSpot.w, aSpot.z * 0.5 / uWide, 0.0);
}`;

/** A striped candle: its foot in the cream, its top soft and lit through by the flame. */
export const WAX_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
void main() {
  float seed = vKind.x, lit = vKind.y, half1 = vKind.z;
  float bottom = half1 + 0.32 * sqrt(max(0.0, 1.0 - vAt.x * vAt.x));
  float top = -half1 + 0.32 * sqrt(max(0.0, 1.0 - vAt.x * vAt.x));
  float body = smoothstep(1.0, 0.88, abs(vAt.x)) * smoothstep(bottom + 0.06, bottom - 0.06, vAt.y) * smoothstep(-half1 - 0.38, -half1 - 0.28, vAt.y);
  body *= step(0.0, max(vAt.y + half1, 1.0 - length(vec2(vAt.x, (vAt.y + half1) / 0.32))));
  float shadow = smoothstep(1.45, 0.5, length((vAt - vec2(0.12, half1 + 0.08)) * vec2(1.0, 2.6))) * 0.42;
  float stripe = smoothstep(-0.12, 0.12, sin(vAt.y * 1.9 + vAt.x * 1.7 + seed * 9.0));
  vec3 tint = 0.62 + 0.38 * cos(6.283 * (floor(seed * 6.0) / 6.0 + vec3(0.0, 0.38, 0.7)));
  vec3 wax = mix(vec3(1.0, 0.96, 0.92), tint, stripe);
  float round = 0.5 + 0.5 * sqrt(max(0.0, 1.0 - vAt.x * vAt.x)) - vAt.x * 0.16;
  float down = clamp((vAt.y + half1) / (2.0 * half1), 0.0, 1.0);
  vec3 picture = wax * round * (0.22 + 0.36 * lit * (1.0 - 0.45 * down));
  // The flame shines through the top of the wax.
  picture += wax * vec3(1.0, 0.55, 0.22) * lit * exp(-down * 4.2) * 1.25;
  float cap = smoothstep(0.02, -0.1, vAt.y - top);
  picture = mix(picture, vec3(1.0, 0.74, 0.42) * (0.2 + 1.15 * lit), cap * 0.8);
  float wick = smoothstep(0.11, 0.05, abs(vAt.x)) * step(vAt.y, -half1 + 0.05) * step(-half1 - 0.75, vAt.y);
  picture = mix(picture, mix(vec3(0.05), vec3(2.0, 0.6, 0.15), smoothstep(-half1 - 0.3, -half1 - 0.75, vAt.y) * step(0.02, lit)), wick);
  float solid = max(body, wick);
  colour = vec4(picture * solid, max(solid, shadow));
}`;

export const FLAME_VERTEX = `${CROWD}${CANDLE_ROW}
uniform float uWide;
void main() {
  vec2 at = corner();
  float tall = uWide * 5.6;
  vec2 up = vec2(at.x * uWide * 2.6, -(at.y * 0.5 + 0.5) * tall + tall * 0.13);
  up.x += aKind.y * uWide * pow(max(1e-6, at.y * 0.5 + 0.5), 1.6) * 3.4;
  gl_Position = place(aSpot.xy + vec2(0.0, -aSpot.z - uWide * 0.45) + up);
  vAt = vec2(at.x, at.y * 0.5 + 0.5);
  vKind = vec4(aKind.x, aSpot.w, uTime, 0.0);
}`;

export const FLAME_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
void main() {
  float seed = vKind.x, lit = vKind.y, time = vKind.z;
  if (lit < 0.01) { colour = vec4(0.0); return; }
  float flick = 1.0 + 0.09 * sin(time * (9.0 + seed * 5.0) + seed * 60.0) + 0.06 * sin(time * 23.0 + seed * 90.0);
  float up = (vAt.y - 0.13) / (0.72 * flick * mix(0.35, 1.0, lit));
  float x = vAt.x * 2.6 + 0.12 * sin(time * 11.0 + vAt.y * 9.0 + seed * 30.0) * up;
  // A drop with a long tip.
  float wide = 0.95 * sqrt(clamp(up + 0.13, 0.0, 1.0)) * pow(max(1e-6, clamp(1.0 - up, 0.0, 1.0)), 0.78) * 1.35;
  float body = smoothstep(0.0, 0.34, wide - abs(x));
  float core = smoothstep(0.05, 0.5, wide * 0.72 - abs(x)) * smoothstep(-0.02, 0.3, up);
  vec3 light = mix(vec3(1.6, 0.5, 0.07), vec3(2.6, 1.75, 0.8), core) * body;
  light = mix(light, vec3(0.12, 0.25, 0.95) * body, smoothstep(0.17, -0.06, up) * 0.75);
  colour = vec4(light * (0.4 + 0.6 * lit) * step(up, 1.0), 0.0);
}`;

export const SMOKE_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, strength
layout(location=1) in vec4 aKind; // seed
out vec2 vAt;
flat out vec2 vKind;
void main() {
  vAt = corner();
  gl_Position = place(aSpot.xy + vAt * aSpot.z);
  vKind = vec2(aSpot.w, aKind.x);
}`;

export const SMOKE_FRAGMENT = `${`#version 300 es
precision highp float;`}
in vec2 vAt;
flat in vec2 vKind;
out vec4 colour;
void main() {
  float far = length(vAt), way = atan(vAt.y, vAt.x);
  float curl = 0.6 + 0.4 * sin(way * 2.0 + far * 6.0 + vKind.y * 20.0);
  float thick = smoothstep(1.0, 0.0, far) * curl * vKind.x;
  colour = vec4(vec3(0.5, 0.44, 0.45) * thick, thick * 0.75);
}`;
