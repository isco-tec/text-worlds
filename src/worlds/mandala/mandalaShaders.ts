import { COVER, INK } from '../shared/glsl.js';

/** How many figures there are to open, one after another. */
export const FIGURES = 5;

/** Each figure is the distance to its nearest line, in parts of its own size. */
const FIGURE_SHAPES = `
const float TURN = 6.2831853;
vec2 fold(vec2 at, float sides) {
  float slice = TURN / sides, way = atan(at.y, at.x);
  way = abs(mod(way + slice * 0.5, slice) - slice * 0.5);
  return length(at) * vec2(cos(way), sin(way));
}
float line(vec2 at, vec2 a, vec2 b) { vec2 p = at - a, d = b - a; return length(p - d * clamp(dot(p, d) / dot(d, d), 0.0, 1.0)); }
float ring(vec2 at, vec2 middle, float size) { return abs(length(at - middle) - size); }
/** Circles on a grid of triangles, each through the middles of the ones around it. */
float flower(vec2 at, float size) {
  vec2 step1 = vec2(1.0, 0.0) * size, step2 = vec2(0.5, 0.8660254) * size;
  float b = floor(at.y / step2.y), a = floor((at.x - b * step2.x) / size);
  float best = 1e3;
  for (int j = -1; j <= 2; j++) for (int i = -2; i <= 2; i++)
    best = min(best, ring(at, (a + float(i)) * step1 + (b + float(j)) * step2, size));
  return best;
}
float seedOfLife(vec2 at) {
  float best = min(ring(at, vec2(0), 0.98), ring(at, vec2(0), 0.94));
  if (length(at) < 0.94) best = min(best, flower(at, 0.235));
  return best;
}
/** Thirteen circles, and a line between every two of them. */
float metatron(vec2 at) {
  // By symmetry only one slice of twelve is worked out, with every line that runs through it.
  vec2 p = fold(at.yx, 6.0);
  float best = ring(at, vec2(0), 0.16);
  best = min(best, min(ring(p, vec2(0.34, 0), 0.16), ring(p, vec2(0.7, 0), 0.16)));
  vec2 a = vec2(0.7, 0), b = 0.7 * vec2(0.5, 0.8660254), c = 0.7 * vec2(-0.5, 0.8660254), d = b * vec2(1, -1);
  best = min(best, min(line(p, a, b), min(line(p, a, c), line(p, b, d))));
  best = min(best, min(line(p, vec2(0), a), min(line(p, a * 0.486, b * 0.486), line(p, a * 0.486, c * 0.486))));
  best = min(best, min(line(p, b * 0.486, d * 0.486), min(line(p, a, b * 0.486), line(p, b, a * 0.486))));
  best = min(best, min(line(p, a, c * 0.486), line(p, b, d * 0.486)));
  best = min(best, min(line(p, c, a * 0.486), line(p, d, b * 0.486)));
  return min(best, min(ring(at, vec2(0), 0.98), ring(at, vec2(0), 0.9)));
}
/** Triangles up and down, one inside the other, in two rings of petals. */
float yantra(vec2 at) {
  float best = 1e3;
  for (int i = 0; i < 9; i++) {
    float n = float(i), size = 0.57 - n * 0.05, side = mod(n, 2.0) * 2.0 - 1.0;
    vec2 p = vec2(at.x, at.y * side + (mod(n * 3.0, 4.0) - 1.5) * 0.028);
    p = fold(vec2(p.y, p.x), 3.0);
    best = min(best, abs(p.x - size * 0.5));
  }
  best = length(at) > 0.62 ? 1e3 : best;
  float far = length(at), way = atan(at.y, at.x);
  best = min(best, min(ring(at, vec2(0), 0.64), ring(at, vec2(0), 0.785)));
  float inner = 0.655 + 0.115 * pow(max(1e-6, abs(cos(way * 4.0))), 0.55), outer = 0.8 + 0.14 * pow(max(1e-6, abs(cos(way * 8.0))), 0.55);
  best = min(best, min(abs(far - inner) * 0.8, abs(far - outer) * 0.7));
  return min(best, ring(at, vec2(0), 0.98));
}
/** Circles through one point, which make a ring you could put a finger through. */
float torus(vec2 at) {
  vec2 p = fold(at, 24.0);
  float best = 1e3;
  for (int i = -7; i <= 7; i++) {
    float way = float(i) * TURN / 24.0;
    best = min(best, ring(p, 0.485 * vec2(cos(way), sin(way)), 0.485));
  }
  return min(best, ring(at, vec2(0), 0.985));
}
/** Stars of twelve points, each turned a little further than the one around it. */
float stars(vec2 at) {
  float best = ring(at, vec2(0), 0.98);
  for (int i = 0; i < 5; i++) {
    float size = 0.95 * pow(0.7, float(i));
    vec2 p = fold(at * turn(float(i) * 0.26), 12.0);
    vec2 a = size * vec2(1, 0), b = size * 0.62 * vec2(cos(TURN / 24.0), sin(TURN / 24.0));
    best = min(best, min(line(p, a, b), line(p, b, size * 0.7 * vec2(1, 0))));
    best = min(best, ring(p, a * 0.84, size * 0.05));
  }
  return best;
}
float figure(int which, vec2 at) {
  if (which == 0) return seedOfLife(at);
  if (which == 1) return metatron(at);
  if (which == 2) return yantra(at);
  if (which == 3) return torus(at);
  return stars(at);
}`;

