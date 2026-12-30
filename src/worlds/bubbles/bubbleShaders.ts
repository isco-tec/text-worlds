import { COVER, CROWD, GRAIN } from '../shared/glsl.js';

/** A garden in summer, very far out of focus. */
export const GARDEN_FRAGMENT = `${COVER}${GRAIN}
void main() {
  vec2 at = spotAt() / uScreen; float ratio = uScreen.x / uScreen.y; vec2 p = vec2((at.x - 0.5) * ratio, at.y);
  vec3 picture = mix(vec3(0.36, 0.62, 0.72), vec3(0.09, 0.3, 0.2), smoothstep(0.05, 0.6, at.y + 0.14 * sin(p.x * 3.0 + 1.0) + 0.1 * noise(p * 3.0)));
  picture = mix(picture, vec3(0.2, 0.44, 0.13), smoothstep(0.55, 1.05, at.y + 0.05 * sin(p.x * 5.0)));
  picture += vec3(0.8, 0.68, 0.34) * exp(-length(p - vec2(-0.62, 0.05)) * 2.2) * 0.7;
  // Leaves, light and flowers, each a soft round spot.
  for (int i = 0; i < 4; i++) {
    float n = float(i), scale = 8.5 - 1.7 * n; vec2 g = p * scale + n * 3.7 + 0.05 * vec2(sin(uTime * 0.23 + n), cos(uTime * 0.19 + n * 2.0)), id = floor(g);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = id + vec2(x, y), center = c + 0.15 + 0.7 * chance2(c + n * 5.0); float seed = chance(c + n * 11.0), high = center.y / scale - n * 3.7 / scale;
      float size = 0.34 + 0.32 * seed, d = length(g - center), disc = smoothstep(size, size - 0.16, d) * (0.72 + 0.28 * smoothstep(size - 0.3, size - 0.06, d));
      vec3 tint = seed < 0.5 ? vec3(0.13, 0.4, 0.16) : seed < 0.72 ? vec3(0.42, 0.62, 0.17) : seed < 0.82 ? vec3(0.98, 0.52, 0.62) : seed < 0.91 ? vec3(1.0, 0.86, 0.45) : vec3(0.86, 0.95, 0.98);
      float bloom = seed > 0.72 && seed < 0.82 ? smoothstep(0.45, 0.8, high) : 1.0;
      picture = mix(picture, tint, disc * bloom * (0.2 + 0.18 * chance(c + 3.0)));
    }
  }
  picture *= 0.86 - 0.34 * smoothstep(0.12, 0.72, dot(at - 0.5, at - 0.5) * 1.7);
  colour = vec4(grain(picture * 0.86), 1.0);
}`;

export const BUBBLE_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, seed
layout(location=1) in vec4 aKind; // wobble, way of the wobble, how thin its skin is, 0
out vec2 vAt;
flat out vec4 vKind;
void main() {
  vec2 at = corner() * 1.12;
  float c = cos(aKind.y), s = sin(aKind.y); mat2 way = mat2(c, s, -s, c);
  gl_Position = place(aSpot.xy + way * (vec2(1.0 + aKind.x, 1.0 - aKind.x) * (at * way)) * aSpot.z);
  vAt = at;
  vKind = vec4(aSpot.w, aKind.z, aSpot.z, 0.0);
}`;

export const BUBBLE_FRAGMENT = `#version 300 es
precision highp float;
uniform float uTime, uRatio;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
float chance(vec2 n) { vec3 p = fract(vec3(n.xyx) * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec2 at) { vec2 c = floor(at), f = fract(at); f = f * f * (3.0 - 2.0 * f); return mix(mix(chance(c), chance(c + vec2(1, 0)), f.x), mix(chance(c + vec2(0, 1)), chance(c + vec2(1, 1)), f.x), f.y); }
void main() {
  float far = length(vAt), seed = vKind.x, soft = 1.3 / (vKind.z * uRatio);
  float solid = smoothstep(1.0 + soft, 1.0 - soft, far);
  if (solid < 0.004) discard;
  float up = sqrt(max(0.0, 1.0 - far * far)), edge = pow(max(1e-6, 1.0 - up), 1.7);
  // The skin is thin at the top and thick below, and it swims. That gives it its colors.
  vec2 q = vAt * 1.7 + vec2(seed * 40.0, uTime * 0.13);
  float swim = noise(q * 1.5 + 1.6 * vec2(noise(q + uTime * 0.2), noise(q + 5.0 - uTime * 0.17)));
  float thick = (0.42 + 0.5 * vAt.y * 0.5 + 0.75 * swim + seed * 0.7 + (1.0 / max(up, 0.24) - 1.0) * 0.27) * (1.0 - 0.6 * vKind.y);
  vec3 film = 0.5 + 0.5 * cos(6.283 * (thick * vec3(1.0, 1.22, 1.5) * 1.7 + vec3(0.0, 0.08, 0.2)));
  film = pow(max(film, 1e-6), vec3(1.25)) * vec3(1.0, 0.92, 1.12);
  float strength = 0.34 + 1.1 * edge;
  vec3 light = film * strength;
  light += vec3(0.95, 1.0, 1.0) * smoothstep(0.82, 0.985, far) * 0.42;
  // A window of sky at the top left, and its small mirror image at the bottom right.
  vec2 w = vAt - vec2(-0.42, -0.5); w = mat2(0.75, 0.66, -0.66, 0.75) * w; w.y += w.x * w.x * 0.55;
  float pane = smoothstep(0.03, -0.03, max(abs(w.x) - 0.27, abs(w.y) - 0.13)) * smoothstep(0.012, 0.03, abs(w.x));
  light += vec3(1.0) * pane * 0.92;
  light += vec3(1.0, 0.98, 0.92) * smoothstep(0.1, 0.03, length((vAt - vec2(0.46, 0.55)) * vec2(1.0, 1.35))) * 0.75;
  light += vec3(0.75, 0.9, 1.0) * smoothstep(0.55, -0.9, vAt.y) * 0.11;
  float cover1 = clamp(0.24 + 0.45 * edge + pane * 0.5, 0.0, 1.0);
  colour = vec4(light * solid, cover1 * solid);
}`;

export const DROP_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
void main() {
  float far = length(vAt), solid = smoothstep(1.0, 0.6, far) * vKind.z;
  vec3 tint = 0.6 + 0.4 * cos(6.283 * (vKind.x + vec3(0.0, 0.33, 0.67)));
  colour = vec4((tint * 0.75 + 0.5 * smoothstep(0.5, 0.0, length(vAt + 0.3))) * solid, solid * 0.35);
}`;
