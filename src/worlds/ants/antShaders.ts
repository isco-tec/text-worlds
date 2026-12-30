import { COVER, CROWD, GRAIN } from '../shared/glsl.js';

/** A checked cloth on the grass, with sun that falls through leaves. */
export const PICNIC_FRAGMENT = `${COVER}${GRAIN}
uniform vec4 uCookie; // x, y, its size, seconds since it fell (below 0: none)
uniform float uEaten;
void main() {
  vec2 spot = spotAt(), at = spot / uScreen;
  float ratio = uScreen.x / uScreen.y, small = min(uScreen.x, uScreen.y);
  vec2 p = turn(0.07) * (spot - uScreen * 0.5);
  float check = max(34.0, small / 15.0);
  vec2 q = p / check;
  // Soft folds, as after it was in a basket.
  float fold = near(fract(q.x / 5.0 + 0.4) - 0.5, 0.02) + near(fract(q.y / 5.0 + 0.27) - 0.5, 0.02);
  float side = (near(fract(q.x / 5.0 + 0.4) - 0.47, 0.03) + near(fract(q.y / 5.0 + 0.27) - 0.47, 0.03));
  vec2 band = smoothstep(vec2(0.492), vec2(0.508), abs(fract(q * 0.5) - 0.5) * 2.0);
  // The threads of both colors cross, so half-red squares are striped.
  vec2 thread = p / 1.7;
  float over = step(0.5, fract((floor(thread.x) + floor(thread.y)) * 0.5 + 0.25));
  float red = mix(band.x, band.y, over * 0.9 + 0.05);
  red = mix(red, (band.x + band.y) * 0.5, 0.55);
  vec3 cloth = mix(vec3(0.99, 0.975, 0.94), vec3(0.97, 0.56, 0.5), red * 0.85);
  cloth *= 0.95 + 0.07 * (0.5 + 0.5 * cos(thread.x * 6.283)) * (0.5 + 0.5 * cos(thread.y * 6.283)) + 0.03 * noise(p * 0.2);
  cloth *= 1.0 - 0.085 * fold + 0.05 * side;
  // Leaves move above, and the light between them is round, like the sun.
  float gaps = 0.0;
  for (int i = 0; i < 3; i++) {
    float n = float(i), size = small * (0.13 + 0.07 * n);
    vec2 g = (spot + 14.0 * vec2(sin(uTime * 0.6 + n), cos(uTime * 0.45 + n * 2.0))) / size + n * 3.7, id = floor(g);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = id + vec2(x, y), j = chance2(c + n * 13.0);
      float round = 0.36 + 0.34 * chance(c + 5.0);
      gaps = max(gaps, smoothstep(round, round - 0.22, length(g - c - j)) * step(0.38, chance(c + n)));
    }
  }
  float shade = smoothstep(0.95, 0.15, at.x * 0.65 + at.y * 0.55 + 0.35 * fbm3(spot / small * 2.4 + 0.02 * uTime));
  float light = mix(1.0, mix(0.6, 1.04, gaps), shade);
  vec3 picture = cloth * mix(vec3(0.66, 0.74, 0.86), vec3(1.05, 1.0, 0.9), light * light);
  // The cookie.
  if (uCookie.w >= 0.0) {
    float fall = clamp(uCookie.w / 0.35, 0.0, 1.0), high = 1.0 - fall * fall, size = uCookie.z * (1.0 + high * 1.6);
    vec2 d = spot - uCookie.xy; float way = atan(d.y, d.x);
    float edge = size * (0.95 + 0.04 * noise(vec2(way * 3.0 + 9.0, 1.0)) + 0.03 * noise(vec2(way * 9.0, 4.0)));
    // Bites all around it, more and more of them.
    float bite = 0.0;
    for (int i = 0; i < 9; i++) {
      float n = float(i), w = n * 2.4 + 0.5, in1 = clamp(uEaten * 10.0 - n, 0.0, 1.0);
      bite = max(bite, smoothstep(0.0, 1.5, size * 0.52 * in1 - length(d - size * (1.08 - 0.32 * in1) * vec2(cos(w), sin(w)))) * step(0.01, in1));
    }
    vec2 away = vec2(0.35, 0.5) * uCookie.z * (0.22 + high * 2.0);
    picture *= 1.0 - 0.42 * smoothstep(size * (0.12 + high * 0.6), 0.0, length(d - away) - size * 0.94) * (1.0 - 0.6 * high) * (1.0 - smoothstep(0.75, 1.0, uEaten));
    float there = smoothstep(1.0, -0.5, length(d) - edge) * (1.0 - bite) * (1.0 - smoothstep(0.86, 1.0, uEaten));
    vec2 c = d / size * 4.6, id = floor(c); float chips = 0.0, lit = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = id + vec2(x, y); vec2 off = c - g - 0.2 - 0.6 * chance2(g + 3.0);
      float chip = smoothstep(0.42, 0.34, length(off * vec2(1.0, 1.2)) + 0.12 * noise(c * 3.0)) * step(0.42, chance(g + 8.0));
      chips = max(chips, chip); lit = max(lit, chip * smoothstep(0.05, -0.3, off.x + off.y));
    }
    vec3 dough = mix(vec3(0.62, 0.36, 0.15), vec3(0.93, 0.68, 0.36), smoothstep(1.0, 0.25, length(d) / size) * 0.8 + 0.35 * noise(c * 2.6) - 0.1);
    dough *= 0.86 + 0.24 * noise(c * 7.0) - 0.22 * (d.x + d.y) / size;
    dough = mix(dough, vec3(0.16, 0.075, 0.04) + 0.2 * lit, chips);
    picture = mix(picture, dough, there);
  }
  picture *= 1.0 - 0.28 * smoothstep(0.15, 0.7, dot(at - 0.5, at - 0.5) * 1.7);
  colour = vec4(grain(clamp(picture, 0.0, 1.0)), 1.0);
}`;

