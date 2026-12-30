import { COVER, CROWD, GRAIN } from '../shared/glsl.js';

/** A forest after sunset, with mist between the trees. The fireflies light it. */
export const FOREST_FRAGMENT = `${COVER}${GRAIN}
uniform sampler2D uLights, uGlow0, uGlow1, uGlow2;
float trunks(float x, float up, float seed, float wide, out float edge) {
  float id = floor(x), f = fract(x) - 0.5, n = chance(id + seed);
  float lean = (chance(id + seed + 5.0) - 0.5) * 0.22, w = wide * (0.55 + 0.9 * n) * (1.0 + 0.55 * exp(-up * 11.0));
  float d = abs(f - (n - 0.5) * 0.4 - lean * (up - 0.3) - 0.012 * sin(up * 21.0 + n * 30.0)) - w;
  // Branches near the top.
  float side = f - (n - 0.5) * 0.4, k = fract(up * 5.0 + n) , limb = abs(abs(side) * (0.5 + 0.5 * n) + 0.1 - k * 0.2) - 0.012 * (1.0 - abs(side) * 1.6);
  if (up > 0.45 && n > 0.3) d = min(d, max(limb, abs(side) - 0.46));
  edge = (f - (n - 0.5) * 0.4) / w;
  return d;
}
void main() {
  vec2 at = spotAt() / uScreen; float ratio = uScreen.x / uScreen.y, x = (at.x - 0.5) * ratio, up = 1.0 - at.y;
  float floor1 = 0.2;
  vec3 sky = mix(vec3(0.2, 0.32, 0.36), vec3(0.018, 0.05, 0.1), smoothstep(0.15, 1.0, up + 0.25 * abs(x)));
  sky += vec3(0.32, 0.3, 0.19) * exp(-length(vec2(x + 0.1, (up - 0.42) * 1.3)) * 3.2) * 0.75;
  vec3 near0 = texture(uGlow1, vAt).rgb, wide = texture(uGlow2, vAt).rgb;
  vec3 picture = sky;
  for (int i = 0; i < 4; i++) {
    float n = float(i), edge, scale = 6.4 - 1.35 * n;
    float px = x * scale + n * 3.7 + 0.03 * n * sin(uTime * 0.05), d = trunks(px, up + 0.02 * n, n * 13.0, 0.052 + 0.012 * n, edge);
    float there = smoothstep(0.008, -0.008, d) * step(floor1 - 0.05 * n - 0.03, up);
    float bark = noise(vec2(px * 30.0, up * 9.0)) * 0.6 + 0.4 * noise(vec2(px * 70.0, up * 30.0));
    vec3 wood = mix(vec3(0.085, 0.16, 0.185), vec3(0.008, 0.017, 0.021), n / 3.0) * (0.7 + 0.6 * bark);
    wood += (near0 * 0.3 + wide * 0.75) * (0.25 + 0.75 * bark) * (0.4 + 0.6 * smoothstep(-1.0, 1.0, edge)) * (0.35 + 0.12 * n);
    picture = mix(picture, wood, there);
    // Leaves at the top, and mist in front of each row.
    float leaves = smoothstep(0.5, 0.62, fbm(vec2(x * (4.5 - 0.5 * n) + n * 5.0, up * 4.2 + n)) + (up - 0.93) * 1.5);
    picture = mix(picture, wood * 0.75, leaves);
    float mist = smoothstep(0.62, 0.06, abs(up - floor1 - 0.03) * (1.5 + 0.55 * n)) * fbm3(vec2(x * 2.0 + uTime * 0.03 * (n + 1.0) + n * 4.0, up * 5.0));
    picture = mix(picture, vec3(0.2, 0.33, 0.35) + wide * 0.9, mist * (0.66 - 0.12 * n));
  }
  // The ground with moss.
  float ground = floor1 - 0.055 + 0.03 * noise(vec2(x * 3.0, 1.0));
  vec3 moss = mix(vec3(0.016, 0.034, 0.026), vec3(0.045, 0.085, 0.045), noise(vec2(x * 60.0, up * 130.0)));
  moss += (wide * 0.8 + near0 * 0.3) * vec3(0.35, 0.5, 0.2);
  picture = mix(picture, moss, smoothstep(0.012, -0.012, up - ground));
  picture += texture(uLights, vAt).rgb;
  picture += texture(uGlow0, vAt).rgb * 0.5 + near0 * 0.34 + wide * 0.24;
  // Tall grass in front, which the lights shine through.
  for (int i = 0; i < 3; i++) {
    float n = float(i), scale = 46.0 - 11.0 * n, px = x * scale + n * 7.3;
    for (int k = -2; k <= 2; k++) {
      float id = floor(px) + float(k), seed = chance(id + n * 31.0), tall = (0.075 + 0.17 * seed * seed) * (0.72 + 0.3 * n);
      float t = clamp(up / tall, 0.0, 1.0), sway = (seed - 0.5) * 2.6 + 0.8 * sin(uTime * 0.7 + id * 0.09 + n) + uHand.z * 2.2 * near((x - (uHand.x / uScreen.x - 0.5) * ratio) * 4.0, 1.0) * clamp(uSwipe.x / 600.0, -1.0, 1.0);
      float d = abs(px - id - 0.5 - sway * t * t) - 0.17 * (1.0 - t * t);
      vec3 blade = mix(vec3(0.012, 0.028, 0.02), vec3(0.03, 0.065, 0.035), seed) * (1.25 - 0.3 * n) + (wide * 0.7 + near0 * 0.4) * vec3(0.4, 0.55, 0.2) * t;
      picture = mix(picture, blade, smoothstep(0.06, -0.06, d) * step(up, tall));
    }
  }
  picture *= 1.0 - 0.5 * smoothstep(0.14, 0.7, dot(vAt - 0.5, vAt - 0.5) * 1.7);
  colour = vec4(grain(film(picture * 1.25)), 1.0);
}`;

