import { COVER, INK } from '../shared/glsl.js';

/**
 * A city from a plane at night, seen at an angle, with towers that stand up. The words are
 * squares and avenues full of light between them.
 */
export const CITY_FRAGMENT = `${COVER}${INK}
#define uOuts uTaps
const int FLOORS = 12;
/** 1 with power, 0 without. It goes out from the finger, and comes back block by block. */
float power(vec2 block, float seed) {
  float on = 1.0;
  for (int i = 0; i < 4; i++) {
    float far = length(block - uOuts[i].xy) / uFont, age = uOuts[i].z;
    float off = age - far * 0.55, back = age - 2.1 - far * 0.75 - seed * 0.9;
    if (far > 1.25 + 0.4 * seed || off < 0.0) continue;
    float flick = off < 0.22 ? step(0.5, chance(floor(uTime * 26.0) + seed * 50.0)) : 0.0;
    if (back > 0.0) flick = back < 0.25 ? step(0.45, chance(floor(uTime * 22.0) + seed * 90.0)) : 1.0;
    on = min(on, flick);
  }
  return on;
}
/** Screen to ground, where a block is 1 wide. Further away it all gets smaller. */
vec2 ground(vec2 spot) {
  vec2 p = (spot - vec2(0.5 * uScreen.x, 0.0)) / uScreen.y;
  float away = 1.0 / (0.62 + 0.55 * p.y);
  float blocks = 6.4 * min(1.6, uScreen.y / (uFont * 2.18));
  return turn(0.36) * (vec2(p.x * away, -away * 1.55) * blocks) + vec2(uTime * 0.012, 20.0);
}
float riverAt(vec2 g) { vec2 r = turn(-0.36) * (g - vec2(uTime * 0.012, 20.0)); return r.y + 8.55 - 0.5 * sin(r.x * 0.42 + 0.6) - 0.16 * sin(r.x * 1.1); }
/** How tall the house here is, from 0 to 1. */
float towerAt(vec2 g, float depth, out float seed) {
  vec2 id = floor(g), f = fract(g);
  seed = 0.0;
  if (min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) < 0.105 || depth > -0.018) return 0.0;
  float parts = 2.0 + step(0.55, chance(id + 4.0));
  vec2 sub = floor(f * parts), h = fract(f * parts) - 0.5;
  seed = chance(id * 7.3 + sub * 1.7);
  if (chance(id + 11.0) > 0.92 || max(abs(h.x), abs(h.y)) > 0.41) return 0.0;
  float center = 0.45 + 0.55 * noise(id * 0.31 + 3.0);
  return (0.12 + 0.88 * pow(max(1e-6, seed), 2.6)) * center * smoothstep(-0.015, -0.3, depth);
}
/** Cars: lights that go both ways along a street. */
vec3 cars(float along, float across, float seed, float busy) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    float side = i == 0 ? -1.0 : 1.0, x = along * 7.0 * side - uTime * (0.7 + 0.35 * chance(seed + float(i))), id = floor(x), f = fract(x) - 0.2 - 0.6 * chance(id + seed);
    float there = step(1.0 - busy, chance(id * 1.7 + seed * 3.0 + float(i)));
    vec2 d = vec2(f / 0.2, (across - side * 0.4) / 0.3);
    sum += (i == 0 ? vec3(1.0, 0.86, 0.66) : vec3(1.0, 0.1, 0.04)) * there * near(length(d), 1.0);
  }
  return sum;
}
vec3 lampColour(float n) { return n < 0.62 ? vec3(1.0, 0.62, 0.25) : n < 0.88 ? vec3(1.0, 0.86, 0.66) : n < 0.96 ? vec3(0.6, 0.82, 1.0) : vec3(1.0, 0.32, 0.5); }
/** Small lights, scattered. */
vec3 crowdOfLights(vec2 at, float seed) {
  vec2 id = floor(at), f = fract(at) - 0.5, off = (chance2(id + seed) - 0.5) * 0.6;
  float n = chance(id + seed * 3.0), wink = 0.7 + 0.3 * sin(uTime * (0.7 + 2.0 * n) + n * 60.0);
  return lampColour(fract(n * 7.0)) * near(length(f - off), 0.17 + 0.13 * n) * (0.35 + 1.5 * n * n) * wink;
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen;
  float size = uScreen.y * 0.085 * (0.62 + 0.55 * at.y);
  vec4 ink = inkAt(spot);
  float depth = words(spot) / uFont;
  vec3 light = vec3(0.0);
  // Looks from the top of the highest tower down, until something is hit.
  float seed = 0.0, hit = -1.0, tall = 0.0; vec2 g = ground(spot), base = spot;
  for (int i = 0; i <= FLOORS; i++) {
    float h = 1.0 - float(i) / float(FLOORS);
    base = spot + vec2(0.0, h * size); g = ground(base);
    tall = towerAt(g, words(base) / uFont, seed);
    if (tall > 0.0 && tall >= h) { hit = h; break; }
  }
  vec2 id = floor(g), f = fract(g);
  float block = chance(id), woke = step(block * 1.5 + 0.2, uAge), wet = riverAt(g);
  float on = power(base, block) * woke, haze = smoothstep(0.75, -0.1, at.y);
  float isRiver = step(-1.0, wet) * step(wet, 0.0);
  if (hit >= 0.0 && isRiver < 0.5) {
    float roof = step(tall - hit, 1.01 / float(FLOORS));
    float up = hit + (tall - hit) * 0.5;
    vec3 stone = mix(vec3(0.012, 0.016, 0.034), vec3(0.036, 0.04, 0.07), fract(seed * 9.0));
    if (roof > 0.5) {
      light = stone * 1.15;
      light += vec3(1.0, 0.06, 0.03) * step(0.86, seed) * near(length(fract(f * 2.0) - 0.5), 0.09) * 2.5 * step(fract(uTime * 0.5 + seed * 5.0), 0.35) * on;
    } else {
      // Its front, with rows of windows.
      vec2 w = vec2((spot.x / size) * 15.0, (spot.y / size) * 13.0), wid = floor(w) + floor(seed * 90.0), wf = fract(w) - 0.5;
      float n = chance(wid + id), lit = step(0.5 + 0.22 * fract(seed * 5.0), n);
      vec3 warm = fract(seed * 13.0) > 0.76 ? vec3(0.6, 0.82, 1.0) : vec3(1.0, 0.68, 0.34);
      light = stone * 0.55 + warm * lit * step(abs(wf.x), 0.3) * step(abs(wf.y), 0.27) * (0.2 + 0.95 * fract(n * 17.0)) * on;
      light += vec3(0.5, 0.22, 0.06) * exp(-hit * 9.0) * 0.18 * on;
    }
  } else if (isRiver > 0.5) {
    float bridge = abs(abs(fract(g.x / 5.0 + 0.2) - 0.5) - 0.17) * 5.0;
    float shiver = noise(vec2(spot.x / size * 9.0, spot.y / size * 3.0 - uTime * 0.7)), col = noise(vec2(spot.x / size * 3.2, 3.0));
    light = vec3(0.003, 0.009, 0.024);
    light += lampColour(fract(col * 5.0)) * smoothstep(0.5, 0.85, col) * smoothstep(0.42, 0.8, shiver) * (exp(wet * 4.0) + 0.6 * exp(-(wet + 1.0) * 3.0)) * 0.5 * on;
    float deck = step(bridge, 0.13);
    light = mix(light, vec3(0.03, 0.026, 0.03) + cars(g.y, (fract(g.x / 5.0 + 0.2) < 0.5 ? 1.0 : -1.0) * bridge / 0.13, 3.0, 0.7) + vec3(1.0, 0.7, 0.35) * near(bridge - 0.115, 0.025) * step(0.4, fract(g.y * 9.0)) * 1.5, deck);
  } else {
    float edgeX = min(f.x, 1.0 - f.x), edgeY = min(f.y, 1.0 - f.y), street = min(edgeX, edgeY), wide = 0.075;
    float park = step(0.92, chance(id + 11.0)) * step(wide, street);
    light = vec3(0.008, 0.01, 0.018) + park * (vec3(0.004, 0.018, 0.01) + vec3(0.015, 0.04, 0.018) * noise(g * 34.0));
    light += crowdOfLights(g * 9.0, 4.0) * park * 0.16 * on;
    float road = smoothstep(wide * 1.35, wide * 0.5, street);
    bool isX = edgeY < edgeX;
    float along = isX ? g.x : g.y, line = isX ? floor(g.y + 0.5) : floor(g.x + 0.5) + 50.0, across = (isX ? g.y - floor(g.y + 0.5) : g.x - floor(g.x + 0.5)) / wide;
    float big = step(0.68, chance(line * 3.7));
    vec3 sodium = vec3(1.0, 0.46, 0.12) * road * (0.13 + 0.2 * near(fract(along * 5.0) - 0.5, 0.2)) * (0.55 + 1.5 * big);
    light += (sodium + cars(along, across, line, 0.28 + 0.4 * big) * (0.5 + 0.5 * big)) * on;
    light += vec3(1.0, 0.7, 0.4) * near(wet, 0.03) * step(0.4, fract(g.x * 7.0)) * 0.9;
  }
  // The words.
  if (depth > -0.018) {
    float shown = smoothstep(0.0, 0.05, (uAge - 1.0 - ink.b * 1.9) * 0.5 - 0.1 * chance(floor(spot / (uFont * 0.03))));
    float row = chance(floor(spot / (uFont * 0.08))), rowOn = power(spot, row) * shown;
    float deep = smoothstep(0.0, 0.03, depth);
    vec3 bright = vec3(1.0, 0.5, 0.15) * (0.26 + 0.24 * deep);
    bright += (crowdOfLights(spot / uFont * 52.0, 1.0) * 1.5 + crowdOfLights(spot / uFont * 86.0 + 0.4, 2.0) * 0.85) * (0.6 + 0.6 * deep);
    // A string of lamps around every letter, and traffic that circles inside of it.
    float beads = smoothstep(0.35, 0.75, noise(spot / uFont * 74.0));
    bright += vec3(1.0, 0.84, 0.58) * near(depth - 0.004, 0.0046) * (0.75 + 1.5 * beads);
    bright += vec3(1.0, 0.95, 0.86) * near(depth - 0.02, 0.0045) * step(0.62, noise(vec2(atan(inward(spot, 3.0).y, inward(spot, 3.0).x) * 3.0 - uTime * 2.2, ink.g * 7.0 + spot.x / uFont * 6.0))) * 1.2;
    vec3 empty = vec3(0.007, 0.009, 0.018);
    light = mix(vec3(0.004, 0.005, 0.01), mix(empty, bright, rowOn), smoothstep(-0.003, 0.002, depth));
  }
  // Haze far away, and thin clouds below us.
  light = mix(light, vec3(0.05, 0.037, 0.06), haze * 0.5 * step(depth, 0.0));
  float cloud = smoothstep(0.52, 0.85, fbm(spot / uScreen.y * vec2(1.7, 2.9) + vec2(uTime * 0.021, 0.0)));
  light = mix(light, vec3(0.085, 0.066, 0.092), cloud * 0.6 * smoothstep(-0.01, -0.12, depth));
  // A plane under us, with lights that blink.
  float t = fract(uTime / 23.0 + 0.62), ratio = uScreen.x / uScreen.y;
  vec2 way = normalize(vec2(1.3 * ratio, -0.11)), d = (spot - vec2(mix(-0.12, 1.12, t), 0.17 - 0.09 * t) * uScreen) / (uScreen.y * 0.028);
  vec2 b = vec2(dot(d, way), dot(d, vec2(-way.y, way.x)));
  float body = smoothstep(0.1, 0.07, abs(b.y)) * step(abs(b.x), 1.0), wing = smoothstep(0.03, 0.0, abs(b.x + abs(b.y) * 0.55 - 0.2) - 0.13) * step(abs(b.y), 1.05), tail = smoothstep(0.03, 0.0, abs(b.x + abs(b.y) * 0.5 + 0.8) - 0.07) * step(abs(b.y), 0.4);
  light = mix(light, vec3(0.22, 0.25, 0.32), max(body, max(wing, tail)));
  light += vec3(1.0, 0.08, 0.05) * near(length(b - vec2(-0.35, -1.0)), 0.13) * 2.4 + vec3(0.1, 1.0, 0.25) * near(length(b - vec2(-0.35, 1.0)), 0.13) * 2.0 + vec3(1.0) * near(length(b + vec2(0.95, 0.0)), 0.2) * step(fract(uTime * 0.9), 0.1) * 4.0;
  colour = vec4(light, 1.0);
}`;
