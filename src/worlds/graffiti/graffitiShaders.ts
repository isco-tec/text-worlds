import { COVER, GRAIN, INK } from '../shared/glsl.js';

/** A train in a yard at night. The words are sprayed on its side. */
export const TRAIN_FRAGMENT = `${COVER}${INK}${GRAIN}
uniform vec4 uTrain; // how far it has gone, length of a car, how much is sprayed (0 to 1), which colors
uniform vec4 uNext; // colors of the next one, how fast it goes, 0, 0
uniform vec4 uCan; // where the can is, 1 when it sprays, 0
uniform float uCarTop, uCarFoot;
float box(vec2 d, vec2 size, float r) { vec2 q = abs(d) - size + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
vec3 low(float k) { k = mod(k, 4.0); return k < 1.0 ? vec3(1.0, 0.16, 0.5) : k < 2.0 ? vec3(0.04, 0.5, 1.0) : k < 3.0 ? vec3(1.0, 0.4, 0.04) : vec3(0.1, 0.82, 0.42); }
vec3 high(float k) { k = mod(k, 4.0); return k < 1.0 ? vec3(1.0, 0.82, 0.12) : k < 2.0 ? vec3(0.62, 1.0, 0.95) : k < 3.0 ? vec3(1.0, 0.94, 0.3) : vec3(0.86, 1.0, 0.3); }
vec3 back(float k) { k = mod(k, 4.0); return k < 1.0 ? vec3(0.1, 0.62, 0.95) : k < 2.0 ? vec3(0.95, 0.2, 0.62) : k < 3.0 ? vec3(0.32, 0.14, 0.72) : vec3(0.98, 0.62, 0.1); }
/** Steel with ridges, doors, windows and rivets. x goes from 0 at one end of the car. */
vec3 steel(vec2 q, float tall, out float glass) {
  float up = q.y / tall, ridge = 0.5 + 0.5 * sin(q.y * 190.0), isRidged = step(0.4, up) * step(up, 0.93); glass = 0.0;
  vec3 light = vec3(0.4, 0.42, 0.46) * (0.82 + 0.24 * noise(vec2(q.x * 3.0, q.y * 90.0))) * mix(1.0, 0.72 + 0.42 * ridge, isRidged * 0.62);
  light *= 0.72 + 0.5 * smoothstep(1.0, 0.0, up); light = mix(light, vec3(0.62, 0.1, 0.12), smoothstep(0.0035, 0.0, abs(q.y - tall * 0.355) - 0.008));
  float part = fract(q.x / 0.62) * 0.62, door = box(vec2(part - 0.31, q.y - tall * 0.5), vec2(0.078, tall * 0.43), 0.012); light *= 1.0 - 0.62 * smoothstep(0.0035, 0.0, abs(door)); light *= 1.0 - 0.5 * smoothstep(0.002, 0.0, abs(part - 0.31)) * step(door, 0.0);
  float pane = min(box(vec2(abs(part - 0.31) - 0.039, q.y - tall * 0.215), vec2(0.026, tall * 0.1), 0.01), box(vec2(abs(abs(part - 0.31) - 0.195) , q.y - tall * 0.2), vec2(0.082, tall * 0.092), 0.014));
  light = mix(light, vec3(0.09), smoothstep(0.007, 0.004, pane)); glass = smoothstep(0.0015, -0.0015, pane);
  float dirt = fbm(vec2(q.x * 5.0, q.y * 9.0)); light *= 0.8 + 0.34 * dirt; light *= 1.0 - 0.35 * smoothstep(0.86, 1.0, up); light = mix(light, vec3(0.26, 0.15, 0.09), smoothstep(0.56, 0.8, dirt) * smoothstep(0.5, 1.0, up) * 0.6);
  return light;
}
/** The paint on the steel. at: the place in the words. reveal: how much is done. */
vec4 piece(vec2 at, float reveal, float k) {
  vec4 ink = inkAt(at); float depth = words(at) / uFont, fuzz = (noise(at * 0.9) - 0.5) * 0.012, order = ink.b; vec4 sum = vec4(0.0);
  float first = smoothstep(0.0, 0.05, reveal * 1.75 - order - 0.03), second = smoothstep(0.0, 0.05, reveal * 1.75 - 0.42 - order), third = smoothstep(0.0, 0.05, reveal * 1.75 - 0.7 - order);
  // A cloud of color behind it, then a thick block to the right and below.
  float cloud = depth + 0.075 * (noise(at / uFont * 6.0) - 0.5) + 0.03 * (noise(at / uFont * 17.0) - 0.5), mist = smoothstep(-0.21, -0.11, cloud) * (0.72 + 0.28 * step(0.3, noise(at * 1.3) + cloud * 2.0 + 0.45)); vec3 behind = mix(back(k), back(k) * 0.55, smoothstep(0.2, 0.8, at.y / uScreen.y));
  sum = mix(sum, vec4(behind, 1.0), mist * first * 0.92);
  vec2 dots = at / uFont * 15.0, did = floor(dots); float drop1 = length(fract(dots) - 0.3 - 0.4 * chance2(did)) - 0.24 * chance(did + 4.0); sum = mix(sum, vec4(high(k), 1.0), smoothstep(0.04, 0.0, drop1) * step(0.72, chance(did)) * smoothstep(-0.2, -0.13, cloud) * smoothstep(-0.04, -0.07, depth) * second);
  float block = -9.0; for (int i = 1; i <= 7; i++) block = max(block, words(at - vec2(0.0105, 0.0115) * uFont * float(i)) / uFont + 0.024); sum = mix(sum, vec4(vec3(0.035, 0.02, 0.07), 1.0), smoothstep(-0.003, 0.003, block + fuzz * 0.4) * second);
  // The outer line, the fill from one color to the other, and a dark line around it.
  sum = mix(sum, vec4(1.0, 1.0, 1.0, 1.0), smoothstep(-0.052, -0.047, depth + fuzz * 0.3) * smoothstep(-0.026, -0.032, depth) * third * 0.96); sum = mix(sum, vec4(0.035, 0.02, 0.07, 1.0), smoothstep(-0.033, -0.028, depth + fuzz * 0.25) * second);
  float top = clamp(0.5 + (at.y / uScreen.y - 0.5) * 2.6 + 0.1 * sin(at.x / uFont * 7.0 + ink.g), 0.0, 1.0); vec3 fill = mix(high(k), low(k), smoothstep(0.25, 0.75, top + 0.16 * (noise(at / uFont * 34.0) - 0.5)));
  fill = mix(fill, back(k) * 1.05, smoothstep(0.012, 0.0, depth - 0.012 - 0.006 * sin(at.y / uFont * 21.0)) * 0.42); vec2 bub = at / uFont * 9.0; vec2 bid = floor(bub); float bubble = length(fract(bub) - 0.3 - 0.4 * chance2(bid)) - 0.12 - 0.13 * chance(bid); fill = mix(fill, high(k + 0.0) * 1.05, smoothstep(0.03, 0.0, bubble) * step(0.55, chance(bid + 7.0)) * smoothstep(0.35, 0.9, top) * 0.85);
  sum = mix(sum, vec4(fill, 1.0), smoothstep(-0.003, 0.004, depth + fuzz * 0.35) * first);
  // White lines of light on the upper left, and a few stars.
  vec2 deeper = inward(at, uFont * 0.01); float side = dot(normalize(deeper + 1e-4), normalize(vec2(0.62, 0.78))); sum = mix(sum, vec4(1.0), smoothstep(0.0055, 0.0025, abs(depth - 0.021)) * smoothstep(0.72, 0.86, side) * step(0.36, noise(at / uFont * 5.0 + 3.0)) * third);
  vec2 s = at / uFont * 1.9, sid = floor(s), sd = (fract(s) - 0.5) * 1.0; float star = near(sd.x * sd.y * 190.0, 1.0) * smoothstep(0.17, 0.0, length(sd)); sum = mix(sum, vec4(1.0), smoothstep(0.35, 0.6, star) * step(0.5, chance(sid + 2.0)) * step(0.0, words(at - sd / 1.9 * uFont)) * third);
  // Paint that runs down.
  float lane = floor(at.x / uFont * 24.0), lk = chance(lane + 0.5), lx = abs(fract(at.x / uFont * 24.0) - 0.5) / 24.0; if (lk > 0.66) { vec2 foot = vec2((lane + 0.5) / 24.0 * uFont, at.y); float long1 = (0.05 + 0.17 * chance(lane + 3.0)) * smoothstep(0.35, 1.0, reveal), hit = 0.0; for (int i = 1; i <= 6; i++) { float dy = float(i) / 6.0 * long1; if (words(foot - vec2(0.0, dy) * uFont) / uFont > 0.0) { hit = max(hit, 1.0); break; } } float wide = 0.0042; sum = mix(sum, vec4(low(k) * 0.96, 1.0), hit * smoothstep(wide, wide * 0.6, lx) * step(depth, 0.0) * first); }
  return sum;
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen; float ratio = uScreen.x / uScreen.y; vec2 p = vec2((at.x - 0.5) * ratio, at.y); vec3 light;
  // The yard: dark sky, lamps on poles, wires, the city far away.
  light = mix(vec3(0.045, 0.065, 0.17), vec3(0.32, 0.17, 0.22), smoothstep(0.0, 0.8, at.y)); vec2 c = vec2(p.x * 26.0, 0.0), cid = floor(c); float roof = 0.6 - 0.16 * chance(cid.x + 3.0); if (at.y > roof && at.y < uCarFoot) { light = vec3(0.025, 0.025, 0.05); vec2 w = vec2(fract(c.x) * 5.0, at.y * 90.0); light += vec3(1.0, 0.7, 0.35) * step(0.72, chance(floor(w) + cid.x * 9.0)) * step(0.3, fract(w.x)) * step(0.4, fract(w.y)) * 0.42; }
  for (int i = 0; i < 2; i++) { float x = i == 0 ? -0.62 : 0.66; vec2 d = p - vec2(x * ratio * 0.56, 0.055); light += vec3(1.0, 0.74, 0.42) * (0.007 / (dot(d, d) + 0.0035)) * 0.42; }
  if (at.y > uCarFoot) light = vec3(0.018, 0.017, 0.022);
  float shake = sin(uTime * 38.0) * 0.0009 * uNext.y, top = uCarTop + shake, foot = uCarFoot + shake, tall = foot - top;
  // Two cars, one behind the other.
  for (int i = 0; i < 2; i++) {
    float left = (0.5 - 0.5 * uTrain.y / uScreen.x) * uScreen.x + (float(i) * uTrain.y) - uTrain.x, x = (spot.x - left) / uScreen.y, long1 = (uTrain.y - uScreen.y * 0.045) / uScreen.y; vec2 q = vec2(x, at.y - top); float side = box(q - vec2(long1 * 0.5, tall * 0.5), vec2(long1, tall) * 0.5, 0.022);
    float join = box(q - vec2(long1 + 0.022, tall * 0.55), vec2(0.026, tall * 0.36), 0.0); light = mix(light, vec3(0.02) + 0.03 * step(0.5, fract(q.x * 90.0)), smoothstep(0.001, -0.001, join));
    if (side < 0.002) {
      float glass; vec3 metal = steel(q, tall, glass); vec4 paint = vec4(0.0); if (i == 0) paint = piece(spot + vec2(uTrain.x, 0.0), uTrain.z, uTrain.w);
      vec3 window1 = mix(vec3(0.05, 0.07, 0.11), vec3(0.95, 0.74, 0.4), (0.5 + 0.18 * sin(q.x * 31.0)) * smoothstep(0.4, 0.1, abs(q.y / tall - 0.2)) * 0.5) ; metal = mix(metal, window1, glass);
      float grit = noise(spot * 1.7); vec3 tint = paint.rgb * (0.86 + 0.16 * grit) * (0.9 + 0.12 * sin(q.y * 190.0) * step(0.4, q.y / tall) * step(q.y / tall, 0.93)); vec3 seen = mix(metal, tint, paint.a * (1.0 - 0.1 * glass));
      // Light of the lamps above, and the round roof.
      float lamp = exp(-length((p - vec2(-0.35 * ratio, 0.1)) * vec2(0.62, 1.0)) * 1.1) + exp(-length((p - vec2(0.37 * ratio, 0.1)) * vec2(0.62, 1.0)) * 1.1); seen *= 0.46 + 0.86 * lamp; seen += vec3(1.0, 0.86, 0.62) * near(q.y - 0.013, 0.007) * 0.4 * lamp; seen *= 1.0 - 0.55 * smoothstep(0.03, 0.0, q.y - 0.002) * 0.6; seen += vec3(0.6, 0.65, 0.75) * pow(max(0.0, 1.0 - abs(fract((q.x + q.y * 0.4) * 0.8 - 0.2) - 0.5) * 9.0), 2.0) * 0.05;
      light = mix(light, seen, smoothstep(0.0012, -0.0012, side));
    }
    // Wheels below it.
    for (int w = 0; w < 4; w++) { float n = float(w), wx = n < 1.5 ? 0.13 + n * 0.135 : long1 - 0.13 - (n - 2.0) * 0.135; vec2 d = q - vec2(wx, tall + 0.036); float r = length(d); vec3 wheel = vec3(0.075, 0.07, 0.075) + vec3(0.34, 0.33, 0.33) * near(r - 0.035, 0.0035) + 0.12 * step(abs(sin(atan(d.y, d.x) * 2.0 - uTrain.x / uScreen.y / 0.04 * 2.0)) * r, 0.0045) * step(r, 0.03); light = mix(light, wheel, smoothstep(0.0415, 0.0395, r)); }
    float frame = box(q - vec2(long1 * 0.5, tall + 0.013), vec2(long1 * 0.49, 0.013), 0.0); light = mix(light, vec3(0.045, 0.04, 0.045), smoothstep(0.001, -0.001, frame));
  }
  // Rails, stones and weeds.
  float ground = foot + 0.077; if (at.y > ground) { float down = at.y - ground; float stones = noise(vec2(p.x * 95.0, at.y * 190.0)) * 0.6 + noise(vec2(p.x * 40.0, at.y * 90.0)) * 0.4; light = vec3(0.095, 0.08, 0.075) * (0.35 + 1.05 * stones) * (0.7 + 0.5 * exp(-abs(abs(p.x) - 0.35 * ratio) * 2.0)); light = mix(light, vec3(0.56, 0.5, 0.45), near(down - 0.004, 0.0035)); light = mix(light, vec3(0.1, 0.055, 0.03), step(0.004, down - 0.004) * step(down, 0.016) * 0.8); }
  // The can that sprays, and its mist.
  if (uCan.z > 0.0) { vec2 d = (spot - uCan.xy) / uFont; vec3 tint = uTrain.z < 0.5 ? low(uTrain.w) : vec3(0.08, 0.05, 0.12); float r = length(d); light = mix(light, tint, near(r, 0.09) * 0.55 * (0.6 + 0.6 * noise(spot * 0.8 + uTime * 40.0)));
    vec2 q = turn(-0.35) * (d - vec2(0.21, 0.13)); float can = box(q, vec2(0.052, 0.125), 0.016), neck = box(q - vec2(0.0, -0.14), vec2(0.024, 0.018), 0.006), cap = box(q - vec2(-0.006, -0.17), vec2(0.015, 0.016), 0.005); float round = 0.45 + 0.75 * sqrt(max(0.0, 1.0 - pow(q.x / 0.053, 2.0))) * (0.7 + 0.4 * smoothstep(0.03, -0.04, q.x)); float aa = 1.2 / uFont;
    vec2 cone = d - vec2(0.13, -0.045); float along = dot(cone, normalize(vec2(-0.13, 0.045))), across = abs(dot(cone, normalize(vec2(0.045, 0.13)))); light = mix(light, tint, step(0.0, along) * smoothstep(0.15, 0.05, along) * smoothstep(0.012 + along * 0.3, 0.0, across) * 0.5);
    light = mix(light, mix(vec3(0.85), tint, step(abs(q.y - 0.01), 0.075)) * round, smoothstep(aa, -aa, can)); light = mix(light, vec3(0.62) * round, smoothstep(aa, -aa, neck)); light = mix(light, vec3(0.95), smoothstep(aa, -aa, cap)); }
  light *= 1.0 - 0.42 * smoothstep(0.18, 0.75, dot(at - 0.5, at - 0.5) * 1.6);
  colour = vec4(grain(clamp(light, 0.0, 1.0)), 1.0);
}`;
