import { COVER, CROWD, INK } from '../shared/glsl.js';

/** Moss and old wood at night, very close to the ground. */
export const MOSS_FRAGMENT = `${COVER}${INK}
/** A tall one far away, only a soft shine. */
vec3 far1(vec2 p, vec2 foot, float size, vec3 tint) {
  vec2 q = (p - foot) / size; q.x += 0.12 * q.y * q.y; float stem = near(q.x, 0.07) * smoothstep(0.0, -0.1, q.y) * smoothstep(-1.05, -0.9, q.y);
  vec2 c = q - vec2(0.12, -1.0); float cap = smoothstep(1.1, 0.75, length(c * vec2(1.7, 2.7 - 1.0 * step(0.0, c.y) * -3.0))) * smoothstep(0.1, 0.0, c.y);
  float under = near(length(c * vec2(1.1, 2.0)), 0.75);
  return tint * (cap * 0.34 + stem * 0.16 + under * 0.17);
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen; float ratio = uScreen.x / uScreen.y; vec2 p = vec2((at.x - 0.5) * ratio, at.y);
  vec3 light = mix(vec3(0.008, 0.02, 0.045), vec3(0.006, 0.03, 0.034), at.y);
  // Moonlight between the trunks.
  float slant = p.x * 1.1 + at.y * 0.42, beams = fbm3(vec2(slant * 6.0, uTime * 0.04)) * smoothstep(1.0, 0.0, at.y); light += vec3(0.06, 0.12, 0.2) * smoothstep(0.4, 0.75, beams) * 0.9;
  for (int i = 0; i < 3; i++) {
    float n = float(i), x = p.x * (4.4 - 1.0 * n) + n * 2.3, id = floor(x), k = chance(id + n * 9.0), d = abs(fract(x) - 0.5 + 0.3 * (k - 0.5) + 0.02 * sin(at.y * 13.0 + k * 20.0)) - (0.085 + 0.07 * k) * (1.0 + 0.7 * smoothstep(0.65, 1.0, at.y));
    light = mix(light, mix(vec3(0.02, 0.045, 0.07), vec3(0.003, 0.007, 0.011), n * 0.5), smoothstep(0.03, -0.03, d) * step(0.3, k) * (0.72 + 0.1 * n));
  }
  float pulse = 0.85 + 0.15 * sin(uTime * 0.8);
  float narrow = min(1.0, ratio / 1.5); // a phone sees them closer together
  light += far1(p, vec2(-0.7 * narrow, 0.98), 0.62 * mix(0.62, 1.0, narrow), vec3(0.05, 0.42, 0.5)) * pulse + far1(p, vec2(-0.53 * narrow, 0.99), 0.34 * mix(0.62, 1.0, narrow), vec3(0.1, 0.45, 0.3)) * pulse;
  light += far1(p, vec2(0.68 * narrow, 1.0), 0.52 * mix(0.62, 1.0, narrow), vec3(0.42, 0.12, 0.5)) * (2.0 - pulse) + far1(p, vec2(0.82 * narrow, 0.98), 0.3 * mix(0.62, 1.0, narrow), vec3(0.5, 0.2, 0.12)) * (1.9 - pulse);
  float mist = fbm(vec2(p.x * 1.6 + uTime * 0.025, at.y * 3.0)); light += vec3(0.02, 0.065, 0.075) * mist * smoothstep(0.25, 0.95, at.y);
  // The forest floor.
  float ground = 0.885 + 0.03 * noise(vec2(p.x * 3.0, 2.0)) - 0.012 * noise(vec2(p.x * 45.0, 1.0)), fuzz = noise(p * vec2(170.0, 80.0)) * noise(p * 23.0);
  light = mix(light, vec3(0.012, 0.045, 0.02) + vec3(0.05, 0.13, 0.05) * fuzz, smoothstep(-0.006, 0.006, at.y - ground));
  // Letters of moss.
  float rough = (noise(spot / uFont * 68.0) - 0.5) * 0.018 + (noise(spot / uFont * 21.0) - 0.5) * 0.016, depth = words(spot) / uFont + rough;
  float born = smoothstep(0.0, 1.0, (uAge - 0.1 - inkAt(spot).b * 1.4) / 0.8), cut = depth - (1.0 - born) * 0.09;
  light *= 1.0 - 0.5 * smoothstep(-0.07, 0.0, words(spot - vec2(0.012, 0.03) * uFont) / uFont) * born;
  vec2 deeper = inward(spot, uFont * 0.012); float round = clamp(depth / 0.05, 0.0, 1.0);
  float tuft = noise(spot / uFont * vec2(110.0, 62.0)), lump = noise(spot / uFont * 26.0); vec3 facing = normalize(vec3(-deeper * (1.0 - round) * 1.3, 0.8));
  vec3 moss = mix(vec3(0.012, 0.045, 0.02), vec3(0.085, 0.2, 0.055), tuft * (0.35 + 0.8 * lump)) * (0.5 + 0.9 * max(0.0, dot(facing, normalize(vec3(-0.3, -0.75, 0.5)))));
  moss += vec3(0.02, 0.06, 0.09) * smoothstep(0.4, 1.0, -facing.y * 1.4);
  light = mix(light, moss * 1.9 + vec3(0.004, 0.03, 0.03), sharp(cut * uFont) * step(0.001, born));
  colour = vec4(light, 1.0);
}`;

