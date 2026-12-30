import { COVER, CROWD, GRAIN, INK } from '../shared/glsl.js';

/** A glass ball on a table, with a village and the words in it. */
export const GLOBE_FRAGMENT = `${COVER}${INK}${GRAIN}
uniform vec4 uBall; // middle x and y, half its width and height
uniform vec2 uStage; // the village: the height of its middle, and half its size
uniform float uStorm;
/** Everything inside the ball. at: from -1 to 1 over its height. */
vec3 village(vec2 at, vec2 spot) {
  float up = -at.y;
  vec3 sky = mix(vec3(0.3, 0.42, 0.67), vec3(0.035, 0.075, 0.23), smoothstep(-0.35, 0.95, up));
  sky += vec3(0.62, 0.4, 0.36) * exp(-abs(up + 0.36) * 4.6) * 0.62;
  float moon = length(at - vec2(0.62, -0.6));
  sky += vec3(1.0, 0.96, 0.84) * (smoothstep(0.108, 0.1, moon) * (0.72 + 0.2 * noise(at * 22.0)) + 0.2 * exp(-moon * 4.5));
  vec2 s = at * 24.0, sid = floor(s); float star = chance(sid);
  sky += step(0.9, star) * near(length(fract(s) - 0.3 - 0.4 * chance2(sid)), 0.075) * (0.5 + 0.5 * sin(uTime * 2.0 + star * 90.0)) * 0.75 * smoothstep(0.0, 0.4, up);
  // Hills with pines, further ones paler.
  for (int i = 0; i < 3; i++) {
    float n = float(i), hill = -0.2 - 0.14 * n + (0.2 - 0.04 * n) * (noise(vec2(at.x * (1.5 + 0.5 * n) + n * 4.4, n)) - 0.4);
    float x = at.x * (17.0 - 4.5 * n) + n * 3.0, tree = floor(x), in1 = fract(x) - 0.5, high = (0.045 + 0.04 * n) * (0.6 + 0.8 * chance(tree + n * 9.0)) * step(0.28, chance(tree * 1.7 + n));
    float rel = (up - hill) / max(high, 0.001), steps = fract(rel * 3.0);
    float pine = step(0.0, rel) * step(rel, 1.0) * smoothstep(0.03, -0.03, abs(in1) - 0.42 * (1.0 - rel) * (0.72 + 0.4 * (1.0 - steps)));
    vec3 snow = mix(vec3(0.42, 0.53, 0.74), vec3(0.76, 0.85, 0.98), n * 0.45), needle = mix(vec3(0.18, 0.28, 0.42), vec3(0.055, 0.15, 0.17), n * 0.5);
    needle = mix(needle, snow, smoothstep(0.55, 0.25, steps) * 0.55);
    sky = mix(sky, needle, pine);
    sky = mix(sky, snow * (0.86 + 0.2 * smoothstep(-0.2, 0.02, up - hill)), smoothstep(0.004, -0.004, up - hill));
    if (i != 1) continue;
    // Little houses with light in their windows, and smoke.
    for (int k = 0; k < 9; k++) {
      float m = float(k), hx = -1.78 + m * 0.44 + 0.1 * chance(m), wide = 0.062 + 0.018 * chance(m + 2.0), tall = 0.085 + 0.03 * chance(m + 5.0);
      float floor1 = -0.34 + 0.16 * (noise(vec2(hx * 2.0 + 4.4, 1.0)) - 0.4) - 0.02;
      vec2 h = vec2(at.x - hx, -(up - floor1));
      float body = max(abs(h.x) - wide, max(h.y - 0.02, -h.y - tall)), roof = max(abs(h.x) - wide * 1.3 * clamp((h.y + tall + 0.075) / 0.075, 0.0, 1.0), max(h.y + tall, -h.y - tall - 0.075));
      vec3 wood = mix(vec3(0.46, 0.17, 0.12), vec3(0.62, 0.42, 0.26), chance(m + 8.0));
      sky = mix(sky, wood * (0.62 + 0.3 * step(0.5, fract(h.y * 70.0))), smoothstep(0.004, -0.002, body));
      vec2 w = vec2(abs(h.x) - wide * 0.48, h.y + tall * 0.52);
      float pane = max(abs(w.x) - 0.015, abs(w.y) - 0.02);
      sky = mix(sky, vec3(1.0, 0.77, 0.36) * 1.25, smoothstep(0.003, -0.002, pane));
      sky += vec3(1.0, 0.55, 0.18) * exp(-length(h + vec2(0.0, tall * 0.4)) * 13.0) * 0.42;
      sky = mix(sky, vec3(0.9, 0.95, 1.0), smoothstep(0.004, -0.004, roof));
      vec2 puff = h - vec2(wide * 0.5 + 0.03 * sin(uTime * 0.6 + m + h.y * 11.0) - h.y * 0.12, 0.0);
      sky = mix(sky, vec3(0.85, 0.88, 0.95), smoothstep(0.035, 0.0, abs(puff.x) - 0.008 + h.y * 0.05) * step(h.y, -tall - 0.06) * smoothstep(-0.42, -tall - 0.06, h.y) * 0.26);
    }
  }
  // The words stand in the snow, and come up out of it.
  float rise = smoothstep(0.0, 1.0, (uAge - 1.1 - inkAt(spot).b * 1.3) / 1.0);
  vec2 from = spot;
  float ground = uStage.x + uStage.y * 0.56 - uFont * 0.06, bank = uFont * 0.05 * (noise(vec2(spot.x / uFont * 3.0, 2.0)) - 0.5);
  from.y = spot.y - (1.0 - rise) * uFont * 1.25;
  float depth = words(from) / uFont;
  vec2 deeper = inward(from, uFont * 0.01);
  // Snow lies on whatever looks up.
  float thick = 0.035 + 0.016 * noise(vec2(spot.x / uFont * 16.0, 3.0));
  float over = words(from + vec2(0.0, thick * 0.62 * uFont)) / uFont, below = words(from - vec2(0.0, thick * uFont)) / uFont;
  float cap = smoothstep(0.004, 0.012, max(over, -1.0)) * smoothstep(0.012, -0.002, below);
  float shade = smoothstep(-0.075, 0.04, words(from - vec2(0.035, 0.05) * uFont) / uFont);
  sky *= 1.0 - 0.42 * shade * step(spot.y, ground + 900.0);
  float round = clamp(depth / 0.05, 0.0, 1.0);
  vec3 facing = normalize(vec3(-deeper * (1.0 - round) * 1.5, 0.9));
  float lit = 0.42 + 0.68 * max(0.0, dot(facing, normalize(vec3(0.4, -0.65, 0.65))));
  vec3 red = mix(vec3(0.72, 0.04, 0.07), vec3(0.97, 0.16, 0.12), round) * lit;
  float stripe = smoothstep(0.42, 0.5, abs(fract((from.x + from.y) / uFont * 5.5) - 0.5) * 2.0);
  red = mix(red, vec3(0.97, 0.94, 0.92) * lit, stripe);
  red += vec3(1.0, 0.95, 0.9) * pow(max(0.0, dot(facing, normalize(vec3(0.3, -0.55, 0.78)))), 26.0) * 0.75;
  sky = mix(sky, red, sharp(depth * uFont));
  vec3 fluff = mix(vec3(0.66, 0.76, 0.95), vec3(1.0), smoothstep(0.02, -0.02, below));
  sky = mix(sky, fluff, cap);
  // The snow in front of them.
  float front = spot.y - (uStage.x + uStage.y * 0.64 + uFont * 0.07 * (noise(vec2(spot.x / uFont * 2.2 + 7.0, 1.0)) - 0.5));
  vec3 drift = mix(vec3(0.95, 0.975, 1.0), vec3(0.55, 0.66, 0.86), smoothstep(0.0, uStage.y * 0.42, front)) * (0.95 + 0.07 * noise(spot * 0.5));
  drift += vec3(1.0) * step(0.985, chance(floor(spot / 1.6))) * (0.3 + 0.3 * sin(uTime * 3.0 + spot.x)) * 0.5;
  sky = mix(sky, drift, smoothstep(-1.5, 1.5, front));
  return mix(sky, vec3(0.74, 0.82, 0.94), uStorm * 0.3);
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen;
  float ratio = uScreen.x / uScreen.y;
  vec2 p = (spot - uBall.xy) / uBall.zw;
  float k = length(p), table = uBall.y + uBall.w * 0.985;
  // The room: a fire, a tree with lights, all far out of focus.
  vec2 q = vec2((at.x - 0.5) * ratio, at.y);
  vec3 room = mix(vec3(0.17, 0.075, 0.055), vec3(0.045, 0.02, 0.026), smoothstep(0.0, 1.0, length(q - vec2(-0.75, 0.6))));
  room += vec3(1.0, 0.36, 0.08) * near(length((q - vec2(-0.88, 0.72)) * vec2(1.0, 1.4)), 0.34) * (0.55 + 0.07 * sin(uTime * 7.0) + 0.05 * sin(uTime * 11.3));
  float tree = smoothstep(0.1, -0.12, abs(q.x - 0.76) - 0.42 * (at.y + 0.06));
  room = mix(room, vec3(0.02, 0.055, 0.035), tree * 0.85);
  for (int i = 0; i < 2; i++) {
    vec2 g = q * (6.5 + 2.5 * float(i)) + float(i) * 3.3, id = floor(g);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = id + vec2(x, y); float n = chance(c + float(i) * 7.0); vec2 center = c + 0.2 + 0.6 * chance2(c);
      float world = smoothstep(0.02, -0.06, abs(center.x / (6.5 + 2.5 * float(i)) - 0.76 - float(i) * 0.36) - 0.38 * (center.y / (6.5 + 2.5 * float(i))));
      float d = length(g - center), size = 0.27 + 0.16 * n;
      float disc = smoothstep(size, size - 0.07, d) * (0.62 + 0.38 * smoothstep(size - 0.16, size, d));
      room += (n < 0.4 ? vec3(1.0, 0.58, 0.2) : n < 0.65 ? vec3(1.0, 0.22, 0.16) : n < 0.85 ? vec3(0.3, 0.85, 0.42) : vec3(0.35, 0.55, 1.0)) * disc * step(0.3, chance(c + 3.0)) * max(world, 0.0) * (0.34 + 0.14 * sin(uTime * 1.3 + n * 40.0));
    }
  }
  if (spot.y > table - uBall.w * 0.05) {
    float deep = (spot.y - table + uBall.w * 0.05) / (uScreen.y - table + uBall.w * 0.05 + 1.0);
    vec3 wood = mix(vec3(0.16, 0.07, 0.035), vec3(0.33, 0.16, 0.075), fbm3(vec2(q.x * 3.0, at.y * 46.0))) * (0.8 + 0.3 * deep);
    wood += vec3(0.8, 0.34, 0.1) * near(q.x + 0.8, 0.5) * 0.16;
    room = mix(room, wood, smoothstep(0.0, 0.14, deep + 0.1));
  }
  vec3 picture = room;
  // The stand: turned wood with a brass ring.
  float wide = uBall.z * 0.62, down = (spot.y - (uBall.y + uBall.w * 0.8)) / (uBall.w * 0.36), x = (spot.x - uBall.x) / wide;
  float curve = 0.82 + 0.17 * smoothstep(0.2, 0.75, down) + 0.045 * sin(down * 15.0) * step(0.2, down), foot = 0.055 * (1.0 - x * x);
  if (abs(x) < curve && down > 0.02 && down < 0.94 + foot) {
    float around = sqrt(max(0.0, 1.0 - x * x / (curve * curve)));
    vec3 stand = mix(vec3(0.21, 0.075, 0.035), vec3(0.44, 0.19, 0.085), fbm3(vec2(asin(clamp(x / curve, -1.0, 1.0)) * 3.0, down * 14.0))) * (0.3 + 0.75 * around) * (0.8 + 0.25 * cos(down * 15.0));
    stand += vec3(1.0, 0.7, 0.45) * near(x / curve + 0.52, 0.1) * 0.33;
    float ring = step(0.24, down - foot) * step(down - foot, 0.36);
    stand = mix(stand, mix(vec3(0.4, 0.23, 0.06), vec3(1.0, 0.82, 0.42), pow(0.5 + 0.5 * cos(x * 7.0 + 1.6), 2.0)) * (0.5 + 0.6 * around), ring);
    picture = stand;
  }
  if (k < 1.0) {
    // Thick glass bends what is near its edge.
    float bend = pow(k, 22.0);
    vec2 inner = p * (1.0 - 0.3 * bend), to = uBall.xy + inner * uBall.zw;
    vec3 inside = village((to - vec2(uBall.x, uStage.x)) / uStage.y, to);
    inside *= 1.0 - 0.58 * smoothstep(0.72, 1.0, k);
    float edge = pow(k, 12.0);
    vec3 mirror = mix(vec3(0.95, 0.5, 0.24), vec3(0.5, 0.65, 0.95), smoothstep(-0.5, 0.7, p.x)) * (0.45 + 0.4 * noise(p * 4.0));
    inside += mirror * edge * 0.62;
    // A window that shines on the upper left, and its answer below on the right.
    vec2 g = (turn(-0.62) * (p - vec2(-0.6, -0.58))) / vec2(0.16, 0.27); g.x += 0.35 * g.y * g.y;
    float pane = smoothstep(1.0, 0.86, max(abs(g.x), abs(g.y))) * smoothstep(0.05, 0.11, abs(g.x)) * smoothstep(0.04, 0.09, abs(g.y));
    inside += vec3(0.95, 0.97, 1.0) * pane * 0.42 * (0.55 - 0.45 * g.y);
    inside += vec3(1.0, 0.66, 0.4) * near(k - 0.9, 0.035) * smoothstep(0.45, 0.95, dot(normalize(p), normalize(vec2(0.7, 0.62)))) * 0.62;
    inside += vec3(0.8, 0.9, 1.0) * near(k - 0.93, 0.02) * smoothstep(0.3, 0.95, dot(normalize(p), normalize(vec2(-0.75, -0.6)))) * 0.42;
    picture = mix(picture, inside, smoothstep(1.0, 1.0 - 2.0 / uBall.w, k));
  }
  picture *= 1.0 - 0.42 * smoothstep(0.2, 0.75, dot(at - 0.5, at - 0.5) * 1.7);
  colour = vec4(grain(clamp(picture, 0.0, 1.0)), 1.0);
}`;

export const FLAKE_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, strength
out vec2 vAt;
flat out float vStrength;
void main() { vAt = corner(); gl_Position = place(aSpot.xy + vAt * aSpot.z); vStrength = aSpot.w; }`;

export const FLAKE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in float vStrength;
out vec4 colour;
void main() { float far = length(vAt); colour = vec4(0.96, 0.98, 1.0, 1.0) * smoothstep(1.0, 0.25, far) * vStrength; }`;
