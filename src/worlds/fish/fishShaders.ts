import { COVER, CROWD, GRAIN } from '../shared/glsl.js';

/** Clear blue water over a reef, with rays of sun. */
export const REEF_FRAGMENT = `${COVER}${GRAIN}
float caustic(vec2 at) {
  float sum = 0.0;
  for (int i = 0; i < 3; i++) {
    float t = uTime * 0.35 + float(i) * 2.1;
    at += vec2(sin(at.y * 1.7 + t), cos(at.x * 1.5 - t)) * 0.55;
    sum += pow(1.0 - abs(sin(at.x + at.y * 0.6 + t)), 5.0);
    at *= 1.33;
  }
  return sum / 3.0;
}
void main() {
  vec2 at = spotAt() / uScreen;
  float ratio = uScreen.x / uScreen.y;
  vec2 p = vec2((at.x - 0.5) * ratio, at.y);
  float side = p.x + 0.1;
  vec3 water = mix(vec3(0.05, 0.5, 0.72), vec3(0.004, 0.085, 0.24), smoothstep(-0.1, 0.95, at.y + 0.2 * abs(side)));
  water = mix(water, vec3(0.24, 0.8, 0.88), exp(-length(vec2(side * 0.75, at.y * 1.35 + 0.08)) * 3.1));
  // Rays fan out from the sun above the water.
  vec2 sun = vec2(-0.1, -0.42), d = p - sun;
  float way = atan(d.x, d.y), far = length(d);
  float rays = noise(vec2(way * 15.0 + uTime * 0.09, uTime * 0.11)) * noise(vec2(way * 31.0 - uTime * 0.13, 3.0 + uTime * 0.07));
  water += vec3(0.32, 0.72, 0.68) * smoothstep(0.16, 0.75, rays) * exp(-far * 1.25) * 0.95;
  // The bright skin of the water.
  float skin = smoothstep(0.075, 0.0, at.y + 0.02 * sin(p.x * 7.0 + uTime));
  water += vec3(0.4, 0.75, 0.75) * caustic(vec2(p.x * 7.0, at.y * 40.0)) * skin;
  // Three layers of reef, each nearer and darker.
  for (int i = 0; i < 3; i++) {
    float n = float(i), x = p.x * (2.0 + n * 0.75) + n * 6.3;
    float hill = 0.2 * fbm3(vec2(x * 0.75, n)) + 0.055 * noise(vec2(x * 4.5, n + 4.0));
    float cell = floor(x * 4.2), in1 = fract(x * 4.2) - 0.5, kind = chance(cell + n * 17.0);
    float tall = 0.05 + 0.075 * chance(cell + 3.0 + n), sway = 0.12 * sin(uTime * 0.8 + cell) ;
    float up = 0.985 + 0.03 * n - hill * (1.15 - 0.22 * n);
    float grow = (up - at.y) / tall;
    float coral = kind < 0.35 ? 0.42 * sqrt(max(0.0, 1.0 - grow * grow)) - abs(in1)
      : kind < 0.7 ? 0.075 + 0.05 * sin(grow * 9.0 + cell) - abs(abs(in1 - sway * grow * grow) - 0.17 * grow)
      : 0.36 * grow * step(grow, 0.92) + 0.07 - abs(in1 - sway * 0.4 * grow) - 0.08 * step(0.5, fract(in1 * 13.0)) * grow;
    float there = max(smoothstep(up - 0.003, up + 0.003, at.y), smoothstep(0.0, 0.05, coral) * step(0.0, grow) * step(grow, 1.0));
    vec3 tint = kind < 0.35 ? vec3(0.75, 0.24, 0.42) : kind < 0.7 ? vec3(0.95, 0.5, 0.2) : vec3(0.5, 0.3, 0.75);
    vec3 rock = mix(vec3(0.03, 0.17, 0.25), vec3(0.012, 0.05, 0.085), n * 0.5);
    float lit = caustic(vec2(x * 3.6, at.y * 22.0)) * (0.65 - 0.2 * n);
    vec3 body = grow > 0.0 ? mix(rock, tint * (0.24 + 0.4 * grow), 0.75) : rock * (0.8 + 0.6 * noise(vec2(x * 22.0, at.y * 70.0)));
    body += vec3(0.16, 0.5, 0.5) * lit * smoothstep(up + 0.13, up - 0.05, at.y);
    water = mix(water, mix(body, vec3(0.02, 0.24, 0.4), 0.62 - 0.27 * n), there);
  }
  // Drifting specks.
  for (int i = 0; i < 3; i++) {
    float n = float(i), size = 26.0 + 30.0 * n;
    vec2 grid = spotAt() / size + vec2(uTime * 0.07 * (n + 1.0), sin(uTime * 0.2 + n) * 0.3), id = floor(grid);
    vec2 spot = 0.2 + 0.6 * chance2(id + n * 7.0);
    water += vec3(0.5, 0.85, 0.85) * near(length(fract(grid) - spot), 0.045) * step(0.6, chance(id + n)) * 0.24;
  }
  colour = vec4(grain(film(water * 1.12)), 1.0);
}`;