export const SHROOM_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y of its foot, size, bend
layout(location=1) in vec4 aKind; // how far it has grown, seed, light, color
out vec2 vAt;
flat out vec4 vKind;
void main() {
  vec2 at = corner() * vec2(1.25, 1.45) + vec2(0.0, -1.0);
  gl_Position = place(aSpot.xy + (at + vec2(aSpot.w * at.y * at.y * 0.5, 0.0)) * aSpot.z);
  vAt = vec2(at.x, -at.y); vKind = aKind;
}`;

export const SHROOM_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
float near(float far, float wide) { return exp(-far * far / (wide * wide)); }
vec3 tint(float k) { return k < 0.5 ? vec3(0.1, 0.95, 0.85) : k < 1.5 ? vec3(0.35, 1.0, 0.35) : k < 2.5 ? vec3(0.75, 0.35, 1.0) : k < 3.5 ? vec3(1.0, 0.5, 0.18) : vec3(0.2, 0.6, 1.0); }
void main() {
  float grown = vKind.x, seed = vKind.y, light = vKind.z; vec3 own = tint(mod(vKind.w, 5.0)), pale = mix(own, vec3(1.0), 0.6);
  // First a small button, later a wide hat on a long stem.
  float tall = (0.45 + 1.05 * grown) * (0.8 + 0.4 * seed), wide = (0.3 + 0.62 * smoothstep(0.3, 1.0, grown)) * (0.85 + 0.3 * fract(seed * 7.0)), high = mix(0.42, 0.5 - 0.18 * fract(seed * 5.0), grown);
  vec2 p = vAt; float soft = fwidth(p.x) * 1.2;
  float foot = 0.085 + 0.05 * exp(-p.y * 7.0), stem = smoothstep(soft, -soft, abs(p.x) - foot) * step(-0.12, p.y) * step(p.y, tall);
  float side = p.x / foot; vec3 sum = (pale * (0.14 + 0.34 * smoothstep(0.0, tall, p.y)) * (0.65 + 0.35 * sqrt(max(0.0, 1.0 - side * side)))) * stem * (0.35 + 0.65 * light);
  float solid = stem;
  vec2 c = vec2(p.x / wide, (p.y - tall) / high); float edge = 0.1 * (1.0 - c.x * c.x);
  // Under the hat: thin plates full of light.
  float under = smoothstep(0.05, -0.05, length(vec2(c.x, (c.y + 0.0) * 3.4)) - 0.97) * step(c.y, 0.06);
  float plates = 0.6 + 0.4 * cos(c.x * 34.0 / (0.35 + abs(c.y) * 3.0));
  sum = mix(sum, (own * 1.5 + 0.25) * plates * light, under); solid = max(solid, under);
  float hat = smoothstep(0.03, -0.03, length(c) - 1.0) * step(-edge * 1.4, c.y);
  vec3 n = normalize(vec3(c.x, -c.y, sqrt(max(0.05, 1.0 - dot(c, c))))); float lamp = max(0.0, dot(n, normalize(vec3(-0.45, -0.7, 0.55))));
  vec3 skin = own * (0.16 + 0.42 * light * (0.45 + 0.75 * smoothstep(0.75, -0.1, c.y))) + vec3(0.35, 0.5, 0.65) * lamp * 0.2;
  float spots = smoothstep(0.17, 0.11, length(vec2(abs(c.x) - 0.45 - 0.1 * seed, c.y - 0.42))) + smoothstep(0.14, 0.09, length(c - vec2(0.05 - 0.2 * seed, 0.72))) + smoothstep(0.12, 0.07, length(c - vec2(-0.08 + 0.3 * seed, 0.22)));
  skin = mix(skin, pale * (0.35 + 0.95 * light), clamp(spots, 0.0, 1.0) * 0.85);
  skin += pale * near(c.y + edge, 0.09) * 0.8 * light + vec3(1.0) * pow(lamp, 20.0) * 0.3;
  sum = mix(sum, skin, hat); solid = max(solid, hat);
  colour = vec4(sum * solid, solid) * smoothstep(0.0, 0.08, grown);
}`;

export const SPORE_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, light
layout(location=1) in vec4 aKind; // seed, 0, 0, 0
out vec2 vAt;
flat out vec2 vKind;
void main() { vAt = corner(); gl_Position = place(aSpot.xy + vAt * aSpot.z); vKind = vec2(aKind.x, aSpot.w); }`;

export const SPORE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec2 vKind;
out vec4 colour;
void main() {
  float far = dot(vAt, vAt); vec3 tint = vKind.x < 0.45 ? vec3(0.25, 1.0, 0.8) : vKind.x < 0.75 ? vec3(0.65, 1.0, 0.35) : vec3(0.85, 0.5, 1.0);
  colour = vec4(tint * (exp(-far * 22.0) * 2.2 + exp(-far * 5.0) * 0.3) * smoothstep(1.0, 0.5, far) * vKind.y, 0.0);
}`;
