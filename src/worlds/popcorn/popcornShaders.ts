import { COVER, CROWD, GRAIN } from '../shared/glsl.js';

/** A cinema counter: a striped awning, warm bulbs, and a pan of hot oil. */
export const CINEMA_FRAGMENT = `${COVER}${GRAIN}
uniform vec4 uPan; // middle x and y, half its width, how hot it is
void main() {
  vec2 spot = spotAt(), at = spot / uScreen;
  float ratio = uScreen.x / uScreen.y;
  float wide = max(38.0, uScreen.x / 26.0);
  // Red and white cloth that hangs in folds.
  float x = spot.x / wide + 0.05 * sin(at.y * 5.0 + spot.x / wide), stripe = smoothstep(0.47, 0.5, abs(fract(x * 0.5) - 0.5) * 2.0);
  float fold = 0.5 + 0.5 * cos(x * 6.283);
  vec3 cloth = mix(vec3(0.6, 0.035, 0.05), vec3(0.93, 0.83, 0.7), stripe);
  cloth *= 0.42 + 0.42 * fold;
  float light = exp(-length((at - vec2(0.5, 0.42)) * vec2(ratio * 0.75, 1.25)) * 1.15);
  vec3 picture = cloth * (0.2 + 0.85 * light) * mix(vec3(1.0, 0.78, 0.62), vec3(1.0), light);
  picture *= 0.96 + 0.06 * noise(spot * vec2(0.9, 0.4));
  // The awning's edge, with bulbs along it.
  float edge = 0.105 + 0.028 * abs(sin(spot.x / wide * 3.1416 * 0.5));
  float awning = smoothstep(edge + 0.002, edge - 0.002, at.y);
  float astripe = smoothstep(0.47, 0.53, abs(fract(spot.x / wide * 0.5 + 0.25) - 0.5) * 2.0);
  vec3 top = mix(vec3(0.78, 0.05, 0.07), vec3(0.98, 0.9, 0.78), astripe) * (0.5 + 3.2 * at.y);
  picture *= 1.0 - 0.55 * smoothstep(0.09, 0.0, at.y - edge) * (1.0 - awning);
  picture = mix(picture, top, awning);
  float bulbs = spot.x / (wide * 0.5), id = floor(bulbs);
  vec2 bulb = vec2((fract(bulbs) - 0.5) * wide * 0.5, spot.y - uScreen.y * (edge + 0.012));
  float on = 0.72 + 0.28 * step(0.5, fract(id * 0.3333 - uTime * 1.6));
  float far = length(bulb) / wide;
  picture += vec3(1.0, 0.68, 0.3) * on * (smoothstep(0.1, 0.07, far) * 1.1 + 0.36 * exp(-far * 7.5));
  // The counter, and the pan on it.
  vec2 p = (spot - uPan.xy) / uPan.z;
  float counter = smoothstep(0.3, 0.31, p.y);
  vec3 wood = mix(vec3(0.24, 0.075, 0.045), vec3(0.43, 0.16, 0.085), fbm3(vec2(at.x * ratio * 3.0, at.y * 60.0))) * (0.75 + 0.4 * light);
  wood += vec3(0.5, 0.3, 0.16) * exp(-abs(p.y - 0.315) * 70.0) * 0.6;
  picture = mix(picture, wood, counter);
  picture *= 1.0 - 0.65 * smoothstep(1.5, 0.7, length((p - vec2(0.04, 0.62)) * vec2(1.0, 3.2))) * counter;
  // Two ears to hold it by.
  vec2 ear = vec2(abs(p.x) - 1.05, p.y - 0.14);
  float loop = abs(length(ear * vec2(1.0, 1.25)) - 0.13) - 0.034;
  picture = mix(picture, vec3(0.62, 0.42, 0.16) * (0.55 + 0.9 * smoothstep(0.02, -0.03, ear.y + 0.08)), smoothstep(0.008, -0.004, loop));
  // The inside of the pan: its back wall, and hot oil.
  float open = length(p * vec2(1.0, 5.0)), lip = length((p - vec2(0.0, 0.006)) * vec2(0.965, 4.45));
  picture = mix(picture, vec3(1.0, 0.68, 0.42) * (0.55 + 0.5 * pow(0.5 + 0.5 * sin(p.x * 6.0 + 1.0), 3.0)), smoothstep(1.0, 0.985, lip));
  vec3 oil = vec3(0.2, 0.075, 0.02) + vec3(0.95, 0.55, 0.14) * smoothstep(0.5, 0.9, noise(p * vec2(9.0, 40.0) + uTime * vec2(0.6, 1.1))) * uPan.w;
  vec3 inside = mix(vec3(0.42, 0.17, 0.08) * (0.7 + 0.5 * uPan.w), oil, smoothstep(-0.15, -0.08, p.y + 0.03 * open));
  picture = mix(picture, inside, smoothstep(1.0, 0.97, open));
  picture += vec3(1.0, 0.45, 0.12) * uPan.w * exp(-length(p * vec2(0.7, 1.1)) * 1.9) * 0.24;
  picture *= 1.0 - 0.4 * smoothstep(0.12, 0.7, dot(at - 0.5, at - 0.5) * 1.6);
  colour = vec4(grain(clamp(picture, 0.0, 1.0)), 1.0);
}`;