export const MANDALA_FRAGMENT = `${COVER}${INK}${FIGURE_SHAPES}
uniform vec2 uSpan; // half the width and height of the words
uniform float uFigure, uFigureBefore, uOpen;
const vec3 GOLD = vec3(1.0, 0.63, 0.23);
/** A line of light as wide as a hair. */
float hair(float far, float wide) { return clamp(1.25 - far / wide, 0.0, 1.0); }
void main() {
  vec2 spot = spotAt();
  // Wide enough for the longest word to stand inside of the ring.
  float size = max(min(uScreen.x, uScreen.y * 1.25) * 0.47, uSpan.x * 1.13);
  vec2 from = (spot - uScreen * 0.5) / size;
  float far = length(from), way = atan(from.y, from.x);
  float breath = 0.5 + 0.5 * sin(uTime * 0.42);
  vec3 sky = mix(vec3(0.03, 0.022, 0.1), vec3(0.006, 0.006, 0.026), smoothstep(0.0, 1.7, far));
  sky += vec3(0.09, 0.045, 0.2) * exp(-far * far * (2.6 - breath)) * (0.5 + 0.4 * breath);
  sky += vec3(0.02, 0.035, 0.09) * fbm3(from * 2.2 + uTime * 0.02) * (0.6 + 0.4 * breath);
  float star = chance2(floor(spot / 3.0)).x;
  sky += vec3(0.5, 0.45, 0.65) * step(0.9985, star) * (0.4 + 0.6 * sin(uTime * (1.0 + star * 900.0 - 898.0) + star * 1e4)) * 0.5;

  float hairline = 0.9 / size + 0.6 / (size * uRatio);
  // The first circle is drawn by a point of light, and everything else opens from the middle.
  float drawn = clamp(uAge / 1.3, 0.0, 1.0);
  float lead = mod(way + 1.5707963 + TURN, TURN) / TURN;
  float circle = hair(abs(far - 0.98), hairline * 1.4) * step(lead, drawn);
  float pen = near(length(from - 0.98 * vec2(sin(drawn * TURN), -cos(drawn * TURN))), 0.012) * step(uAge, 1.4);
  float edge = uOpen * 1.25;
  float slow = uTime * 0.045;
  float outer = figure(int(uFigure), from * turn(slow));
  float past = figure(int(uFigureBefore), from * turn(slow));
  float isNew = smoothstep(edge, edge - 0.03, far);
  float lines = mix(hair(past, hairline) * step(0.001, uFigureBefore + 1.0), hair(outer, hairline), isNew);
  float front = near(far - edge, 0.03) * step(uOpen, 0.99);
  lines += front * hair(outer, hairline * 3.0) * 1.4;
  // Wider and slower ones, behind it.
  float wide = torus(from * turn(-slow * 0.6) / 2.1);
  float around = hair(wide * 2.1, hairline) * smoothstep(0.98, 1.1, far) * 0.3 * smoothstep(1.5, 4.0, uAge);
  float pulse = 0.75 + 0.45 * near(fract(far * 0.6 - uTime * 0.11) - 0.5, 0.12);

  float depth = words(spot);
  vec4 ink = inkAt(spot);
  float come = smoothstep(0.0, 1.0, (uAge - 2.0 - ink.b * 1.5) / 0.9);
  float inside = sharp(depth) * come;
  float shade = smoothstep(uFont * -0.13, 0.0, depth) * come;
  vec3 light = sky + GOLD * (lines * 0.62 * pulse * (1.0 - 0.8 * shade) + around + circle * 0.7 + pen * 6.0 + front * 0.05);

  // Inside the letters the lines are so close that they turn into gold.
  vec2 grid = (spot - uScreen * 0.5) / (uFont * 0.052) * turn(-slow * 0.5);
  float petals = flower(grid, 1.0);
  float tile = 1.15 / (uFont * 0.052);
  float lace = hair(petals, tile * 1.2);
  vec2 slope = inward(spot, 1.5);
  float rim = near(depth - uFont * 0.006, uFont * 0.006 + 0.7);
  float sheen = pow(0.5 + 0.5 * sin(dot(spot, vec2(0.9, 0.55)) / uFont * 3.2 - uTime * 0.8), 6.0);
  vec3 leaf = GOLD * vec3(0.95, 0.72, 0.5) * (0.17 + 0.16 * smoothstep(0.0, uFont * 0.05, depth)) * (0.6 + 1.3 * petals);
  leaf += vec3(1.0, 0.74, 0.36) * (lace * 0.62 + rim * 1.0 + sheen * 0.3);
  leaf *= 0.92 + 0.3 * dot(slope, vec2(0.5, 0.8));
  float flash = near(uAge - 2.0 - ink.b * 1.5 - 0.35, 0.22);
  for (int i = 0; i < 4; i++) flash += near(length(spot - uTaps[i].xy) / uFont - uTaps[i].z * 1.7, 0.16) * exp(-uTaps[i].z * 1.1);
  light = mix(light, leaf * (1.0 + flash * 1.1), inside);
  light += GOLD * flash * (1.0 - inside) * near(min(depth, 0.0), uFont * 0.05) * 0.35;
  light += GOLD * uHand.z * near(length(spot - uHand.xy), uFont * 0.42) * (0.06 + 0.9 * lines + inside * 0.35);
  colour = vec4(light, 1.0);
}`;
