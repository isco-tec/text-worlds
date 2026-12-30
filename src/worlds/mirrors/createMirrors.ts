import { coverWorld, paintWithGlow } from '../shared/CoverScene.js';
import { finishShader } from '../shared/finish.js';
import { COVER, INK } from '../shared/glsl.js';

const GLOW = [0.02, 0.09, 0.32];

/**
 * A kaleidoscope: bits of glowing glass between mirrors, in the dark. It turns with the hand. A tap
 * gives it a whole turn, and all of them fall.
 */
const SCENE_FRAGMENT = `${COVER}${INK}
const float TURN_SECONDS = 1.5;
/** How many times it was turned, with the last turns still on their way. */
float turns() { float sum = 0.0; for (int i = 0; i < 4; i++) { float t = clamp(uTaps[i].z / TURN_SECONDS, 0.0, 1.0); sum += uTaps[i].z > 900.0 ? 0.0 : t * t * (3.0 - 2.0 * t) + 0.09 * sin(t * PI * 3.0) * (1.0 - t); } return sum; }
/** Back into the first wedge, as often as the mirrors show it. */
vec2 fold(vec2 p, float many) { float part = PI / many, way = atan(p.y, p.x); way = abs(mod(way + part, 2.0 * part) - part); return length(p) * vec2(cos(way), sin(way)); }
vec3 gem(float n) { n = fract(n); return n < 0.16 ? vec3(0.95, 0.03, 0.16) : n < 0.3 ? vec3(1.0, 0.36, 0.02) : n < 0.42 ? vec3(1.0, 0.74, 0.05) : n < 0.56 ? vec3(0.02, 0.66, 0.36) : n < 0.7 ? vec3(0.02, 0.42, 0.95) : n < 0.86 ? vec3(0.42, 0.08, 0.85) : vec3(0.95, 0.12, 0.62); }
/** Bits of glass that lie on each other. Where two meet, their colors mix. */
vec3 bits(vec2 at, float drop, out float spark) {
  vec3 light = mix(vec3(0.05, 0.012, 0.11), vec3(0.01, 0.045, 0.13), 0.5 + 0.5 * sin(at.x * 5.0 + drop * 2.0)); spark = 0.0;
  for (int i = 0; i < 3; i++) {
    float n = float(i), scale = 2.6 + 1.5 * n; vec2 g = turn(drop * (1.05 + 0.5 * n) + 0.045 * uTime * (n - 0.8) + n) * at * scale + vec2(n * 3.7, n * 5.1), id = floor(g);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = id + vec2(x, y); float k = chance(c + n * 11.0); if (k < 0.24) continue; vec2 d = turn(k * 6.28 + drop * (k - 0.5) * 9.0 + 0.1 * sin(uTime * 0.6 + k * 30.0)) * (g - c - 0.22 - 0.56 * chance2(c + n)); float size = 0.3 + 0.3 * chance(c + 6.0), sides = 3.0 + floor(k * 4.0), way = atan(d.y, d.x), part = 6.2832 / sides, e = cos(floor(0.5 + way / part) * part - way) * length(d) - size * 0.72;
      if (k > 0.8) e = length(d) - size * 0.62; float aa = 1.6 * scale / min(uScreen.x, uScreen.y) + 0.003, inside = smoothstep(aa, -aa, e); vec3 tint = gem(k * 7.3 + n * 0.21); float edge = near(e + 0.035, 0.028), face = 0.62 + 0.5 * smoothstep(-size, size, d.x + d.y);
      // Light shines through each: the middle glows, the cut edge is bright, and what lies below colors it.
      float deep = clamp(-e / (size * 0.72), 0.0, 1.0); vec3 lit = tint * tint * (0.1 + 0.62 * deep * deep) * face + light * (0.35 + tint * 1.1) + edge * (tint * 0.85 + 0.1);
      light = mix(light, lit, inside); spark += inside * near(length(d + size * 0.26), 0.05) * step(0.55, k);
    }
  }
  return light;
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen; float small = min(uScreen.x, uScreen.y), drop = turns() + (1.0 - smoothstep(0.0, 1.9, uAge)) * 1.6; vec2 p = (spot - 0.5 * uScreen) / small;
  // Three mirrors repeat the first star without end.
  float held = (uHand.x / uScreen.x - 0.5) * uHand.z, tilt = (uHand.y / uScreen.y - 0.5) * uHand.z;
  float slow = uTime * 0.035 + drop * 0.52 + held * 0.9, spark; vec2 q = turn(slow) * p * 1.55; vec2 hex = vec2(1.0, 1.7320508), a = mod(q, hex) - 0.5 * hex, b = mod(q - 0.5 * hex, hex) - 0.5 * hex; q = dot(a, a) < dot(b, b) ? a : b; float seam = 0.5 - max(abs(q.x), dot(abs(q), normalize(hex))); vec2 f = fold(q, 6.0); float mirror = f.y;
  vec3 light = bits(f + vec2(0.35, 0.1) + 0.13 * vec2(sin(uTime * 0.11) + held * 3.0, cos(uTime * 0.09) + tilt * 3.0), drop, spark); light *= 1.12 + 0.34 * sin(length(q) * 16.0 - uTime * 0.5);
  // A star of light in the middle of every flower, and beads along its rays.
  float out1 = length(q); light += vec3(1.0, 0.82, 0.5) * near(out1, 0.02) * 1.4 + vec3(1.0, 0.75, 0.4) * near(mirror, 0.006) * near(fract(out1 * 9.0 - uTime * 0.12) - 0.5, 0.12) * smoothstep(0.5, 0.1, out1) * 0.9; light += spark * 0.95; light *= 0.76 + 0.24 * smoothstep(0.0, 0.006, seam); light += vec3(0.6, 0.7, 0.9) * near(mirror, 0.0022) * 0.16;
  light *= 0.95 - 0.4 * smoothstep(0.2, 0.75, length(p));
  // The words: clear crystal, cut at the edge, that shows the other side of the picture.
  float come = smoothstep(0.0, 1.0, (uAge - 0.7 - inkAt(spot).b * 1.1) / 0.9), flip = 0.0; float depth = words(spot) / uFont - (1.0 - come) * 0.09; vec2 deeper = inward(spot, uFont * 0.007);
  for (int i = 0; i < 4; i++) flip += near((uTaps[i].z - length(spot - uTaps[i].xy) / uFont * 0.3) - 0.35, 0.2);
  light *= 1.0 - 0.72 * smoothstep(-0.085, 0.0, words(spot - vec2(0.014, 0.024) * uFont) / uFont) * come; light *= 1.0 - 0.35 * smoothstep(-0.16, 0.0, depth);
  float solid = sharp(depth * uFont);
  if (solid > 0.0) {
    // Facets, each with an angle of its own.
    vec2 g = spot / uFont * 7.5; g.y += 0.5 * mod(floor(g.x), 2.0); vec2 c = floor(g), h = fract(g) - 0.5; float cut = h.x + h.y > 0.0 ? 1.0 : 0.0, k = chance(c + cut * 0.37), rim = 1.0 - smoothstep(0.017, 0.021, depth); vec2 lean = (chance2(c + cut * 7.0) - 0.5) * 0.9; vec3 n = normalize(vec3(mix(lean, -deeper * 1.25, rim), 1.0));
    vec2 from = p * 0.55 + n.xy * 0.34; from = fold(turn(-slow * 1.4) * from, 3.0); float s2; vec3 seen = bits(from * 0.8 + 0.42, -drop, s2); float lamp = max(0.0, dot(n, normalize(vec3(-0.45, -0.6, 0.66)))), glint = pow(0.5 + 0.5 * sin(uTime * 1.2 + k * 40.0 + (spot.x + spot.y) / uFont * 3.0), 18.0);
    // Like a diamond: each face is dark or bright as the light goes around it, and some split it into colors.
    float around = uTime * 0.45 + held * 7.0 + drop * 3.0, face1 = 0.5 + 0.85 * dot(lean, vec2(cos(around), sin(around))) + 0.18 * (k - 0.5), bright = smoothstep(0.3, 0.88, face1);
    vec3 fire = rainbow(k * 1.7 + around * 0.06, vec3(0.0, 0.33, 0.67)); float burns = smoothstep(0.6, 1.0, fract(k * 5.3 + around * 0.1)) * smoothstep(1.0, 0.85, fract(k * 5.3 + around * 0.1));
    vec3 glass = mix(vec3(0.035, 0.05, 0.12) + seen * 0.3, vec3(0.72, 0.78, 0.9) + seen * 0.12, bright * bright); glass = mix(glass, fire * fire * 0.95 + 0.03, burns * 0.85);
    glass = mix(glass, mix(vec3(0.3, 0.36, 0.55), vec3(1.25, 1.2, 1.1), smoothstep(0.35, 0.95, lamp)) * (0.7 + 0.5 * rainbow((spot.x + spot.y) / uFont * 1.4 + around * 0.2, vec3(0.0, 0.33, 0.67))), rim);
    glass += glint * 0.9 * (1.0 - rim) * step(0.45, k) + flip * 0.7; glass *= 0.86 + 0.14 * smoothstep(0.0, 0.03, abs(h.x + h.y));
    light = mix(light, glass, solid);
  }
  light *= 1.0 - 0.75 * near(depth + 0.004, 0.0045) * come;
  colour = vec4(clamp(light, 0.0, 20.0), 1.0);
}`;

export const createMirrors = coverWorld({
  introSeconds: 2.8,
  targets: { scene: { scale: 'sharp' } },
  covers: {
    scene: SCENE_FRAGMENT,
    finish: finishShader({ glow: [0.14, 0.13, 0.16], exposure: 1.25, corners: 0.45 }),
  },
  glow: GLOW,
  paint: paintWithGlow(GLOW.length),
});