export const POT_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // middle x and y, half its width, how hot it is
out vec2 vAt;
flat out float vHeat;
void main() { vAt = vec2(corner().x * 1.1, corner().y * 0.5 + 0.38); gl_Position = place(aSpot.xy + vAt * aSpot.z); vHeat = aSpot.w; }`;

/** The front of the copper pan. It hides the lower part of what jumps out of it. */
export const POT_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in float vHeat;
out vec4 colour;
void main() {
  vec2 p = vAt; float soft = fwidth(p.y) + 0.003;
  float side = 1.0 - 0.17 * smoothstep(0.0, 0.75, p.y), x = clamp(p.x / side, -1.0, 1.0), around = sqrt(max(0.0, 1.0 - x * x));
  float front = 0.2 * sqrt(max(0.0, 1.0 - p.x * p.x)), base = 0.6 + 0.17 * around;
  float body = smoothstep(0.0, soft, p.y - front) * smoothstep(0.0, soft, base - p.y) * smoothstep(0.0, soft, side - abs(p.x));
  float down = (p.y - front) / 0.58, way = asin(x);
  // Copper: a warm sky above, the dark hall beside it, and dents from the hammer.
  float dent = sin(way * 23.0 + sin(down * 14.0)) * sin(down * 19.0 + way * 4.0);
  float shine = pow(0.5 + 0.5 * cos(way * 2.0 + 1.1 + dent * 0.12), 7.0) + 0.45 * pow(0.5 + 0.5 * cos(way * 2.4 - 1.9 + dent * 0.1), 12.0);
  vec3 copper = mix(vec3(0.24, 0.06, 0.03), vec3(0.8, 0.33, 0.15), around * (0.9 - 0.45 * down) + dent * 0.035);
  copper += vec3(1.0, 0.72, 0.5) * shine * (0.75 - 0.35 * down);
  copper *= 1.0 - 0.5 * smoothstep(0.75, 1.0, down);
  copper += vec3(0.95, 0.35, 0.06) * vHeat * smoothstep(0.55, 1.05, down) * 0.7;
  copper *= 0.62 + 0.38 * smoothstep(0.0, 0.12, down);
  // The rolled rim.
  float lip = smoothstep(0.0, soft, 1.0 - length((p - vec2(0.0, 0.006)) * vec2(0.965, 4.45))) * step(0.0, p.y) * smoothstep(-soft, 0.0, length(p * vec2(1.0, 5.0)) - 1.0);
  vec3 rim = vec3(1.0, 0.68, 0.42) * (0.6 + 0.6 * pow(0.5 + 0.5 * sin(p.x * 6.0 + 1.0), 3.0));
  vec3 light = mix(copper, rim, lip); float solid = max(body, lip);
  colour = vec4(light * solid, solid);
}`;

