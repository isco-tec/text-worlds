import { COVER, CROWD, INK } from '../shared/glsl.js';

/** Leaves behind leaves, with sun that comes through them. */
export const JUNGLE_FRAGMENT = `${COVER}
/** One layer of big leaves: how much of the light it stops, and a number for each leaf. */
vec2 leaves(vec2 at, float seed, float soft) {
  vec2 best = vec2(0.0, -1.0);
  vec2 cell = floor(at);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 id = cell + vec2(i, j);
    float n = chance(id + seed);
    vec2 p = at - id - 0.2 - 0.6 * chance2(id + seed + 3.0);
    p = p * turn(n * 6.283 + 0.09 * sin(uTime * 0.6 + n * 20.0));
    float bend = p.y + 0.25 * p.x * p.x;
    float wide = 0.31 * pow(max(1e-6, 1.0 - p.x * p.x * 2.5), 0.8) * (0.8 + 0.2 * step(0.0, p.x));
    float leaf = smoothstep(soft, -soft, abs(bend) - wide);
    leaf *= 1.0 - 0.3 * smoothstep(0.02 + soft, 0.0, abs(bend));
    // The same leaf is always on top of its neighbours.
    if (n > best.y && leaf > 0.01) best = vec2(mix(best.x, 1.0, leaf), mix(max(best.y, 0.0), n, leaf));
  }
  return best;
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen.y;
  float up = 1.0 - spot.y / uScreen.y;
  vec2 sun = vec2(uScreen.x / uScreen.y * 0.7, -0.12);
  float toSun = length(at - sun);
  vec3 air = mix(vec3(0.32, 0.56, 0.32), vec3(0.98, 0.97, 0.68), exp(-toSun * 1.55));
  air = mix(vec3(0.05, 0.17, 0.12), air, smoothstep(-0.25, 0.95, up + 0.25 * noise(at * 3.0)));
  vec3 picture = air;
  for (int layer = 0; layer < 4; layer++) {
    float n = float(layer), scale = 5.6 - n * 1.15;
    vec2 leaf = leaves(at * scale + vec2(uTime * 0.012 * (n + 1.0), n * 7.3), n * 17.0, 0.13 - n * 0.022);
    // Light comes through the leaves that are far away, and the near ones are dark.
    vec3 green = mix(vec3(0.42, 0.68, 0.2), vec3(0.06, 0.2, 0.1), n / 3.4) * (0.6 + 0.65 * leaf.y);
    green = mix(green, air, 0.62 - n * 0.17);
    float middle = smoothstep(0.62, 0.2, abs(up - 0.52) + 0.16 * (noise(at * 2.2 + n) - 0.5));
    float some = leaf.x * smoothstep(0.1, 0.24, leaf.y - 0.2 * n * middle);
    picture = mix(picture, green, some * 0.92);
  }
  float way = atan(at.y - sun.y, at.x - sun.x);
  float rays = smoothstep(0.42, 0.9, noise(vec2(way * 13.0, uTime * 0.07)) * 0.6 + noise(vec2(way * 31.0, uTime * 0.05 + 4.0)) * 0.5);
  picture += vec3(1.0, 0.9, 0.5) * rays * exp(-toSun * 1.35) * 0.55;
  for (int i = 0; i < 26; i++) {
    float n = float(i), pace = 0.012 + 0.02 * chance(n);
    vec2 dust = vec2(fract(chance(n + 0.4) + uTime * pace * 0.6 + 0.02 * sin(uTime * 0.7 + n)) * uScreen.x / uScreen.y, fract(chance(n + 7.1) - uTime * pace * 0.45));
    picture += vec3(1.0, 0.93, 0.6) * near(length(at - dust), 0.0022 + 0.0035 * chance(n + 3.0)) * (0.35 + 0.35 * sin(uTime + n * 2.0));
  }
  colour = vec4(picture, 1.0);
}`;

