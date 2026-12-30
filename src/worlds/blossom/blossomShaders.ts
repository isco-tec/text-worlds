import { COVER, CROWD, GRAIN } from '../shared/glsl.js';

/** A pale morning: a sun in haze, hills behind hills, and a red gate. */
export const SPRING_FRAGMENT = `${COVER}${GRAIN}
float box(vec2 p, vec2 middle, vec2 size) { vec2 d = abs(p - middle) - size; return max(d.x, d.y); }
void main() {
  vec2 at = spotAt() / uScreen;
  float ratio = uScreen.x / uScreen.y;
  vec2 p = vec2((at.x - 0.5) * ratio, at.y);
  vec3 sky = mix(vec3(0.985, 0.9, 0.86), vec3(0.72, 0.84, 0.93), smoothstep(0.75, 0.0, at.y));
  float sun = length(p - vec2(min(0.33, ratio * 0.5 - 0.1), 0.3));
  sky = mix(sky, vec3(1.0, 0.75, 0.66), smoothstep(0.158, 0.154, sun) * 0.75);
  sky += vec3(0.12, 0.06, 0.03) * exp(-sun * 3.2);
  float mist = fbm3(vec2(p.x * 1.6 + uTime * 0.012, at.y * 6.0));
  sky = mix(sky, vec3(1.0, 0.965, 0.95), smoothstep(0.5, 0.8, mist) * 0.5);
  for (int i = 0; i < 4; i++) {
    float n = float(i), top = 0.7 + 0.06 * n - (0.15 - 0.03 * n) * fbm3(vec2(p.x * (1.0 + 0.45 * n) + n * 5.0, n * 3.0));
    vec3 hill = mix(vec3(0.72, 0.8, 0.85), vec3(0.42, 0.56, 0.5), n / 3.0);
    hill = mix(hill, vec3(0.97, 0.93, 0.92), smoothstep(top, top + 0.17, at.y) * 0.8);
    float trees = n > 1.5 ? 0.006 * noise(vec2(p.x * 95.0, n)) : 0.0;
    sky = mix(sky, hill, smoothstep(top - trees, top - trees + 0.002, at.y));
    if (i == 2) {
      // The gate stands between the hills, in the haze.
      vec2 g = (p - vec2(min(0.3, ratio * 0.5 - 0.125), 0.755)) / 0.105;
      float legs = box(vec2(abs(g.x) + g.y * 0.05, g.y), vec2(0.62, 0.2), vec2(0.05, 0.75));
      float beam = box(vec2(g.x, g.y - g.x * g.x * -0.07), vec2(0.0, -0.58), vec2(1.02, 0.062));
      float cap = box(vec2(g.x, g.y - g.x * g.x * -0.07), vec2(0.0, -0.665), vec2(1.09, 0.03));
      float lower = min(box(g, vec2(0.0, -0.3), vec2(0.83, 0.04)), box(g, vec2(0.0, -0.44), vec2(0.045, 0.11)));
      float gate = min(min(legs, beam), min(cap, lower)), soft = 0.007;
      vec3 red = mix(vec3(0.83, 0.25, 0.17), vec3(0.98, 0.8, 0.76), clamp(0.25 + g.y * 0.62, 0.0, 1.0));
      red = mix(red, vec3(0.24, 0.2, 0.22), smoothstep(soft, -soft, cap));
      sky = mix(sky, red, smoothstep(soft, -soft, gate) * 0.88);
    }
  }
  colour = vec4(grain(sky), 1.0);
}`;

export const BARK_FRAGMENT = `#version 300 es
precision highp float;
in float vAcross, vAlong;
in vec2 vSpot;
flat in vec2 vKind;
out vec4 colour;
float chance(vec2 n) { vec3 p = fract(vec3(n.xyx) * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec2 at) { vec2 c = floor(at), f = fract(at); f = f * f * (3.0 - 2.0 * f); return mix(mix(chance(c), chance(c + vec2(1, 0)), f.x), mix(chance(c + vec2(0, 1)), chance(c + vec2(1, 1)), f.x), f.y); }
void main() {
  float solid = smoothstep(1.0, 0.82, abs(vAcross));
  float rough = noise(vSpot * 0.55) * 0.6 + noise(vSpot * vec2(0.2, 0.9)) * 0.4;
  float light = 0.5 + 0.5 * sqrt(max(0.0, 1.0 - vAcross * vAcross));
  vec3 bark = mix(vec3(0.13, 0.085, 0.085), vec3(0.4, 0.29, 0.27), rough * light);
  bark += vec3(0.24, 0.17, 0.15) * smoothstep(-0.2, -0.85, vAcross * vKind.x) * 0.55;
  colour = vec4(bark * solid, solid);
}`;

