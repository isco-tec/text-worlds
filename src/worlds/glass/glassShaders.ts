import { COVER, INK } from '../shared/glsl.js';

/** Where the window ends, and where the sun is behind it. */
const CHURCH = `
const vec2 SUN = vec2(0.62, 0.2);
const float FLOOR = 0.875;
/** Above 0 inside the opening in the wall, in screen pixels. */
float opening(vec2 spot) {
  vec2 half1 = vec2(min(uScreen.x * 0.475, uScreen.y * 1.35), uScreen.y * 0.4);
  float x = abs(spot.x - 0.5 * uScreen.x), spring = uScreen.y * 0.4, top = uScreen.y * 0.035, sill = uScreen.y * 0.8;
  float walls = min(half1.x - x, sill - spot.y);
  if (spot.y > spring) return walls;
  // Two arcs that meet in a point.
  vec2 q = vec2(x / half1.x, (spring - spot.y) / (spring - top));
  return (1.0 - length(vec2(q.x * 0.86 + 0.14 * q.x * q.x, q.y))) * min(half1.x, spring - top) * 0.9;
}`;

export const WINDOW_FRAGMENT = `${COVER}${INK}${CHURCH}
/** Pieces of glass: how far to the lead, and the middle of the piece. */
vec3 pieceAt(vec2 at) {
  vec2 cell = floor(at), f = fract(at), way = vec2(0.0), to = vec2(0.0); float best = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = vec2(x, y), r = c + 0.12 + 0.76 * chance2(cell + c) - f; float d = dot(r, r);
    if (d < best) { best = d; to = r; way = c; }
  }
  float edge = 9.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 c = way + vec2(x, y), r = c + 0.12 + 0.76 * chance2(cell + c) - f;
    if (dot(to - r, to - r) > 0.0001) edge = min(edge, dot(0.5 * (to + r), normalize(r - to)));
  }
  return vec3(edge, at + to);
}
vec3 warm(float letter, float n) {
  float k = mod(letter, 5.0);
  vec3 a = k < 0.5 ? vec3(1.0, 0.5, 0.02) : k < 1.5 ? vec3(1.0, 0.03, 0.03) : k < 2.5 ? vec3(1.0, 0.72, 0.06) : k < 3.5 ? vec3(1.0, 0.3, 0.05) : vec3(1.0, 0.05, 0.28);
  vec3 b = k < 0.5 ? vec3(1.0, 0.36, 0.04) : k < 1.5 ? vec3(0.95, 0.1, 0.12) : k < 2.5 ? vec3(1.0, 0.55, 0.08) : k < 3.5 ? vec3(1.0, 0.6, 0.12) : vec3(1.0, 0.2, 0.3);
  return mix(a, b, n);
}
vec3 cool(float n) {
  return n < 0.4 ? vec3(0.03, 0.13, 0.62) : n < 0.62 ? vec3(0.02, 0.3, 0.68) : n < 0.78 ? vec3(0.2, 0.06, 0.58) : n < 0.93 ? vec3(0.01, 0.4, 0.42) : vec3(0.36, 0.05, 0.5);
}
/** 1 where the glass is whole. It breaks from the tap outward, and grows back from the lead. */
float whole(vec2 middle, float edge, float seed, out float hot) {
  float glass = 1.0; hot = 0.0;
  for (int i = 0; i < 4; i++) {
    float far = length(middle - uTaps[i].xy) / uFont, age = uTaps[i].z - far * 0.22, back = age - 2.3 - far * 1.1 - seed * 0.7;
    if (far > 0.3 + 0.2 * seed || age < 0.0 || back > 1.1) continue;
    float line = back * 0.55;
    glass = min(glass, back < 0.0 ? 0.0 : smoothstep(0.02, -0.02, edge - line));
    if (back > 0.0) hot = max(hot, near(edge - line, 0.07) * smoothstep(1.1, 0.7, back));
  }
  return glass;
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen; vec3 light;
  float open = opening(spot), small = min(uScreen.x, uScreen.y);
  float glare = exp(-length((at - SUN) * vec2(uScreen.x / uScreen.y, 1.0)) * 1.75);
  if (open > 0.0) {
    vec4 ink = inkAt(spot); float depth = words(spot) / uFont, letter = floor(ink.g + 0.5); bool isLetter = depth > 0.0;
    float size = isLetter ? uFont * 0.094 : uFont * 0.165;
    vec2 grid = spot / size + (isLetter ? letter * 17.0 : 0.0);
    if (!isLetter) grid += 0.35 * vec2(noise(grid * 0.4), noise(grid * 0.4 + 9.0));
    vec3 piece = pieceAt(grid); vec2 middle = spot + (piece.yz - grid) * size; float seed = chance(floor(piece.yz * 7.0));
    float edge = piece.x * size / uFont, wide = isLetter ? 0.0036 : 0.0052;
    // Glass blown by hand: streaks, bubbles, and never quite the same light.
    vec2 streak = turn(seed * 6.0) * spot / uFont;
    float flow = 0.62 + 0.62 * fbm3(streak * vec2(7.0, 34.0)) * (0.7 + 0.6 * noise(streak * 5.0));
    vec2 b = spot / uFont * 46.0, bid = floor(b); float bubble = near(length(fract(b) - 0.3 - 0.4 * chance2(bid)), 0.12) * step(0.86, chance(bid));
    vec3 tint = isLetter ? warm(letter, seed) * (0.5 + 0.42 * seed) : cool(seed) * (0.3 + 0.42 * chance(seed * 9.0));
    float cloud = 0.78 + 0.34 * fbm3(at * 2.0 + vec2(uTime * 0.05, 0.0));
    vec3 pane = tint * flow * (0.5 + 2.3 * glare) * cloud * (1.0 + 0.6 * bubble);
    pane *= 0.62 + 0.38 * smoothstep(0.0, 0.02, edge);
    // The light comes to one piece after another.
    float order = isLetter ? 0.9 + 1.7 * ink.b + 0.4 * seed : 0.15 + 1.5 * length(middle / uScreen - SUN) + 0.5 * seed;
    float lit = smoothstep(0.0, 0.5, uAge - order);
    pane *= 0.02 + lit * (1.0 + 1.6 * exp(-max(0.0, uAge - order) * 3.0));
    float hot, glass = whole(middle, piece.x, seed, hot);
    vec3 sky = mix(vec3(1.0, 0.94, 0.8), vec3(0.55, 0.75, 1.0), smoothstep(0.1, 0.8, length(at - SUN))) * (0.9 + 1.5 * glare) * (0.8 + 0.35 * fbm3(at * 4.0 + uTime * 0.02));
    light = mix(sky, pane, glass) + vec3(3.0, 1.3, 0.3) * hot;
    // Lead between the pieces, thicker around the letters.
    float lead = smoothstep(wide + 0.002, wide, edge) * max(glass, 0.35), outline = smoothstep(0.0115, 0.0095, abs(depth + 0.001));
    vec3 metal = vec3(0.012, 0.012, 0.016) + vec3(0.1, 0.09, 0.08) * (outline > 0.5 ? smoothstep(0.004, 0.0, abs(depth - 0.003)) : smoothstep(wide * 0.6, 0.0, edge)) * (0.3 + glare);
    light = mix(light, metal, max(lead, outline));
    // Iron bars that hold the window.
    float bar = small * 0.0042, row = abs(fract(at.y * 4.6 + 0.12) - 0.5) / 4.6 * uScreen.y;
    light = mix(light, vec3(0.008), smoothstep(bar, bar * 0.6, row) * step(depth, -0.012));
    light *= smoothstep(0.0, small * 0.012, open);
  } else {
    // Stone blocks around it, worn at the edges.
    vec2 g = spot / small * vec2(6.2, 11.0); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 id = floor(g), f = fract(g);
    float joint = min(min(f.x, 1.0 - f.x) / 6.2, min(f.y, 1.0 - f.y) / 11.0), rough = fbm(spot / small * 21.0);
    vec3 stone = mix(vec3(0.028, 0.026, 0.034), vec3(0.052, 0.046, 0.05), chance(id)) * (0.5 + 1.0 * rough) * (0.45 + 0.55 * smoothstep(0.0, 0.007, joint));
    float reveal = -open / small, ledge = smoothstep(0.034, 0.03, reveal);
    stone = mix(stone, vec3(0.085, 0.075, 0.08) * (0.6 + 0.8 * rough) * (1.0 - 0.7 * smoothstep(0.0, 0.03, reveal)), ledge);
    stone *= 1.0 - 0.6 * smoothstep(0.004, 0.0, abs(reveal - 0.034));
    light = stone * (0.42 + 1.0 * glare);
    if (at.y > FLOOR) {
      float away = 0.12 / (at.y - FLOOR + 0.03); vec2 q = vec2((at.x - 0.5) * uScreen.x / uScreen.y * away * 5.0, away * 5.0), fq = fract(q);
      float slab = min(min(fq.x, 1.0 - fq.x), min(fq.y, 1.0 - fq.y));
      light = vec3(0.04, 0.036, 0.042) * (0.6 + 0.6 * chance(floor(q))) * (0.4 + 0.6 * smoothstep(0.0, 0.05, slab)) * (0.7 + 0.5 * rough);
    }
  }
  colour = vec4(light, 1.0);
}`;

