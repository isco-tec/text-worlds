import { COVER, INK } from '../shared/glsl.js';

/**
 * A screen in a sound studio, with the desk below it. Every line on the screen is a wave. Inside
 * the words they are loud.
 */
export const STUDIO_FRAGMENT = `${COVER}${INK}
uniform float uBeat, uKick, uLoud, uTurned; // a soft pulse, seconds since the kick, how loud, tape
const float DESK = 0.79;
float loudAt(vec2 spot, float depth) {
  float born = smoothstep(0.0, 1.0, (uAge - 0.8 - inkAt(spot).b * 1.4) / 0.9), sum = smoothstep(-0.006, 0.035, depth) * born;
  for (int i = 0; i < 4; i++) { float far = length(spot - uTaps[i].xy) / uFont; sum += 1.5 * near(far - uTaps[i].z * 2.6, 0.16) * exp(-uTaps[i].z * 1.5); }
  return sum + 0.55 * near(length(spot - uHand.xy) / uFont, 0.16) * uHand.z;
}
float waveAt(float x, float n) {
  float t = uTime * 1.6;
  return sin(x * 41.0 + n * 1.9 - t * 5.0) * 0.5 + sin(x * 73.0 - n * 2.7 + t * 7.0) * 0.32 + sin(x * 127.0 + n * 4.1 - t * 9.0) * 0.24;
}
vec3 screen(vec2 spot) {
  float gap = uFont * 0.0245, n0 = floor(spot.y / gap), depth = words(spot) / uFont; vec3 light = vec3(0.0);
  float x = spot.x / uFont;
  for (int i = -1; i <= 1; i++) {
    float n = n0 + float(i), y = (n + 0.5) * gap; vec2 on = vec2(spot.x, y);
    float d0 = words(on) / uFont, loud = loudAt(on, d0), high = gap * (0.03 + 0.78 * loud * (0.8 + 0.35 * uBeat));
    float e = 0.0015, a = waveAt(x, n), slope = (waveAt(x + e, n) - a) / e * high / uFont;
    float far = abs(spot.y - y - a * high) / sqrt(1.0 + slope * slope);
    float bright = 0.075 + 1.5 * min(loud, 1.4), wide = 0.9 + 0.35 * min(loud, 1.0);
    vec3 tint = mix(vec3(0.05, 0.72, 0.33), mix(vec3(0.16, 1.0, 0.42), vec3(1.0, 0.72, 0.16), smoothstep(0.45, 0.95, abs(a) + 0.35 * uLoud)), min(loud, 1.0));
    light += tint * bright * (near(far, wide) + 0.13 * near(far, wide * 3.4));
  }
  float born = smoothstep(0.0, 1.0, (uAge - 0.8 - inkAt(spot).b * 1.4) / 0.9);
  light += vec3(0.24, 1.0, 0.5) * near((depth + 0.004) * uFont, 1.3) * born * 0.95;
  // The measure lines of the screen, and a bright spot that writes.
  vec2 g = spot / uFont * 3.2, q = abs(fract(g) - 0.5); float net = near(0.5 - max(q.x, q.y), 0.006) ;
  light += vec3(0.02, 0.17, 0.09) * net;
  float sweep = fract(uTime * 0.21) * 1.2 - 0.1, behind = sweep - spot.x / uScreen.x; light *= 0.85 + 0.55 * exp(-max(behind, 0.0) * 9.0) * step(0.0, behind);
  return light;
}
vec3 metal(vec2 p, vec3 tint) { return tint * (0.8 + 0.3 * noise(vec2(p.x * 9.0, p.y * 420.0))); }
float knob(vec2 d, float size, float angle, inout vec3 light, vec3 mark) {
  float r = length(d) / size; if (r > 1.45) return 0.0;
  light *= 1.0 - 0.6 * smoothstep(1.45, 0.9, length(d - vec2(0.0, size * 0.18)) / size);
  float way = atan(d.x, -d.y); light += mark * step(abs(r - 1.26), 0.055) * step(abs(way), 2.4) * step(way, angle) * 1.6;
  if (r < 1.0) { float grip = 0.86 + 0.14 * cos(way * 26.0) * smoothstep(0.78, 0.9, r); light = vec3(0.085, 0.085, 0.095) * grip * (0.6 + 0.8 * smoothstep(0.8, -0.8, d.y / size + d.x / size)) + 0.09 * near(r - 0.72, 0.05);
    vec2 h = turn(angle) * d / size; light = mix(light, vec3(0.95), smoothstep(0.07, 0.03, abs(h.x)) * step(h.y, -0.35) * step(-0.85, h.y)); }
  return 1.0;
}
/** The desk: tape reels at both sides, and between them faders, knobs and rows of lamps. */
vec3 desk(vec2 p, float ratio) {
  float down = (p.y - DESK) / (1.0 - DESK), half1 = 0.5 * ratio; vec3 light = metal(p, vec3(0.05, 0.047, 0.05)) * (1.25 - 0.55 * down);
  light += vec3(0.5, 0.42, 0.3) * near(down, 0.012) * 0.5;
  float reel = 0.093, side = abs(p.x) - (half1 - reel - 0.035); vec2 d = vec2(side, p.y - DESK - 0.105); float r = length(d) / reel;
  if (half1 > 0.5 && r < 1.12) {
    float a = atan(d.y, d.x * sign(p.x)) + uTurned, holes = smoothstep(0.23, 0.2, length(vec2(abs(mod(a, 2.094) - 1.047) * r, r - 0.56))), tape = 0.86 - 0.1 * sign(p.x);
    light = vec3(0.045, 0.02, 0.012) * (0.8 + 0.35 * sin(r * 160.0)) + vec3(0.2, 0.12, 0.07) * pow(abs(cos(atan(d.y, d.x) + 0.7)), 18.0);
    if (r > tape) light = vec3(0.02);
    vec3 plate = vec3(0.55, 0.56, 0.58) * (0.5 + 0.5 * pow(0.5 + 0.5 * cos(2.0 * atan(d.y, d.x) + 1.4), 2.0)); plate = mix(plate, light, holes);
    light = mix(light, plate, step(r, 0.99) * (r < 0.34 ? 1.0 : 0.86)); light *= 0.6 + 0.4 * smoothstep(1.12, 1.0, r); light = mix(light, vec3(0.03), step(r, 0.12));
    return light;
  }
  float room = half1 > 0.5 ? half1 - reel * 2.0 - 0.075 : half1 - 0.02; if (abs(p.x) > room) return light;
  float wide = 0.046, column = floor(p.x / wide), x = (fract(p.x / wide) - 0.5) * wide, k = chance(column + 40.0);
  light *= 0.82 + 0.18 * smoothstep(0.0, 0.0016, wide * 0.5 - abs(x));
  // A row of lamps for how loud each channel is.
  float level = clamp(0.24 + 0.4 * uBeat * (0.5 + k) + 0.85 * uLoud + 0.18 * sin(uTime * (3.0 + 4.0 * k) + k * 30.0), 0.05, 1.0), up = (0.62 - down) / 0.54, cell = floor(up * 11.0);
  if (up > 0.0 && up < 1.0 && abs(x + 0.0125) < 0.0055) {
    float f = fract(up * 11.0), on = step(cell / 11.0, level); vec3 tint = cell < 7.0 ? vec3(0.1, 1.0, 0.35) : cell < 9.0 ? vec3(1.0, 0.75, 0.1) : vec3(1.0, 0.12, 0.08);
    light = mix(light, tint * (0.05 + 1.9 * on), step(0.18, f));
  }
  // A fader in its slot.
  float slot = abs(x - 0.0085); if (down > 0.07 && down < 0.63) light = mix(light, vec3(0.006), smoothstep(0.0022, 0.0012, slot));
  float hold = 0.16 + 0.38 * chance(column + 9.0) + 0.03 * sin(uTime * 0.6 + k * 20.0), fy = (down - hold) * (1.0 - DESK);
  if (abs(fy) < 0.0125 && slot < 0.0088) light = vec3(0.3, 0.29, 0.28) * (0.65 + 0.55 * smoothstep(0.0125, -0.0125, fy)) + step(abs(fy), 0.0012) * 0.6;
  knob(vec2(x, (down - 0.8) * (1.0 - DESK)), 0.0135, -1.9 + 3.6 * chance(column + 3.0) + 0.12 * sin(uTime + k * 9.0), light, k < 0.4 ? vec3(1.0, 0.5, 0.1) : k < 0.7 ? vec3(0.1, 0.9, 0.5) : vec3(0.2, 0.6, 1.0));
  return light;
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen; float ratio = uScreen.x / uScreen.y; vec2 p = vec2((at.x - 0.5) * ratio, at.y); vec3 light;
  vec2 mid = vec2(0.0, 0.5 * DESK - 0.004), half1 = vec2(0.5 * ratio - 0.032, 0.5 * DESK - 0.034), q = abs(p - mid) - half1 + 0.035; float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.035;
  if (box < 0.0) {
    vec2 bent = p - mid; bent *= 1.0 + 0.035 * dot(bent, bent); vec2 from = vec2((bent.x / ratio + 0.5) * uScreen.x, (bent.y + mid.y) * uScreen.y); from = mix(spot, from, 0.35);
    light = screen(from) + vec3(0.002, 0.02, 0.012);
    light *= smoothstep(0.0, 0.02, -box) * (0.86 + 0.14 * sin(spot.y * 3.1416)); light += vec3(0.35, 0.42, 0.5) * 0.05 * smoothstep(0.42, 0.0, length((p - vec2(-0.42 * ratio, 0.08)) * vec2(0.5, 1.4)));
  } else if (p.y < DESK) {
    light = metal(p, vec3(0.032, 0.031, 0.035)) * (1.0 + 1.2 * near(box - 0.004, 0.003)); light += vec3(0.02, 0.13, 0.07) * exp(-box * 60.0);
    vec2 s = abs(vec2(abs(p.x) - (0.5 * ratio - 0.014), min(abs(p.y - 0.016), abs(p.y - DESK + 0.022)))); light = mix(light, vec3(0.2), smoothstep(0.0056, 0.0044, length(s)) * (0.4 + 0.6 * step(0.0012, abs(s.x - s.y))));
  } else { light = desk(p, ratio); light += vec3(0.02, 0.15, 0.07) * exp(-(p.y - DESK) * 26.0) * 0.6; }
  light += vec3(0.35, 0.16, 0.05) * 0.06 * exp(-length(p - vec2(0.45 * ratio, 0.9)) * 3.0);
  colour = vec4(light, 1.0);
}`;
