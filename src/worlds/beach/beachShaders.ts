import { COVER, GRAIN, INK } from '../shared/glsl.js';
import { BINS, TALLEST } from './Tide.js';

/** The line that the pointer draws in the sand: how deep it is at each place. */
export const TRAIL_FRAGMENT = `${COVER}
uniform sampler2D uBefore;
uniform vec4 uLine; // from here to there
uniform float uPress, uFade, uReach;
void main() {
  vec2 spot = spotAt(), way = uLine.zw - uLine.xy;
  float along = clamp(dot(spot - uLine.xy, way) / max(dot(way, way), 1e-4), 0.0, 1.0);
  float far = length(spot - uLine.xy - way * along) / (uFont * 0.03 + 5.0);
  float before = texture(uBefore, vAt).r - uFade;
  before -= smoothstep(0.02, -0.05, vAt.y - uReach) * uFade * 14.0;
  colour = vec4(max(max(before, 0.0), uPress * smoothstep(1.0, 0.25, far)), 0.0, 0.0, 1.0);
}`;

/** How worn and how wet the sand is at each height, and the edge of the water. */
const SHORE = `
uniform vec4 uWorn[${BINS / 4}]; // how far the water has smoothed the sand, for heights from the bottom up
uniform vec4 uDamp[${BINS / 4}]; // how wet it is
float row(vec4 rows[${BINS / 4}], float height) {
  float at = clamp(height / ${TALLEST.toFixed(2)}, 0.0, 1.0) * ${(BINS - 1).toFixed(1)}; int low = int(at), high = min(low + 1, ${BINS - 1});
  return mix(rows[low / 4][low % 4], rows[high / 4][high % 4], fract(at));
}
/** The edge of the water, in parts of the screen from the bottom. */
float shore(float x, float reach) {
  return reach + 0.035 * sin(x * 2.3 + 0.6 + reach * 3.0) + 0.05 * (fbm3(vec2(x * 2.2 + 3.0, reach * 1.5 + uTime * 0.03)) - 0.45);
}
`;

/** How low the sand is at each place. It is worked out once, and the picture looks at it many times. */
export const SAND_FRAGMENT = `${COVER}${INK}${SHORE}
uniform float uWritten; // how much of the words is written, from 0 to 1
uniform sampler2D uTrail;
/**
 * The words as a groove: how low the sand is here, with a small wall of pushed sand around it. Water
 * takes the wall first, then rounds the edges off, and fills the rest from below. That share is gone, from 0 to 1.
 */
float groove(vec2 spot, float gone) {
  float depth = words(spot) / uFont + 0.012 * (noise(spot / uFont * 34.0) - 0.5) + 0.01 * (noise(spot / uFont * 13.0) - 0.5);
  float hollow = -smoothstep(-0.005 - 0.075 * gone, 0.03 + 0.05 * gone, depth) * (1.0 - gone) * (1.0 - 0.45 * smoothstep(0.0, 0.5, gone));
  float wall = near(depth + 0.017, 0.016) * (0.42 + 0.5 * noise(spot / uFont * 21.0)) * max(0.0, 1.0 - gone * 3.2);
  return hollow + wall;
}
/** All that is drawn in the sand: the words as far as they are written, and the line of the pointer. */
float drawn(vec2 spot, float gone, float there) {
  float line = texture(uTrail, uvOf(spot)).r;
  return groove(spot, gone) * there - 0.6 * smoothstep(0.1, 0.9, line) + 0.2 * smoothstep(0.02, 0.1, line) * smoothstep(0.35, 0.12, line);
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen;
  float up = 1.0 - at.y, across = (at.x - 0.5) * uScreen.x / uScreen.y;
  vec4 ink = inkAt(spot);
  // Is it written yet? The finger goes in reading order.
  float there = smoothstep(0.0, 0.012, uWritten * 1.02 - ink.b);
  // How worn the sand is. The edge of the water is not straight, and some places hold longer.
  float level = up - (shore(across, up) - up);
  float worn = row(uWorn, level), patchy = 0.6 * noise(spot / uFont * 5.0) + 0.4 * noise(spot / uFont * 17.0);
  float gone = clamp(worn * 1.55 - 0.55 * patchy, 0.0, 1.0) * step(0.001, worn);
  // Water that runs back drags the grains down with it.
  vec2 from = spot - vec2(0.02 * (patchy - 0.5), 0.07 * noise(vec2(spot.x / uFont * 24.0, 3.0))) * uFont * gone;
  colour = vec4(drawn(from, gone, there), 0.0, 0.0, 1.0);
}`;

