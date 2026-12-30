import { coverWorld } from '../shared/CoverScene.js';
import { COVER, INK } from '../shared/glsl.js';

/**
 * A poster of 1967. Bands of ink run out of the words, melt, and never come back the same way. A
 * tap sends a wave through it that turns all the colors.
 */
const POSTER_FRAGMENT = `${COVER}${INK}
/** Six inks, no more, as on a silk screen. */
vec3 inkOf(float n, float set) {
  n = mod(n, 6.0); set = mod(set, 4.0);
  vec3 a = n < 1.0 ? vec3(0.93, 0.07, 0.42) : n < 2.0 ? vec3(1.0, 0.36, 0.05) : n < 3.0 ? vec3(1.0, 0.76, 0.05) : n < 4.0 ? vec3(0.02, 0.66, 0.6) : n < 5.0 ? vec3(0.1, 0.14, 0.62) : vec3(0.48, 0.08, 0.6);
  vec3 b = n < 1.0 ? vec3(0.02, 0.6, 0.86) : n < 2.0 ? vec3(0.36, 0.1, 0.72) : n < 3.0 ? vec3(0.96, 0.14, 0.56) : n < 4.0 ? vec3(1.0, 0.55, 0.62) : n < 5.0 ? vec3(0.95, 0.12, 0.1) : vec3(0.08, 0.06, 0.34);
  vec3 c = n < 1.0 ? vec3(0.45, 0.76, 0.1) : n < 2.0 ? vec3(0.0, 0.5, 0.4) : n < 3.0 ? vec3(0.98, 0.87, 0.2) : n < 4.0 ? vec3(0.97, 0.4, 0.06) : n < 5.0 ? vec3(0.84, 0.06, 0.3) : vec3(0.22, 0.04, 0.36);
  vec3 d = n < 1.0 ? vec3(1.0, 0.45, 0.1) : n < 2.0 ? vec3(0.98, 0.82, 0.3) : n < 3.0 ? vec3(0.1, 0.72, 0.8) : n < 4.0 ? vec3(0.06, 0.3, 0.7) : n < 5.0 ? vec3(0.62, 0.06, 0.55) : vec3(0.98, 0.2, 0.34);
  return set < 1.0 ? a : set < 2.0 ? b : set < 3.0 ? c : d;
}
/** Bands with clean edges. */
vec3 bands(float t, float set) {
  float wide = clamp(fwidth(t), 0.0005, 0.5), n = floor(t), f = fract(t);
  vec3 one = mix(inkOf(n - 1.0, set), inkOf(n, set), smoothstep(0.0, wide * 1.5, f));
  // A thin dark line between them, as the printer left it.
  return mix(one, vec3(0.07, 0.03, 0.14), smoothstep(0.055 + wide, 0.055 - wide * 0.2, min(f, 1.0 - f)) * (1.0 - smoothstep(0.25, 0.5, wide)));
}
/** A flower with many petals, which opens and closes. */
float flower(vec2 d, float size, float petals, float phase) {
  float way = atan(d.y, d.x) + phase; return length(d) / (size * (0.72 + 0.28 * pow(max(1e-6, abs(cos(way * petals * 0.5))), 0.7)));
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen; float small = min(uScreen.x, uScreen.y), t = uTime;
  // Everything swims, more so further from the words.
  float depth0 = words(spot) / uFont, loose = smoothstep(0.02, -0.5, depth0);
  vec2 q = spot / small * 2.1; vec2 swim = vec2(noise(q + vec2(t * 0.09, 0.0)), noise(q + vec2(5.2, t * 0.08))) - 0.5;
  vec2 curl = vec2(noise(q * 1.5 + 1.7 * swim + t * 0.05), noise(q * 1.5 + 1.7 * swim + 8.3 - t * 0.06)) - 0.5;
  float set = 0.0, kick = 0.0, front = 0.0;
  for (int i = 0; i < 4; i++) {
    float age = uTaps[i].z, far = length(spot - uTaps[i].xy) / small, wave = age * 0.62 + 0.05 * (curl.x + 0.2) - far;
    if (age > 100.0) continue;
    set += step(0.0, wave); float push = near(wave, 0.085) * exp(-age * 0.55); kick += push; front = max(front, near(wave, 0.012) * exp(-age * 0.4));
  }
  float melt = 0.1 + 0.34 * loose;
  vec2 moved = spot + (swim * 0.7 + curl) * melt * uFont + vec2(0.0, 0.022 * uFont) * sin(spot.x / uFont * 9.0 + t * 1.3) * loose;
  float depth = words(mix(spot, moved, loose)) / uFont;
  float come = smoothstep(0.0, 2.2, uAge);
  // Outside: rings that leave the words and turn into hair.
  float ring = -depth * (13.0 - 4.0 * smoothstep(0.0, 1.0, -depth)) + curl.x * 3.4 * loose + 0.9 * kick;
  vec3 picture = bands(ring - t * 0.42 + (1.0 - come) * 9.0, set);
  // Flowers in the corners, that push the bands away.
  for (int i = 0; i < 4; i++) {
    float n = float(i); vec2 corner1 = vec2(i == 0 || i == 3 ? 0.075 : 0.925, i < 2 ? 0.13 : 0.87) * uScreen; float size = small * (0.13 + 0.03 * sin(t * 0.5 + n * 1.7)) * come;
    float r = flower(spot - corner1 + (swim * 0.12) * uFont, size, 8.0 + 2.0 * mod(n, 2.0), t * 0.22 * (mod(n, 2.0) * 2.0 - 1.0));
    if (r < 1.0 && depth0 < -0.05) picture = bands(r * 4.0 - t * 0.5 + n * 2.0, set + 1.0);
    picture = mix(picture, vec3(0.07, 0.03, 0.14), smoothstep(0.05, 0.03, abs(r - 1.0)) * step(depth0, -0.05));
  }
  // The words: cream paper with their own bands inside, and a thick dark line.
  float grown = depth0 + 0.012 * sin(spot.x / uFont * 13.0 + t * 1.1) * (1.0 - come), born = smoothstep(0.0, 1.0, (uAge - 0.5 - inkAt(spot).b * 1.3) / 0.7);
  grown -= (1.0 - born) * 0.09;
  float aa = 1.0 / uRatio / uFont; vec3 dark = vec3(0.06, 0.025, 0.13);
  picture = mix(picture, dark, smoothstep(-0.034 - aa, -0.034 + aa, grown + 0.007 * swim.y));
  float inside = smoothstep(-aa, aa, grown);
  float puffy = inkAt(spot).a / uFont; vec3 cream = vec3(1.0, 0.95, 0.8);
  float inner = (puffy * 34.0 + 0.55 * sin(spot.y / uFont * 6.0 - t * 1.4) - t * 0.3), lineAt = abs(fract(inner) - 0.5);
  vec3 letter = mix(cream, inkOf(set + floor(inkAt(spot).g + 0.5) + 1.0, set + 2.0), smoothstep(0.034, 0.034 + 2.0 * aa, grown) * (0.0 + 1.0 * step(lineAt, 0.27)));
  picture = mix(picture, letter, inside);
  picture = mix(picture, vec3(1.0, 0.98, 0.88), front * 0.85);
  // Printed on paper: dots in the ink, a little wear.
  vec2 dots = turn(0.4) * spot / 3.4; float dot1 = length(fract(dots) - 0.5), paper = fbm(spot * 0.045);
  picture *= 0.955 + 0.075 * smoothstep(0.52, 0.3, dot1); picture = mix(picture, vec3(0.94, 0.88, 0.74), 0.035 + 0.13 * smoothstep(0.64, 0.8, paper + 0.12 * noise(spot * 0.8)));
  picture *= 0.95 + 0.09 * noise(spot * 1.1); picture *= 1.0 - 0.3 * smoothstep(0.22, 0.75, dot(at - 0.5, at - 0.5) * 1.6);
  colour = vec4(picture, 1.0);
}`;

export const createLamp = coverWorld({ introSeconds: 2.6, covers: { picture: POSTER_FRAGMENT } });
