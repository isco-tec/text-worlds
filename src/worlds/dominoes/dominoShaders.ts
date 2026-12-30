import { COVER, CROWD, GRAIN } from '../shared/glsl.js';

/** A table of oiled wood, in the light of one lamp. */
export const TABLE_FRAGMENT = `${COVER}${GRAIN}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen;
  float ratio = uScreen.x / uScreen.y;
  vec2 p = vec2(at.x * ratio, at.y);
  float board = floor(p.y * 3.6), along = p.x + 1.7 * chance(board);
  float seam = smoothstep(0.0, 0.004, min(fract(p.y * 3.6), 1.0 - fract(p.y * 3.6)) / 3.6);
  vec2 q = vec2(along * 1.1, p.y * 9.0 + board * 7.0);
  q.y += 0.6 * fbm3(vec2(along * 1.6, p.y * 5.0 + board));
  float ring = fbm(vec2(q.x * 0.9, q.y * 2.4)), fine = noise(vec2(q.x * 9.0, q.y * 34.0));
  vec3 wood = mix(vec3(0.17, 0.075, 0.035), vec3(0.42, 0.21, 0.1), smoothstep(0.25, 0.75, ring));
  wood *= (0.82 + 0.2 * fine) * (0.86 + 0.28 * chance(board + 3.0)) * (0.55 + 0.45 * seam);
  float lamp = length((at - vec2(0.44, 0.4)) * vec2(ratio * 0.8, 1.15));
  float light = 0.1 + 1.15 * exp(-lamp * lamp * 2.7);
  vec3 picture = wood * light * vec3(1.12, 0.95, 0.74);
  picture += vec3(1.0, 0.8, 0.5) * exp(-lamp * lamp * 9.0) * 0.055 * (0.6 + 0.8 * fine);
  colour = vec4(grain(picture), 1.0);
}`;

/**
 * One tile, a real box: three of its faces are drawn, one after another. It stands on the table,
 * turned along its row, and tips over its bottom edge.
 */
export const DOMINO_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, way of the row, how far it has fallen (0 to PI / 2)
layout(location=1) in vec4 aKind; // seed, how much of it is there, 0, 0
uniform vec3 uBox; // half its thickness, half its width, height
uniform float uFace; // 0: shadow, 1: side, 2: face, 3: top
out vec2 vAt;
out vec3 vPlace;
flat out vec4 vKind;
/** A place on the tile, as it is seen from above at an angle. */
vec2 seen(vec3 p) { return vec2(p.x, p.y * 0.86 - p.z * 0.62); }
void main() {
  vec2 at = corner();
  float c = cos(aSpot.z), s = sin(aSpot.z), side = c * 0.0 + (s > 0.0 ? 1.0 : -1.0);
  vec3 box = uBox * vec3(1.0, 1.0, aKind.y);
  // Which of the two big faces and which narrow side can be seen from here.
  float front = s > 0.0 ? 1.0 : -1.0, end = c > 0.0 ? 1.0 : -1.0;
  vec3 p;
  if (uFace < 1.5) p = vec3(at.x * box.x, end * box.y, (at.y * 0.5 + 0.5) * box.z);
  else if (uFace < 2.5) p = vec3(front * box.x, at.x * box.y, (at.y * 0.5 + 0.5) * box.z);
  else p = vec3(at.x * box.x, at.y * box.y, box.z);
  vec3 normal = uFace < 1.5 ? vec3(0, end, 0) : uFace < 2.5 ? vec3(front, 0, 0) : vec3(0, 0, 1);
  if (uFace < 0.5) p = vec3(0.0, at.x * box.y, (at.y * 0.5 + 0.5) * box.z);
  // It falls over the edge in front of it.
  float fc = cos(aSpot.w), fs = sin(aSpot.w);
  vec3 q = vec3((p.x - box.x) * fc + p.z * fs + box.x, p.y, p.z * fc - (p.x - box.x) * fs);
  vec3 n = vec3(normal.x * fc + normal.z * fs, normal.y, normal.z * fc - normal.x * fs);
  mat2 turned = mat2(c, s, -s, c);
  vec3 world = vec3(turned * q.xy, max(0.0, q.z)), facing = vec3(turned * n.xy, n.z);
  if (uFace < 0.5) { world.xy += world.z * vec2(0.5, 0.42) + vec2(1.0, 1.0); world.z = 0.0; }
  gl_Position = place(aSpot.xy + seen(world));
  vAt = at;
  vPlace = facing;
  vKind = vec4(aKind.x, uFace, aKind.y, 0.0);
}`;

export const DOMINO_FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uScreen;
uniform float uRatio;
in vec2 vAt;
in vec3 vPlace;
flat in vec4 vKind;
out vec4 colour;
void main() {
  float face = vKind.y;
  if (face < 0.5) { colour = vec4(0.0, 0.0, 0.0, 0.3 * (1.0 - 0.45 * (vAt.y * 0.5 + 0.5))); return; }
  vec3 tint = 0.5 + 0.5 * cos(6.283 * (floor(vKind.x * 7.0) / 7.0 + vec3(0.0, 0.36, 0.66)));
  tint = mix(tint, tint * tint, 0.5) * 0.92 + 0.08;
  float light = 0.4 + 0.75 * max(0.0, dot(normalize(vPlace), normalize(vec3(-0.5, 0.25, 0.85))));
  vec3 picture = tint * light;
  // A line across the middle, and the spots.
  if (face > 1.5 && face < 2.5) {
    vec2 p = vec2(vAt.x, vAt.y);
    float line = smoothstep(0.05, 0.02, abs(p.y)) * step(abs(p.x), 0.75);
    float upper = p.y > 0.0 ? floor(vKind.x * 53.0) : floor(vKind.x * 97.0);
    vec2 half1 = vec2(p.x, abs(p.y) * 2.0 - 1.0);
    float many = mod(upper, 3.0), spots = many < 0.5 ? length(half1) : many < 1.5 ? length(vec2(abs(half1.x) - 0.42, half1.y)) : length(abs(half1) - vec2(0.42, 0.45));
    picture = mix(picture, vec3(0.98, 0.96, 0.9) * light, max(line, smoothstep(0.24, 0.17, spots)));
  }
  vec2 edge = 1.0 - abs(vAt);
  picture *= 0.86 + 0.14 * smoothstep(0.0, 0.18, min(edge.x, edge.y));
  picture += 0.2 * smoothstep(0.16, 0.0, edge.y) * step(0.0, vAt.y) * light;
  vec2 at = gl_FragCoord.xy / (uScreen * uRatio);
  float lamp = length((vec2(at.x, 1.0 - at.y) - vec2(0.44, 0.4)) * vec2(uScreen.x / uScreen.y * 0.8, 1.15));
  colour = vec4(picture * (0.42 + 0.72 * exp(-lamp * lamp * 2.0)) * vec3(1.08, 0.98, 0.85), 1.0);
}`;