export const FLY_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, light
layout(location=1) in vec4 aKind; // way it flies, seed, 0, 0
out vec2 vAt;
flat out vec3 vKind;
void main() {
  vAt = corner();
  float c = cos(aKind.x), s = sin(aKind.x);
  gl_Position = place(aSpot.xy + mat2(c, s, -s, c) * vAt * aSpot.z);
  vKind = vec3(aSpot.w, aKind.y, aSpot.z);
}`;

export const FLY_FRAGMENT = `#version 300 es
precision highp float;
uniform float uTime;
in vec2 vAt;
flat in vec3 vKind;
out vec4 colour;
void main() {
  float light = vKind.x;
  vec2 tail = vAt - vec2(-0.1, 0.0); float far = length(tail);
  vec3 lamp = mix(vec3(0.62, 1.0, 0.16), vec3(1.0, 0.82, 0.22), vKind.y);
  vec3 sum = lamp * (exp(-dot(tail * vec2(3.6, 5.6), tail * vec2(3.6, 5.6))) * 2.6 + exp(-far * far * 9.0) * 0.42) * light + vec3(1.0, 1.0, 0.72) * exp(-dot(tail * vec2(6.0, 9.0), tail * vec2(6.0, 9.0))) * 2.4 * light;
  // Its body, and two wings that beat too fast to see.
  float body = smoothstep(0.02, -0.02, length((vAt - vec2(0.12, 0.0)) * vec2(1.0, 2.6)) - 0.17), wing = smoothstep(0.03, -0.03, length((vec2(vAt.x - 0.08, abs(vAt.y) - 0.2)) * vec2(2.0, 1.0)) - 0.17);
  sum += vec3(0.4, 0.42, 0.28) * wing * 0.22 * (0.3 + light);
  colour = vec4(mix(sum, vec3(0.05, 0.03, 0.01) + lamp * light * 0.25, body), body * 0.85);
}`;