/** Letters of old branches with moss on top, and vines around them. */
export const WOOD_FRAGMENT = `${COVER}${INK}
uniform sampler2D uJungle;
void main() {
  vec2 spot = spotAt(), at = spot / uFont;
  vec4 ink = inkAt(spot);
  vec3 picture = texture(uJungle, vAt).rgb;
  float grown = smoothstep(0.0, 1.0, (uAge - 0.3 - ink.b * 2.0) / 0.9);
  float rough = (fbm3(at * 15.0) - 0.5) * uFont * 0.016;
  float depth = words(spot) + rough - uFont * 0.09 * (1.0 - grown);
  float shade = words(spot - vec2(uFont * 0.022, uFont * 0.05)) - uFont * 0.09 * (1.0 - grown);
  picture *= 1.0 - 0.5 * smoothstep(-uFont * 0.05, uFont * 0.02, shade) * grown;
  vec2 deeper = inward(spot, uFont * 0.012);
  float round = clamp(depth / (uFont * 0.055), 0.0, 1.0);
  vec3 facing = normalize(vec3(-deeper * (1.0 - round) * 1.5, 0.35 + round));
  vec2 along = vec2(-deeper.y, deeper.x);
  float bark = fbm(vec2(dot(at, normalize(along + 0.01)) * 5.0, 0.0) + at * vec2(13.0, 21.0));
  float cracks = smoothstep(0.5, 0.34, bark);
  vec3 wood = mix(vec3(0.42, 0.27, 0.16), vec3(0.22, 0.13, 0.085), cracks) * (0.8 + 0.4 * noise(at * 50.0));
  float light = 0.32 + 0.95 * max(0.0, dot(facing, normalize(vec3(0.42, -0.75, 0.5))));
  // Moss likes the side that faces up.
  float moss = smoothstep(0.28, 0.62, -facing.y * 0.9 + 0.75 * fbm3(at * 6.0) - 0.05);
  float tuft = noise(at * 85.0) * 0.6 + noise(at * 38.0) * 0.4;
  wood = mix(wood, mix(vec3(0.2, 0.34, 0.07), vec3(0.56, 0.72, 0.2), tuft), moss);
  vec3 lit = wood * light;
  // Two vines wind around it.
  for (int i = 0; i < 2; i++) {
    float turnAt = sin((at.x + at.y * (i == 0 ? 1.0 : -1.2)) * 15.0 + float(i) * 2.0) * 0.032 + 0.036;
    float vine = abs(depth / uFont - turnAt) - 0.0062;
    float body = smoothstep(0.0012, -0.0012, vine);
    lit = mix(lit * (1.0 - 0.4 * smoothstep(0.006, 0.0, vine)), vec3(0.25, 0.44, 0.13) * (0.7 + 0.7 * smoothstep(0.0, -0.006, vine)), body * step(0.45, fract(at.x * 1.7 + at.y + float(i) * 0.4)));
  }
  lit += vec3(0.9, 0.85, 0.45) * pow(1.0 - round, 3.0) * max(0.0, facing.x * 0.5 - facing.y) * 0.4;
  picture = mix(picture, lit, sharp(depth) * step(0.001, grown));
  colour = vec4(picture, 1.0);
}`;

/** A leaf that grows from the edge of a letter, or stands somewhere in front. */
export const LEAF_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, way
layout(location=1) in vec4 aKind; // seed, how far it is open, 0, 0
out vec2 vAt;
flat out vec2 vKind;
void main() {
  vec2 at = corner();
  float way = aSpot.w + 0.12 * sin(uTime * 1.1 + aKind.x * 30.0), c = cos(way), s = sin(way);
  gl_Position = place(aSpot.xy + mat2(c, s, -s, c) * (vec2(at.x + 1.0, at.y) * aSpot.z * aKind.y));
  vAt = at;
  vKind = aKind.xy;
}`;

export const LEAF_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec2 vKind;
out vec4 colour;
void main() {
  float x = vAt.x * 0.5 + 0.5, wide = 0.88 * sin(3.1416 * pow(max(1e-6, x), 0.62)) * (1.0 - 0.25 * x);
  float edge = wide - abs(vAt.y);
  float solid = smoothstep(0.0, 0.07, edge);
  float rib = smoothstep(0.05, 0.0, abs(vAt.y)) + 0.45 * smoothstep(0.8, 1.0, sin((x * 1.0 - abs(vAt.y) * 0.35) * 42.0));
  vec3 green = mix(vec3(0.12, 0.3, 0.07), vec3(0.5, 0.72, 0.2), vKind.x);
  green *= 0.72 + 0.34 * smoothstep(-0.8, 0.8, -vAt.y) + 0.16 * rib;
  colour = vec4(green * solid, solid);
}`;