export const CORN_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, turn
layout(location=1) in vec4 aKind; // seed, how far it has popped, 0, 0
uniform float uShadow;
out vec2 vAt;
flat out vec4 vKind;
void main() {
  vec2 at = corner() * 1.25;
  float c = cos(aSpot.w), s = sin(aSpot.w);
  gl_Position = place(aSpot.xy + mat2(c, s, -s, c) * (at * aSpot.z) + uShadow * aSpot.z * vec2(0.3, 0.55));
  vAt = at;
  vKind = vec4(aKind.xy, c, s);
}`;

/** Popped corn: a few soft white lobes around a golden shell. No two are the same. */
export const CORN_FRAGMENT = `#version 300 es
precision highp float;
uniform float uShadow;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
float chance(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  float seed = vKind.x, popped = vKind.y;
  mat2 back = mat2(vKind.z, vKind.w, -vKind.w, vKind.z);
  vec3 sun = normalize(vec3(-0.45, -0.72, 0.62));
  if (popped < 0.02) {
    // A kernel that has not popped yet.
    float far = length(vAt * vec2(2.6, 3.4) + vec2(0.0, vAt.x * 0.8));
    float solid = smoothstep(1.0, 0.85, far);
    vec3 grain1 = mix(vec3(0.95, 0.55, 0.08), vec3(1.0, 0.82, 0.35), smoothstep(0.7, 0.0, length(vAt * 3.0 - vec2(-0.2, -0.4))));
    colour = vec4(grain1 * solid * (1.0 - uShadow), solid * (1.0 - 0.6 * uShadow));
    return;
  }
  float best = -1.0, which = 0.0; vec3 facing = vec3(0.0, 0.0, 1.0); float crease = 0.0;
  for (int i = 0; i < 7; i++) {
    float n = float(i) + seed * 31.0;
    float way = float(i) * 1.05 + chance(n) * 0.9, out1 = i == 0 ? 0.0 : 0.36 + 0.2 * chance(n + 5.0);
    float size = (i == 0 ? 0.52 : 0.33 + 0.16 * chance(n + 9.0)) * (0.35 + 0.65 * popped);
    vec2 d = vAt - vec2(cos(way), sin(way)) * out1 * popped;
    float h = size * size - dot(d, d);
    if (h <= 0.0) continue;
    float up = sqrt(h) + 0.24 * chance(n + 2.0);
    if (up > best) { crease = best < 0.0 ? 1.0 : smoothstep(0.0, 0.16, up - best); best = up; which = chance(n + 7.0); facing = vec3(d, sqrt(h)) / size; }
    else crease = min(crease, smoothstep(0.0, 0.16, best - up));
  }
  if (best < 0.0) { colour = vec4(0.0); return; }
  if (uShadow > 0.5) { colour = vec4(0.0, 0.0, 0.0, 0.34); return; }
  facing.xy = back * facing.xy;
  float light = 0.5 + 0.62 * max(0.0, dot(facing, sun));
  vec3 fluff = mix(vec3(1.0, 0.95, 0.84), vec3(1.0, 0.84, 0.5), 0.55 * which * which + 0.35 * (1.0 - facing.z));
  // The shell shows where the lobes meet.
  float shell = smoothstep(0.24, 0.06, length(vAt - 0.12 * vec2(cos(seed * 40.0), sin(seed * 40.0)))) * step(0.45, seed);
  fluff = mix(fluff, vec3(0.75, 0.38, 0.08), shell * 0.75);
  vec3 lit = fluff * light * (0.62 + 0.38 * crease) + vec3(1.0, 0.9, 0.7) * pow(max(0.0, dot(facing, sun)), 18.0) * 0.18;
  lit += vec3(0.35, 0.12, 0.03) * max(0.0, facing.y) * 0.3;
  colour = vec4(lit, 1.0);
}`;