export const FISH_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, length, way it swims
layout(location=1) in vec4 aKind; // seed, how much of its side we see (-1 to 1), swim beat, flash
out vec2 vAt;
flat out vec4 vKind;
void main() {
  vec2 at = corner();
  float c = cos(aSpot.w), s = sin(aSpot.w), side = aKind.y;
  // As it turns away it looks shorter.
  float shown = mix(0.36, 1.0, abs(side));
  vec2 p = vec2(at.x * shown, at.y * 0.46) * aSpot.z;
  p.y *= sign(c + 0.0001);
  gl_Position = place(aSpot.xy + mat2(c, s, -s, c) * p);
  vAt = at;
  vKind = aKind;
}`;

export const FISH_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
void main() {
  float x = vAt.x, bend = 0.17 * sin(vKind.z + x * 2.4) * smoothstep(0.7, -1.0, x);
  float y = vAt.y - bend;
  float t = clamp((x + 0.5) / 1.48, 0.0, 1.0);
  float body = 0.66 * pow(max(1e-6, sin(3.1416 * pow(max(1e-6, t), 0.62))), 0.82) + 0.06 * step(-0.6, x) * step(x, -0.3);
  float solid = smoothstep(0.0, 0.1, body - abs(y)) * step(-0.62, x);
  // The tail is a fork, and two small fins.
  float back = (-0.45 - x) / 0.5;
  float tail = smoothstep(0.0, 0.09, 0.06 + 0.78 * back - abs(y)) * smoothstep(0.0, 0.09, abs(y) - (back - 0.42) * 1.15) * step(0.0, back) * smoothstep(1.02, 0.92, back);
  float fin = smoothstep(0.0, 0.07, 0.86 - abs(x * 1.5 + 0.12) * 0.8 - abs(y)) * step(y, 0.0) * step(-0.5, x) * step(x, 0.32);
  float there = max(solid, max(tail, fin * 0.8));
  if (there < 0.01) discard;
  float shade = clamp(y / max(body, 0.05), -1.0, 1.0);
  vec3 skin = mix(vec3(0.62, 0.1, 0.05), vec3(1.0, 0.42, 0.07), smoothstep(-0.72, -0.05, shade));
  skin = mix(skin, vec3(1.0, 0.86, 0.6), smoothstep(0.15, 0.7, shade) * 0.8);
  skin = mix(skin, vec3(1.0), smoothstep(0.1, 0.05, abs(x - 0.36 - 0.1 * shade * shade)) * 0.92); // a white band, like a clown fish
  skin = mix(skin, vec3(1.0, 0.72, 0.2), smoothstep(0.17, 0.05, abs(shade + 0.32)) * 0.6);
  float scales = 0.9 + 0.1 * sin(x * 60.0) * sin(shade * 14.0 + x * 30.0);
  skin *= scales * (0.62 + 0.42 * abs(vKind.y));
  // It flashes when its side catches the sun.
  skin += vec3(0.95, 1.0, 0.95) * vKind.w * smoothstep(-0.5, 0.2, shade) * smoothstep(0.95, 0.3, shade);
  skin = mix(skin, vec3(1.0, 0.72, 0.16), max(tail * (1.0 - solid), 0.0) * 0.92);
  float eye = length((vec2(x - 0.7, (y + 0.09))) * vec2(1.0, 0.5));
  skin = mix(skin, vec3(1.0), smoothstep(0.12, 0.09, eye));
  skin = mix(skin, vec3(0.01, 0.03, 0.06), smoothstep(0.078, 0.055, eye));
  colour = vec4(skin * there, there);
}`;

/** A shark that passes between us and the school. */
export const SHARK_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
float cap(vec2 p, vec2 a, vec2 b, float w0, float w1) { vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0); return mix(w0, w1, t) - length(p - a - d * t); }
void main() {
  float x = vAt.x, bend = 0.12 * sin(vKind.z + x * 2.2) * smoothstep(0.5, -1.0, x);
  vec2 p = vec2(x, (vAt.y - bend * 2.0) * 0.46);
  float t = clamp((x + 0.82) / 1.8, 0.0, 1.0);
  float body = 0.155 * pow(max(1e-6, sin(3.1416 * pow(max(1e-6, t), 0.64))), 0.75) + 0.014 * step(-0.86, x) * step(x, 0.6);
  float far = body - abs(p.y + 0.012 * x);
  float dorsal = min(min(0.31 + p.y * -1.0 - 0.4, 1.0), 1.0);
  dorsal = cap(p, vec2(0.12, -0.12), vec2(-0.05, -0.34), 0.085, 0.004);
  float chest = cap(p, vec2(0.28, 0.09), vec2(0.02, 0.33), 0.062, 0.004);
  float tail = max(cap(p, vec2(-0.8, 0.0), vec2(-0.99, -0.34), 0.05, 0.004), cap(p, vec2(-0.8, 0.0), vec2(-0.93, 0.2), 0.042, 0.004));
  float little = cap(p, vec2(-0.5, -0.05), vec2(-0.6, -0.12), 0.03, 0.003);
  float d = max(max(far, dorsal), max(max(chest, tail), little));
  float there = smoothstep(0.0, 0.012, d);
  if (there < 0.01) discard;
  float belly = smoothstep(0.012, 0.05, p.y - 0.02 * x) * step(0.0, far);
  vec3 skin = mix(vec3(0.13, 0.27, 0.36), vec3(0.05, 0.13, 0.2), smoothstep(-0.12, 0.1, p.y));
  skin = mix(skin, vec3(0.62, 0.76, 0.8), belly * 0.88);
  skin += vec3(0.25, 0.5, 0.52) * smoothstep(0.05, 0.0, far) * step(p.y, 0.0) * 0.42;
  for (int i = 0; i < 4; i++) skin *= 1.0 - 0.5 * smoothstep(0.006, 0.002, abs(p.x - 0.42 - float(i) * 0.026 + 0.3 * abs(p.y + 0.01))) * smoothstep(0.075, 0.055, abs(p.y));
  skin = mix(skin, vec3(0.01), smoothstep(0.016, 0.012, length(p - vec2(0.77, -0.022))));
  skin = mix(skin, vec3(0.03, 0.05, 0.06), smoothstep(0.006, 0.002, abs(p.y - 0.05 + (0.86 - p.x) * -0.12)) * step(0.68, p.x) * step(p.x, 0.86));
  colour = vec4(skin * there, there);
}`;
