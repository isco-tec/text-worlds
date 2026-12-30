import { COVER, INK } from '../shared/glsl.js';

/** Sprites as rows of bits, from the top: an eye with legs, a cat, and the ship. */
const SPRITES = `
const int EYE[8] = int[8](0x0f8, 0x3fe, 0x707, 0x777, 0x707, 0x3fe, 0x154, 0x222);
const int EYE_UP[8] = int[8](0x0f8, 0x3fe, 0x707, 0x777, 0x707, 0x3fe, 0x154, 0x0a8);
const int CAT[8] = int[8](0xc03, 0xe07, 0xfff, 0xcf3, 0xcf3, 0x7fe, 0x39c, 0x30c);
const int CAT_UP[8] = int[8](0xc03, 0xe07, 0xfff, 0xcf3, 0xcf3, 0x7fe, 0x70e, 0x606);
const int SHIP[8] = int[8](0x020, 0x070, 0x070, 0x0f8, 0x2fa, 0x7ff, 0x777, 0x000);
const int DIGITS[10] = int[10](0x7b6f, 0x2c97, 0x73e7, 0x73cf, 0x5bc9, 0x79cf, 0x79ef, 0x7249, 0x7bef, 0x7bcf);
float bit(int row, int width, int x) { return x < 0 || x >= width ? 0.0 : float((row >> (width - 1 - x)) & 1); }
float digit(ivec2 p, int n) { return p.x < 0 || p.x > 2 || p.y < 0 || p.y > 4 ? 0.0 : float((DIGITS[n] >> (14 - p.y * 3 - p.x)) & 1); }
float number(ivec2 p, int value) {
  int at = p.x / 4, power = at == 0 ? 10000 : at == 1 ? 1000 : at == 2 ? 100 : at == 3 ? 10 : 1;
  return p.x < 0 || at > 4 ? 0.0 : digit(ivec2(p.x - at * 4, p.y), (value / power) % 10);
}`;

/** The game, in big square pixels. */
export const GAME_FRAGMENT = `${COVER}${INK}${SPRITES}
uniform float uPixel, uScore, uShip, uMarch;
uniform vec4 uShot; // x, y, is it flying, 0
uniform vec4 uHoles[8]; // x, y, seconds since the hit, seed
uniform vec2 uShift; // where the words are on their march
vec3 rowColour(float n) { n = mod(n, 5.0); return n < 1.0 ? vec3(1.0, 0.2, 0.5) : n < 2.0 ? vec3(1.0, 0.55, 0.1) : n < 3.0 ? vec3(1.0, 0.95, 0.2) : n < 4.0 ? vec3(0.2, 1.0, 0.45) : vec3(0.2, 0.75, 1.0); }
float enemy(vec2 cell, float beat, out vec3 tint) {
  // Rows of invaders that step from side to side, near the top.
  vec2 total = floor(uScreen / uPixel);
  float step1 = floor(beat), side = abs(mod(step1, 16.0) - 8.0) - 4.0;
  vec2 p = cell - vec2(floor(total.x * 0.5) + side, 11.0);
  float row = floor(p.y / 12.0), column = floor((p.x + 8.0) / 16.0), many = floor(total.x / 34.0);
  tint = row < 0.5 ? vec3(1.0, 0.3, 0.75) : vec3(0.35, 0.9, 1.0);
  if (row < 0.0 || row > (total.y > 95.0 ? 1.0 : 0.0) || abs(column) > many) return 0.0;
  ivec2 in1 = ivec2(p - vec2(column * 16.0 - 8.0, row * 12.0)); bool isUp = mod(step1, 2.0) > 0.5;
  if (in1.y > 7) return 0.0;
  return row < 0.5 ? bit(isUp ? EYE_UP[in1.y] : EYE[in1.y], 11, in1.x - 2) : bit(isUp ? CAT_UP[in1.y] : CAT[in1.y], 12, in1.x - 2);
}
void main() {
  vec2 spot = spotAt(), cell = floor(spot / uPixel), f = fract(spot / uPixel), total = floor(uScreen / uPixel);
  vec2 center = (cell + 0.5) * uPixel;
  vec3 light = vec3(0.0), tint;
  // Stars that blink in the dark.
  float star = chance(cell);
  light += vec3(0.5, 0.6, 1.0) * step(0.9965, star) * step(0.4, fract(uTime * 0.4 + star * 900.0)) * 0.5;
  light += enemy(cell, uMarch, tint) * tint * 0.85;
  // The words are built of blocks.
  vec2 from = center - uShift;
  float depth = words(from) / uPixel, solid = step(0.15, depth);
  float hole = 0.0, flash = 0.0;
  for (int i = 0; i < 8; i++) {
    vec4 h = uHoles[i]; if (h.z > 4.0) continue;
    float far = length(center - h.xy) / uPixel, n = chance(cell + h.w * 91.0), size = 9.5 * (0.62 + 0.55 * n);
    float back = 1.3 + 1.9 * n;
    if (far < size && h.z < back) hole = 1.0;
    // Bits fly out, still in square steps.
    float ring = floor(h.z * 34.0) + 1.0;
    flash = max(flash, step(abs(far - ring), 1.6) * step(0.62, chance(cell + floor(h.z * 20.0))) * step(h.z, 0.55));
    if (far < size && h.z > back && h.z < back + 0.12) flash = 1.0;
  }
  float line = floor((center.y - uShift.y) / (uPixel * 7.0));
  vec3 block = rowColour(line) * (0.82 + 0.18 * step(0.5, fract((cell.x + cell.y) * 0.5)));
  float rim = 1.0 - step(1.15, depth);
  block = mix(block, vec3(1.0), rim * 0.34);
  float shine = step(abs(fract(uTime * 0.16) * 3.0 - 1.0 - (center.x + center.y * 0.5) / uScreen.x), 0.02);
  light = mix(light, block + shine * 0.5, solid * (1.0 - hole));
  light = max(light, vec3(1.0, 0.95, 0.75) * flash * 1.5);
  // The ship, its shot, the ground, and the score.
  vec2 s = cell - vec2(floor(uShip / uPixel) - 5.0, total.y - 12.0);
  if (s.y >= 0.0 && s.y < 8.0) light += bit(SHIP[int(s.y)], 11, int(s.x)) * vec3(0.3, 1.0, 0.45);
  light += uShot.z * step(abs(cell.x - floor(uShot.x / uPixel)), 0.4) * step(0.0, cell.y - floor(uShot.y / uPixel)) * step(cell.y - floor(uShot.y / uPixel), 4.0) * vec3(1.0, 1.0, 0.7) * 1.7;
  light += step(abs(cell.y - (total.y - 3.0)), 0.4) * vec3(0.2, 0.85, 0.4) * 0.7;
  light += number(ivec2(cell - vec2(4.0, 3.0)), int(uScore)) * vec3(1.0) * 0.9;
  light += number(ivec2(cell - vec2(total.x - 24.0, 3.0)), 98760) * vec3(1.0, 0.35, 0.4) * 0.9;
  // Small dark lines between the pixels.
  vec2 gap = smoothstep(vec2(0.0), vec2(0.13), f) * smoothstep(vec2(1.0), vec2(0.87), f);
  colour = vec4(light * (0.55 + 0.45 * gap.x * gap.y), 1.0);
}`;