export const FLOWER_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, turn
layout(location=1) in vec4 aKind; // seed, how far it is open, tip, 0
out vec2 vAt;
flat out vec4 vKind;
void main() {
  vec2 at = corner() * 1.08;
  float c = cos(aSpot.w), s = sin(aSpot.w), t = aKind.z;
  // Some look at us and some look away, so they are seen narrower.
  vec2 p = at * vec2(1.0, 1.0 - 0.42 * abs(sin(t)));
  float tc = cos(t), ts = sin(t);
  gl_Position = place(aSpot.xy + mat2(tc, ts, -ts, tc) * (p * aSpot.z * (0.25 + 0.75 * aKind.y)));
  vAt = mat2(c, s, -s, c) * at;
  vKind = vec4(aKind.xyz, aSpot.z);
}`;

/** Five petals with a notch, darker in the middle, with yellow stamens. */
export const FLOWER_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
void main() {
  float seed = vKind.x, open = vKind.y, far = length(vAt), way = atan(vAt.y, vAt.x);
  float slice = 6.28318 / 5.0, id = floor(way / slice + 0.5), a = way - id * slice;
  float petal = mix(0.62, 1.0, open) * (0.6 + 0.4 * cos(a * 2.5)) - 0.13 * exp(-a * a * 90.0) * open;
  petal = min(petal, 0.98);
  float soft = 1.6 / max(3.0, vKind.w);
  float solid = smoothstep(0.0, soft + 0.03, petal - far);
  vec3 pink = mix(vec3(1.0, 0.72, 0.81), vec3(1.0, 0.9, 0.93), smoothstep(0.1, 0.8, far) * (0.65 + 0.5 * seed));
  pink = mix(pink, vec3(0.92, 0.33, 0.52), exp(-far * far * 15.0) * 0.75);
  // One petal lies a little over the next one.
  float over = 0.84 + 0.16 * smoothstep(-0.62, -0.2, a);
  float vein = 1.0 - 0.05 * smoothstep(0.4, 1.0, sin(a * 34.0)) * smoothstep(0.2, 0.6, far);
  float light = 0.88 + 0.16 * dot(normalize(vAt + 1e-3), normalize(vec2(-0.5, -0.8))) * far;
  vec3 picture = pink * over * vein * light * mix(vec3(0.86, 0.7, 0.78), vec3(1.0), smoothstep(0.0, 0.45, seed));
  float rays = smoothstep(0.75, 1.0, cos(way * 11.0 + seed * 9.0)) * smoothstep(0.42, 0.36, far) * smoothstep(0.05, 0.12, far);
  picture = mix(picture, vec3(0.98, 0.7, 0.8), rays * 0.5 * open);
  float dots = smoothstep(0.052, 0.03, length(vec2(far - 0.35 + 0.05 * sin(way * 7.0 + seed * 30.0), (fract(way * 11.0 / 6.283 + seed) - 0.5) * 0.21)));
  picture = mix(picture, vec3(1.0, 0.8, 0.25), dots * open);
  picture = mix(picture, vec3(0.86, 0.3, 0.48), (1.0 - open) * 0.45);
  colour = vec4(picture * solid, solid);
}`;

export const PETAL_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
void main() {
  float x = vAt.x * 0.5 + 0.5, wide = 0.72 * sin(3.1416 * pow(max(1e-6, x), 0.75));
  float solid = smoothstep(0.0, 0.14, wide - abs(vAt.y)) * smoothstep(0.0, 0.1, 1.0 - 0.16 * exp(-vAt.y * vAt.y * 40.0) - x);
  vec3 pink = mix(vec3(0.99, 0.6, 0.72), vec3(1.0, 0.88, 0.92), x) * (0.88 + 0.16 * sin(vKind.y));
  colour = vec4(pink * solid, solid) * vKind.z;
}`;