export const BEACH_FRAGMENT = `${COVER}${INK}${GRAIN}${SHORE}
uniform float uReach; // how high the big wave is now, in parts of the screen from the bottom
uniform sampler2D uSand;
float drawn(vec2 spot) { return texture(uSand, uvOf(spot)).r; }
float ripple(vec2 at) {
  float sum = 0.0;
  for (int i = 0; i < 3; i++) {
    float t = uTime * 0.5 + float(i) * 1.9;
    at += vec2(sin(at.y * 1.6 + t), cos(at.x * 1.4 - t)) * 0.6;
    sum += pow(1.0 - abs(sin(at.x + at.y * 0.5 + t)), 6.0);
    at *= 1.4;
  }
  return sum / 3.0;
}
float shell(vec2 p, float size, out float ribs) {
  float way = atan(p.x, -p.y), far = length(p);
  float edge = size * (1.0 - 0.28 * smoothstep(0.9, 2.2, abs(way)) - 0.6 * smoothstep(2.0, 3.1, abs(way))) * (1.0 + 0.03 * cos(way * 16.0));
  ribs = 0.5 + 0.5 * cos(way * 16.0);
  return edge - far;
}
float star(vec2 p, float size) {
  float way = atan(p.y, p.x), slice = 2.0 * PI / 5.0;
  way = abs(mod(way + slice * 0.5, slice) - slice * 0.5);
  vec2 q = length(p) * vec2(cos(way), sin(way));
  return min(size * (0.26 - 0.19 * q.x / size) - q.y, size - q.x);
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen;
  float ratio = uScreen.x / uScreen.y, up = 1.0 - at.y;
  vec2 p = vec2((at.x - 0.5) * ratio, at.y);
  float e = max(1.0, uFont * 0.006);
  float level = up - (shore(p.x, up) - up), low = drawn(spot);
  vec2 slope = vec2(drawn(spot + vec2(e, 0.0)) - drawn(spot - vec2(e, 0.0)), drawn(spot + vec2(0.0, e)) - drawn(spot - vec2(0.0, e)));
  // Sand: soft dunes, ripples of wind, and grains.
  float fine = chance(floor(spot * uRatio)), dune = fbm(p * 3.2 + 2.0);
  float hill = fbm3(p * 5.0);
  vec2 bumps = vec2(noise(spot * 0.32) - noise(spot * 0.32 + vec2(1.3, 0.0)), noise(spot * 0.32 + 7.0) - noise(spot * 0.32 + vec2(7.0, 8.3)));
  bumps += 2.2 * (hill - vec2(fbm3(p * 5.0 + vec2(0.05, 0.0)), fbm3(p * 5.0 + vec2(0.0, 0.05))));
  vec3 facing = normalize(vec3(-slope * 1.25 - bumps * 0.3, 1.0));
  vec3 sun = normalize(vec3(-0.62, -0.5, 0.62));
  float light = 0.34 + 1.05 * max(0.0, dot(facing, sun));
  vec3 sand = mix(vec3(0.83, 0.66, 0.45), vec3(0.95, 0.81, 0.6), dune);
  sand *= 0.93 + 0.11 * fine;
  sand = mix(sand, vec3(0.36, 0.25, 0.18), step(0.991, fine) * 0.55);
  sand = mix(sand, vec3(1.0, 0.97, 0.9), step(0.988, chance(floor(spot * uRatio) + 31.0)) * 0.6);
  // Sand is darker where the water has been, and in the groove.
  float rest = shore(p.x, 0.115), wet = row(uDamp, level);
  wet = max(wet, smoothstep(0.07, -0.02, up - rest - 0.03));
  float damp = max(wet, smoothstep(-0.12, -0.8, low) * 0.75);
  sand *= mix(vec3(1.0), vec3(0.6, 0.55, 0.52), damp);
  vec3 picture = sand * light;
  // A shadow that the wall of the groove throws into it.
  float thrown = drawn(spot + vec2(-0.024, -0.02) * uFont) - low;
  picture *= 1.0 - 0.42 * smoothstep(0.1, 0.9, thrown) * vec3(1.0, 0.92, 0.8);
  if (wet > 0.01) picture += vec3(0.75, 0.87, 1.0) * wet * (0.07 + 0.13 * smoothstep(0.35, 0.75, fbm3(p * 4.0 + facing.xy * 0.15)));

  // Bubbles that the last wave left behind, and thin streams that run back to the sea.
  float left = smoothstep(0.35, 0.95, wet) * smoothstep(1.0, 0.97, wet);
  if (left > 0.01) picture = mix(picture, vec3(0.96, 0.97, 0.95), left * 0.42 * smoothstep(0.52, 0.72, fbm3(turn(0.6) * p * 90.0)) * smoothstep(0.5, 0.75, fbm3(p * 7.0 + 5.0)));
  if (wet > 0.01) picture += vec3(0.5, 0.62, 0.7) * wet * smoothstep(0.7, 0.85, noise(vec2(p.x * 26.0 + 2.0 * noise(p * 5.0), p.y * 2.6 + 0.2 * uTime * left))) * 0.13;

  // Shells and a starfish.
  for (int i = 0; i < 4; i++) {
    float n = float(i);
    vec2 spot1 = i == 0 ? vec2(-0.42, 0.13) : i == 1 ? vec2(0.36, 0.17) : i == 2 ? vec2(0.44, 0.75) : vec2(-0.33, 0.8);
    vec2 q = turn(n * 1.9 + 0.5) * (p - spot1 * vec2(ratio, 1.0));
    vec2 shadowed = turn(n * 1.9 + 0.5) * (p - spot1 * vec2(ratio, 1.0) - vec2(0.006, 0.007));
    float ribs = 0.5, size = 0.032 + 0.006 * n, d, dark;
    if (i == 1) { d = star(q, 0.062); dark = star(shadowed, 0.062); ribs = noise(q * 260.0); }
    else { d = shell(q, size, ribs); float skip; dark = shell(shadowed, size, skip); }
    picture *= 1.0 - 0.45 * smoothstep(-0.004, 0.006, dark);
    vec3 tint = i == 1 ? mix(vec3(0.86, 0.36, 0.2), vec3(1.0, 0.63, 0.4), ribs) : mix(i == 2 ? vec3(0.93, 0.62, 0.55) : vec3(0.82, 0.62, 0.5), vec3(1.0, 0.94, 0.88), ribs);
    float round = 0.72 + 0.42 * smoothstep(0.0, 0.02, d) - 1.6 * (q.x + q.y);
    picture = mix(picture, tint * round, smoothstep(-0.0006, 0.0012, d));
  }
  // The shadow of a palm over the corner.
  vec2 palm = p - vec2(-0.5 * ratio - 0.04, -0.06);
  float leaf = 0.0;
  for (int i = 0; i < 6; i++) {
    float n = float(i), way = -(0.12 + n * 0.27) + 0.03 * sin(uTime * 0.7 + n * 1.3);
    vec2 q = turn(-way) * palm;
    q.y -= 0.32 * q.x * q.x;
    float rib = q.x / 0.62, wide = 0.085 * sin(3.1416 * clamp(rib, 0.0, 1.0));
    float comb = smoothstep(0.25, 0.6, abs(fract(q.x * 46.0 - abs(q.y) * 40.0) - 0.5) * 2.0);
    leaf = max(leaf, smoothstep(0.0, 0.03, wide - abs(q.y)) * mix(comb, 1.0, smoothstep(0.02, 0.0, abs(q.y))));
  }
  picture *= 1.0 - 0.34 * leaf * vec3(1.0, 0.88, 0.7);

  // Clear water: the one that always moves at the bottom, and the big wave.
  float small = shore(p.x, 0.115 + 0.02 * sin(uTime * 0.7));
  float big = shore(p.x, uReach);
  float edge = max(small, big), in1 = edge - up;
  if (in1 > -0.02) {
    vec2 look = p + 0.006 * vec2(noise(p * 22.0 + uTime), noise(p * 22.0 - uTime));
    float deep = smoothstep(0.0, 0.42, in1);
    vec3 water = picture * mix(vec3(0.82, 0.95, 0.94), vec3(0.16, 0.62, 0.68), deep) + mix(vec3(0.0), vec3(0.0, 0.2, 0.24), deep);
    water += vec3(0.65, 0.8, 0.7) * ripple(look * 9.0) * (0.1 + 0.22 * deep);
    // Lace of foam behind the edge.
    vec2 q = look * 17.0 + 3.2 * vec2(noise(look * 7.0 + uTime * 0.15), noise(look * 7.0 + 4.0)) + 0.9 * vec2(noise(look * 24.0), noise(look * 24.0 + 9.0));
    float lace = 1.0;
    vec2 cell = floor(q), f = fract(q);
    float first = 9.0, second = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(x, y); float d = length(g + chance2(cell + g) - f);
      if (d < first) { second = first; first = d; } else if (d < second) second = d;
    }
    lace = smoothstep(0.05 + 0.3 * noise(look * 9.0 + 2.0), 0.0, second - first);
    float band = smoothstep(0.23, 0.0, in1) * (0.45 + 0.55 * noise(p * 6.0 + vec2(0.0, uTime * 0.2)));
    float rim = smoothstep(-0.002, 0.004, in1) * smoothstep(0.024 + 0.02 * noise(p * 17.0), 0.006, in1);
    float foam = clamp(max(rim, lace * band) + 0.35 * band * band * noise(p * 60.0), 0.0, 1.0);
    vec3 white = vec3(0.97, 0.99, 1.0) * (0.86 + 0.16 * noise(p * 90.0));
    float covered = smoothstep(-0.0015, 0.0015, in1);
    picture *= 1.0 - 0.3 * smoothstep(-0.016, 0.0, in1) * (1.0 - covered);
    picture = mix(picture, mix(water, white, foam), covered);
  }
  colour = vec4(grain(clamp(picture, 0.0, 1.0)), 1.0);
}`;