/** An ant from above: three parts, six legs that walk, feelers, and a crumb if it has one. */
export const ANT_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, half its length, the way it walks
layout(location=1) in vec4 aKind; // seed, how far it has walked, size of its crumb, 0
uniform float uShadow;
out vec2 vAt;
flat out vec4 vKind;
void main() {
  vec2 at = corner() * vec2(1.45, 1.05);
  float c = cos(aSpot.w), s = sin(aSpot.w);
  gl_Position = place(aSpot.xy + mat2(c, s, -s, c) * (at * aSpot.z) + uShadow * aSpot.z * vec2(0.17, 0.3));
  vAt = at;
  vKind = aKind;
}`;

export const ANT_FRAGMENT = `#version 300 es
precision highp float;
uniform float uShadow;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
float cap(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0); return length(p - a - d * t); }
float oval(vec2 p, vec2 middle, vec2 size) { return (length((p - middle) / size) - 1.0) * min(size.x, size.y); }
void main() {
  vec2 p = vAt; float soft = fwidth(p.x) * 1.1;
  float back = oval(p, vec2(-0.55, 0.0), vec2(0.36, 0.235)), mid = oval(p, vec2(-0.05, 0.0), vec2(0.2, 0.115)), head = oval(p, vec2(0.33, 0.0), vec2(0.18, 0.165));
  float body = min(min(back, head), min(mid, cap(p, vec2(-0.3, 0.0), vec2(0.2, 0.0)) - 0.04));
  float legs = 9.0; vec2 q = vec2(p.x, abs(p.y));
  float left = p.y > 0.0 ? 0.0 : 3.1416;
  for (int i = 0; i < 3; i++) {
    float n = float(i), step1 = 0.13 * sin(vKind.y + n * 2.09 + left);
    vec2 hip = vec2(0.08 - n * 0.13, 0.08), knee = vec2(0.3 - n * 0.3 + step1 * 0.6, 0.46), foot = vec2(0.5 - n * 0.52 + step1, 0.86);
    legs = min(legs, min(cap(q, hip, knee) - 0.026, cap(q, knee, foot) - 0.017));
  }
  float feel = 0.05 * sin(vKind.y * 0.7 + vKind.x * 9.0 + left);
  legs = min(legs, min(cap(q, vec2(0.43, 0.07), vec2(0.58, 0.24)) - 0.016, cap(q, vec2(0.58, 0.24), vec2(0.86, 0.22 + feel)) - 0.013));
  float d = min(body, legs), solid = smoothstep(soft, -soft, d);
  float crumb = 0.0; vec3 bread = vec3(0.0);
  if (vKind.z > 0.01) {
    vec2 c = p - vec2(0.68, 0.0); float way = atan(c.y, c.x), size = 0.34 * vKind.z * (0.86 + 0.14 * sin(way * 3.0 + vKind.x * 30.0) + 0.09 * sin(way * 7.0));
    crumb = smoothstep(soft, -soft, length(c) - size);
    bread = mix(vec3(0.72, 0.42, 0.16), vec3(1.0, 0.8, 0.46), clamp(0.55 - (c.x + c.y) * 1.3, 0.0, 1.0));
  }
  float there = max(solid, crumb);
  if (there < 0.01) discard;
  if (uShadow > 0.5) { colour = vec4(0.0, 0.0, 0.0, 0.36 * there); return; }
  vec3 shell = mix(vec3(0.03, 0.012, 0.01), vec3(0.13, 0.04, 0.022), vKind.x);
  float shine = smoothstep(0.13, 0.02, length((p - vec2(-0.6, -0.1)) * vec2(0.8, 1.3))) + smoothstep(0.07, 0.01, length(p - vec2(0.33, -0.07))) * 0.8 + smoothstep(0.06, 0.01, length(p - vec2(-0.03, -0.05))) * 0.5;
  shell += vec3(0.75, 0.62, 0.55) * shine * 0.55 * step(body, 0.0);
  colour = vec4(mix(shell, bread, crumb) * there, there);
}`;
