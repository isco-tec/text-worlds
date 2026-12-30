import { COVER, INK } from '../shared/glsl.js';

/** How the finger breaks the ice: x is how broken it is, and it heals slowly. */
export const BREAK_FRAGMENT = `${COVER}
uniform sampler2D uBreak;
uniform float uSeconds;
void main() {
  vec2 spot = spotAt();
  float broken = max(0.0, texture(uBreak, vAt).r - uSeconds * 0.3);
  float speed = min(1.0, length(uSwipe) / 300.0);
  broken = max(broken, near(length(spot - uHand.xy), uFont * 0.07) * uHand.z * speed * 1.05);
  for (int i = 0; i < 4; i++) broken = max(broken, step(uTaps[i].z, 0.1) * 1.35 * near(length(spot - uTaps[i].xy), uFont * 0.24));
  colour = vec4(broken, 0.0, 0.0, 1.0);
}`;

export const ICE_FRAGMENT = `${COVER}${INK}
uniform sampler2D uBreak;
/** Lamps and windows of a city, far behind the glass. */
vec3 street(vec2 at) {
  float ratio = uScreen.x / uScreen.y;
  vec3 sum = mix(vec3(0.03, 0.075, 0.17), vec3(0.075, 0.13, 0.25), at.y);
  sum += vec3(0.35, 0.15, 0.04) * exp(-abs(at.y - 0.74) * 5.0) * 0.6;
  for (int i = 0; i < 26; i++) {
    float n = float(i);
    vec2 lamp = vec2(chance(n * 1.7 + 0.2), 0.42 + 0.5 * pow(max(1e-6, chance(n * 2.3 + 4.0)), 0.8));
    float size = 0.018 + 0.045 * chance(n + 0.6), far = length((at - lamp) * vec2(ratio, 1.0));
    vec3 tint = mix(vec3(1.0, 0.5, 0.14), mix(vec3(1.0, 0.24, 0.12), vec3(0.45, 0.7, 1.0), step(0.55, chance(n + 5.0))), step(0.62, chance(n + 2.0)));
    sum += tint * smoothstep(size, size * 0.7, far) * (0.3 + 0.12 * far / size) * (0.85 + 0.15 * sin(uTime * 0.8 + n));
  }
  // Snow that falls outside.
  for (int i = 0; i < 3; i++) {
    vec2 p = at * vec2(ratio, 1.0) * (7.0 + 5.0 * float(i)) + vec2(sin(uTime * 0.3 + float(i)) * 0.4, -uTime * (0.55 + 0.2 * float(i)));
    vec2 id = floor(p);
    sum += vec3(0.6, 0.72, 0.9) * step(0.6, chance(id)) * near(length(fract(p) - 0.25 - 0.5 * chance2(id)), 0.11) * 0.3;
  }
  return sum;
}
/** Feathers of frost: lines that branch off lines. */
float ferns(vec2 at, float seed) {
  float sum = 0.0, part = 1.0;
  vec2 p = at + 0.3 * vec2(noise(at * 1.4 + seed), noise(at * 1.4 + seed + 5.0));
  for (int i = 0; i < 4; i++) {
    vec2 cell = floor(p);
    float way = chance(cell + seed) * 6.283;
    vec2 q = (fract(p) - 0.5) * turn(way);
    float stem = near(q.y + 0.18 * q.x * q.x, 0.03);
    float barbs = near(abs(fract((q.x - abs(q.y) * 0.8) * 9.0) - 0.5), 0.17) * smoothstep(0.42, 0.0, abs(q.y)) * smoothstep(0.62, 0.3, abs(q.x));
    sum += part * (stem * 0.8 + barbs * 0.7) * smoothstep(0.7, 0.2, length(q));
    p = p * 1.9 + 3.7; part *= 0.66;
  }
  return sum;
}
vec2 cracks(vec2 at) {
  vec2 cell = floor(at), f = fract(at), nearest, toNearest;
  float best = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(i, j), r = g + chance2(cell + g) - f;
    if (dot(r, r) < best) { best = dot(r, r); toNearest = r; nearest = g; }
  }
  float edge = 9.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = nearest + vec2(i, j), r = g + chance2(cell + g) - f, d = r - toNearest;
    if (dot(d, d) > 1e-4) edge = min(edge, dot(0.5 * (toNearest + r), normalize(d)));
  }
  return vec2(edge, chance(cell + nearest));
}
void main() {
  vec2 spot = spotAt(), at = spot / uFont, on = spot / uScreen;
  vec4 ink = inkAt(spot);
  float depth = words(spot);
  float broken = texture(uBreak, vAt).r;
  float freeze = smoothstep(0.0, 1.0, (uAge - 1.1 - ink.b * 1.4) / 1.5);
  // Frost comes from the frame inwards, and leaves the middle of the glass clearer.
  float frame = min(min(on.x, 1.0 - on.x) * uScreen.x, min(on.y, 1.0 - on.y) * uScreen.y) / uFont;
  float creep = smoothstep(0.0, 1.0, uAge / 2.6) * 1.35;
  float feather = ferns(at * 1.75, 3.0);
  float thick = clamp(1.12 - frame * 2.5 / max(creep, 0.01) + 0.5 * (fbm3(at * 2.2) - 0.5), 0.0, 1.0);
  float aura = exp(min(depth, 0.0) / (uFont * 0.13)) * freeze;
  thick = max(thick, 0.05 * creep) + aura * 0.13;
  float frost = clamp(thick * (0.28 + 1.05 * feather) + thick * thick * 0.24, 0.0, 1.0);
  vec2 blur = (vec2(noise(at * 60.0), noise(at * 60.0 + 9.0)) - 0.5) * 0.035 * frost;
  vec3 outside = street(on + blur);
  vec3 white = vec3(0.6, 0.78, 0.97) * (0.4 + 0.75 * feather) + vec3(0.2, 0.12, 0.06) * exp(-abs(on.y - 0.74) * 5.0);
  vec3 picture = mix(outside, white, frost * 0.74);
  picture += vec3(0.8, 0.92, 1.0) * step(0.986, chance(floor(spot / 1.6))) * frost * pow(0.5 + 0.5 * sin(uTime * 1.6 + spot.x * 0.4 + spot.y), 8.0) * 0.8;

  // Clear ice, thick in the middle, that bends what is behind it.
  float inside = sharp(depth - uFont * 0.05 * (1.0 - freeze)) * step(0.001, freeze);
  picture *= 1.0 - 0.45 * smoothstep(-uFont * 0.05, uFont * 0.01, words(spot - uFont * vec2(0.012, 0.028))) * freeze;
  if (inside < 0.001) { colour = vec4(picture, 1.0); return; }
  float round = clamp(depth / (uFont * 0.05), 0.0, 1.0);
  vec2 deeper = inward(spot, uFont * 0.011);
  vec2 wavy = vec2(noise(at * 9.0), noise(at * 9.0 + 4.0)) - 0.5;
  vec2 lean = deeper * pow(max(1e-6, 1.0 - round), 1.4) * 1.35 + wavy * 0.3;
  vec2 plate = cracks(at * 9.5 + 0.8 * wavy);
  float gap = smoothstep(0.12, 0.62, broken);
  vec2 piece = (vec2(chance(plate.y * 91.0), chance(plate.y * 57.0)) - 0.5);
  lean += piece * gap * 1.4;
  vec3 facing = normalize(vec3(-lean, 0.75));
  vec3 behind;
  behind.r = street(on - lean * 0.075).r; behind.g = street(on - lean * 0.083).g; behind.b = street(on - lean * 0.091).b;
  vec3 ice = behind * vec3(0.8, 1.05, 1.25) * 1.5 + vec3(0.1, 0.27, 0.42) * (0.6 + 0.5 * round);
  float milky = smoothstep(0.46, 0.75, fbm(at * 5.0 + 3.0)) * smoothstep(0.35, 1.0, round);
  ice = mix(ice, vec3(0.62, 0.8, 0.95), milky * 0.42);
  // Bubbles that were caught on their way up, and old white cracks.
  vec2 bub = at * vec2(19.0, 13.0), id = floor(bub);
  float seed = chance(id + 11.0), ballAt = length((fract(bub) - 0.3 - 0.4 * chance2(id)) * vec2(1.0, 1.5)), size = 0.05 + 0.16 * fract(seed * 7.0);
  float bubble = step(0.62, seed) * smoothstep(size, size * 0.8, ballAt);
  ice += vec3(0.75, 0.9, 1.0) * bubble * (0.16 + 0.7 * smoothstep(size * 0.5, size, ballAt)) * round;
  vec2 old = cracks(at * 3.1 + wavy * 0.35 + 8.0);
  float vein = exp(-old.x * 95.0) * smoothstep(0.3, 0.6, noise(at * 5.0));
  float fresh = exp(-plate.x * 42.0) * gap * 1.5 + 0.3 * gap * step(0.55, plate.y);
  ice += vec3(0.8, 0.93, 1.0) * (vein * 0.55 + fresh);
  // Light on the edges.
  float edge = pow(max(1e-6, 1.0 - round), 2.2);
  ice += vec3(0.75, 0.92, 1.0) * edge * (0.5 + 1.3 * pow(max(0.0, dot(facing, normalize(vec3(-0.5, -0.75, 0.45)))), 3.0));
  ice += vec3(1.0, 0.6, 0.28) * edge * pow(max(0.0, dot(facing, normalize(vec3(0.4, 0.85, 0.3)))), 3.0) * 0.6;
  ice += vec3(1.0) * pow(max(0.0, dot(facing, normalize(vec3(-0.34, -0.5, 0.85)))), 50.0) * 0.9;
  float gone = smoothstep(0.85, 1.1, broken) * step(0.35, plate.y);
  picture = mix(picture, ice, inside * (1.0 - gone * 0.85));
  colour = vec4(picture, 1.0);
}`;

/** Splinters that fall. */
export const SPLINTER_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
void main() {
  float a = 0.75 + 0.2 * sin(vKind.x * 40.0), b = 0.7 + 0.25 * sin(vKind.x * 90.0);
  float edge = min(min(a - vAt.x - vAt.y * 0.45, b + vAt.x * 0.9 - vAt.y * 0.3), 0.72 + vAt.y - vAt.x * 0.25);
  float solid = smoothstep(0.0, 0.09, edge);
  float flash = pow(0.5 + 0.5 * sin(vKind.y), 5.0);
  vec3 ice = vec3(0.35, 0.6, 0.85) * (0.4 + 0.5 * smoothstep(0.4, 0.0, edge)) + vec3(0.9, 0.97, 1.0) * flash;
  colour = vec4(ice, 0.62) * solid * vKind.z;
}`;
