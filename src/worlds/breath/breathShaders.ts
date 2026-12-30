import { COVER, INK } from '../shared/glsl.js';

/** Someone made of light, who sits and breathes. The words are what they breathe out. */
export const BREATH_FRAGMENT = `${COVER}${INK}
uniform float uBreath, uFlow, uDeep; // how full the chest is, rings that went out, how deep it is
float melt(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float limb(vec2 p, vec2 a, vec2 b, float from, float to) { vec2 q = p - a, d = b - a; float t = clamp(dot(q, d) / dot(d, d), 0.0, 1.0); return length(q - d * t) - mix(from, to, t); }
/** Below 0 inside of the body. The hips are at 0, up is above. */
float body(vec2 p) {
  p.x = abs(p.x); float b = uBreath * 0.022;
  float chest = limb(p, vec2(0.0, 0.16), vec2(0.0, 0.42 + b), 0.115, 0.135 + b), shoulder = limb(p, vec2(0.0, 0.5 + b), vec2(0.165, 0.475 + b), 0.055, 0.052);
  float torso = melt(chest, shoulder, 0.09), neck = limb(p, vec2(0.0, 0.52), vec2(0.0, 0.64 + b), 0.046, 0.04), head = length((p - vec2(0.0, 0.735 + b * 1.3)) * vec2(1.16, 0.93)) - 0.082;
  float arm = melt(limb(p, vec2(0.185, 0.46 + b), vec2(0.285, 0.23 + 0.4 * b), 0.046, 0.034), limb(p, vec2(0.285, 0.23 + 0.4 * b), vec2(0.335, 0.045), 0.033, 0.024), 0.02);
  float leg = melt(limb(p, vec2(0.08, 0.05), vec2(0.39, -0.015), 0.085, 0.058), limb(p, vec2(0.39, -0.03), vec2(0.03, -0.075), 0.054, 0.042), 0.035), bun = length(p - vec2(0.0, 0.845 + b * 1.3)) - 0.034;
  return melt(melt(melt(torso, neck, 0.06), min(head, bun), 0.02), min(arm, leg), 0.028);
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen; float ratio = uScreen.x / uScreen.y, size = min(0.82, 0.86 * ratio); vec2 p = vec2((at.x - 0.5) * ratio, 0.875 - at.y) / size;
  vec2 heart = vec2(0.0, 0.42); float from = length(p - heart), way = atan(p.y - heart.y, p.x - heart.x);
  // Warm darkness that gets lighter with every breath.
  float air = 0.4 + 0.6 * uBreath; vec3 light = mix(vec3(0.06, 0.02, 0.035), vec3(0.008, 0.004, 0.016), smoothstep(0.0, 1.3, from)) ;
  light += vec3(0.2, 0.07, 0.035) * exp(-from * 2.6) * air * (0.6 + 0.5 * uDeep);
  vec2 drift = p * 2.2; float veil = fbm(drift + vec2(fbm3(drift + uTime * 0.05), -uTime * 0.03) + uFlow * 0.2); light += mix(vec3(0.13, 0.04, 0.1), vec3(0.2, 0.09, 0.02), veil) * smoothstep(0.45, 0.85, veil) * air * 0.42;
  // Rings of petals that open around the body.
  for (int i = 0; i < 5; i++) {
    float n = float(i), t = fract(uFlow * 0.2 + n * 0.2), r = 0.12 + t * (1.15 + 0.5 * uDeep), many = 6.0 + 6.0 * floor(mod(uFlow * 0.2 + n * 0.2, 2.0)) + 6.0;
    float petal = r * (1.0 + 0.055 * abs(cos(way * many * 0.5)) + 0.01 * sin(way * 3.0 + uTime)), line = near(from - petal, 0.0035 + 0.006 * t) + 0.3 * near(from - petal, 0.03);
    vec3 tint = mix(vec3(1.0, 0.72, 0.36), vec3(0.75, 0.32, 0.72), t); light += tint * line * smoothstep(0.0, 0.12, t) * (1.0 - t) * (1.0 - t) * (0.5 + 0.7 * uDeep);
  }
  for (int i = 0; i < 4; i++) { float age = uTaps[i].z, far = length(spot - uTaps[i].xy) / uFont; light += vec3(1.0, 0.72, 0.42) * near(far - age * 0.55, 0.012 + 0.03 * age) * exp(-age * 0.85) * 0.7; }
  // The body, drawn with light: bright at its edge, stars inside.
  float d = body(p), edge = near(d, 0.0042) * 1.05 + near(d, 0.022) * 0.34, inside = smoothstep(0.003, -0.003, d);
  light = mix(light, light * 0.45 + vec3(0.05, 0.02, 0.028), inside); vec3 aura = mix(vec3(1.0, 0.62, 0.28), vec3(1.0, 0.36, 0.5), smoothstep(0.7, 0.0, p.y));
  light += aura * (edge * (0.6 + 0.5 * uBreath) + exp(-max(d, 0.0) * 9.0) * (1.0 - inside) * 0.16 * air);
  vec2 g = p * 46.0 + vec2(0.0, -uFlow * 0.7), id = floor(g); float star = near(length(fract(g) - 0.25 - 0.5 * chance2(id)), 0.1) * step(0.55, chance(id)); light += mix(aura, vec3(1.0, 0.9, 0.75), 0.4) * star * inside * (0.35 + 0.65 * sin(uTime * 1.5 + chance(id + 2.0) * 40.0) * sin(uTime * 1.5 + chance(id + 2.0) * 40.0)) * 0.9;
  // Seven small lights along the spine.
  for (int i = 0; i < 7; i++) { float n = float(i), y = 0.03 + n * 0.131 + uBreath * 0.02 * n / 6.0; vec3 tint = 0.55 + 0.45 * cos(6.283 * (n / 8.5 + vec3(0.0, 0.67, 0.33))); float lit = 0.35 + 0.65 * smoothstep(0.0, 1.0, uBreath * 7.6 - n), r = length(p - vec2(0.0, y)); light += tint * (near(r, 0.0095) * 1.5 + near(r, 0.036) * 0.42) * lit; }
  // They sit on still water.
  float down = -0.125 - p.y; if (down > 0.0) { vec2 m = vec2(p.x + 0.012 * sin(down * 90.0 - uTime * 1.2) * (0.3 + down * 4.0), -0.125 + down * 1.4); float md = body(m); light *= 0.6; light += aura * (near(md, 0.012) * 0.4 + smoothstep(0.02, -0.02, md) * 0.05) * exp(-down * 9.0); light += vec3(0.6, 0.3, 0.16) * near(down, 0.0025) * exp(-abs(p.x) * 1.6) * 0.5; }
  // The words: light that gets brighter as the chest fills.
  vec4 ink = inkAt(spot); float born = smoothstep(0.0, 1.0, (uAge - 0.6 - 1.5 * length(vec2((spot.x / uScreen.x - 0.5), 0.0))) / 2.4);
  vec2 sway = vec2(noise(spot / uFont * 4.0 + uTime * 0.16), noise(spot / uFont * 4.0 + 7.0 - uTime * 0.14)) - 0.5; float loose = 0.012 + 0.5 * (1.0 - born) * (1.0 - born), depth = words(spot + sway * loose * uFont) / uFont;
  float soft = 0.004 + 0.12 * (1.0 - born), solid = smoothstep(-soft, soft, depth) * born, flow = fbm3(spot / uFont * vec2(9.0, 5.0) + vec2(0.0, uTime * 0.35) + sway * 3.0);
  light *= 1.0 - 0.55 * smoothstep(-0.13, 0.0, depth) * born; vec3 gold = mix(vec3(1.0, 0.56, 0.2), vec3(1.0, 0.88, 0.62), smoothstep(0.0, 0.055, depth));
  light = mix(light, gold * gold * (0.34 + 0.4 * uBreath) * (0.5 + 0.8 * flow), solid * 0.96); light += vec3(1.0, 0.82, 0.5) * near(depth, 0.0055) * born * (0.42 + 0.4 * uBreath); light += vec3(1.0, 0.5, 0.2) * exp(min(depth, 0.0) * 22.0) * (1.0 - solid) * born * (0.07 + 0.16 * uBreath);
  // Dust that is breathed in and out.
  for (int i = 0; i < 2; i++) { float scale = 13.0 + 8.0 * float(i); vec2 pull = p - heart; vec2 h = (heart + pull * (1.0 + 0.07 * uBreath)) * scale + float(i) * 6.0 + vec2(uTime * 0.05, uTime * 0.03), c = floor(h); float n = chance(c), r = length(fract(h) - 0.2 - 0.6 * chance2(c)); light += vec3(1.0, 0.75, 0.5) * near(r, 0.03 + 0.03 * n) * step(0.62, n) * (0.4 + 0.6 * sin(uTime + n * 50.0) * sin(uTime + n * 50.0)) * 0.5; }
  colour = vec4(light, 1.0);
}`;