/** The glass of an old television: bent, with lines, and light that bleeds. */
export const TUBE_FRAGMENT = `${COVER}
uniform sampler2D uScene, uGlow0, uGlow1, uGlow2;
void main() {
  vec2 p = vAt * 2.0 - 1.0; float ratio = uScreen.x / uScreen.y;
  vec2 bent = p * (1.0 + 0.035 * vec2(p.y * p.y, p.x * p.x)) * 1.012;
  vec2 uv = bent * 0.5 + 0.5;
  vec2 rim = (1.0 - abs(bent)) * vec2(ratio, 1.0); float inside = smoothstep(0.0, 0.012, min(rim.x, rim.y));
  float roll = 0.0006 * sin(uv.y * 300.0 + uTime * 20.0) * step(0.985, noise(vec2(uTime * 1.3, floor(uv.y * 12.0))));
  float shift = 0.0009 + 0.001 * dot(p, p);
  vec3 light = vec3(texture(uScene, uv + vec2(shift + roll, 0.0)).r, texture(uScene, uv + vec2(roll, 0.0)).g, texture(uScene, uv - vec2(shift - roll, 0.0)).b);
  light += texture(uGlow0, uv).rgb * 0.62 + texture(uGlow1, uv).rgb * 0.5 + texture(uGlow2, uv).rgb * 0.4;
  float line = 0.76 + 0.24 * sin(uv.y * uScreen.y * 2.05);
  float third = mod(gl_FragCoord.x / max(1.0, uRatio), 3.0);
  vec3 mask = 0.84 + 0.16 * vec3(step(third, 1.0), step(1.0, third) * step(third, 2.0), step(2.0, third)) * 1.6;
  light *= line * mask * 1.32;
  light *= 0.97 + 0.03 * sin(uTime * 60.0) + 0.05 * near(fract(uv.y + uTime * 0.11) - 0.5, 0.12);
  light += vec3(0.02, 0.028, 0.045) * (1.0 - 0.5 * dot(p, p));
  light *= inside * (1.0 - 0.33 * smoothstep(0.5, 1.9, dot(p, p)));
  // The room mirrors in the glass, and the frame is dark plastic.
  light += vec3(0.5, 0.6, 0.8) * 0.045 * smoothstep(0.5, 0.0, length((p - vec2(-0.55, 0.62)) * vec2(0.8, 1.7))) * inside;
  vec3 frame = vec3(0.03, 0.028, 0.034) + (texture(uGlow2, clamp(uv, 0.0, 1.0)).rgb + texture(uGlow1, clamp(uv, 0.0, 1.0)).rgb) * 0.35;
  light = mix(frame, light, inside);
  colour = vec4(clamp(light, 0.0, 1.0), 1.0);
}`;