/** Beams through the dust, colors on the floor and on the stone. */
export const BEAMS = `
  vec2 at = spot / uScreen, sun = vec2(0.62, 0.12); vec3 beam = vec3(0.0);
  float shake = chance(gl_FragCoord.xy);
  for (int i = 0; i < 14; i++) {
    float k = (float(i) + shake) / 14.0; vec2 from = mix(at, sun, k * 0.62);
    beam += texture(uGlow0, vec2(from.x, 1.0 - from.y)).rgb * (1.0 - 0.75 * k);
  }
  float smoke = 0.45 + 0.9 * fbm3(vec2(at.x * 3.0 - uTime * 0.03, at.y * 4.0 + uTime * 0.02));
  light += beam / 14.0 * smoke * 0.42 * smoothstep(0.0, 0.5, at.y);
  float floor1 = smoothstep(0.86, 0.9, at.y);
  if (floor1 > 0.0) {
    float down = (at.y - 0.87) / 0.13; vec2 from = vec2(at.x + (at.x - sun.x) * -0.1 * down, 0.78 - down * 0.6);
    light += texture(uGlow1, vec2(from.x, 1.0 - from.y)).rgb * floor1 * 0.62 * (0.62 + 0.38 * noise(spot * 0.11));
  }
  vec2 g = at * vec2(uScreen.x / uScreen.y, 1.0) * 21.0 + vec2(uTime * 0.09, -uTime * 0.06 + sin(uTime * 0.2)), id = floor(g);
  float mote = near(length(fract(g) - 0.25 - 0.5 * chance2(id)), 0.045) * step(0.6, chance(id));
  light += mote * (texture(uGlow1, vAt).rgb * 1.4 + 0.05) * (0.5 + 0.5 * sin(uTime * 1.4 + chance(id + 4.0) * 40.0));
`;

export const SHARD_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
void main() {
  float s = vKind.x; vec2 a = vAt;
  float d = max(max(a.y - 0.75, -a.y * 0.6 + a.x * (0.9 + s * 0.4) - 0.5), -a.y * 0.5 - a.x * (1.2 - s * 0.5) - 0.42);
  float solid = smoothstep(0.05, -0.05, d) * vKind.z;
  vec3 tint = s < 0.3 ? vec3(1.0, 0.6, 0.1) : s < 0.55 ? vec3(1.0, 0.12, 0.1) : s < 0.8 ? vec3(0.08, 0.3, 0.9) : vec3(1.0, 0.35, 0.5);
  float flash = pow(0.5 + 0.5 * sin(vKind.y * 3.0), 10.0);
  vec3 light = tint * (0.35 + 0.5 * smoothstep(-0.14, 0.0, d)) + vec3(1.0, 0.95, 0.85) * flash * 1.8;
  colour = vec4(light * solid, solid * 0.8);
}`;
