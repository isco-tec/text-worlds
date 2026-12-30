import { COVER, INK } from '../shared/glsl.js';

export const DISCO_FRAGMENT = `${COVER}${INK}
uniform float uSpin; // how far everything has turned
uniform float uDrop; // seconds since the beat dropped
uniform float uBeat; // 1 on the beat, then falling to 0
uniform float uHue;
vec3 lamp(float n) { return pow(max(max(rainbow(n * 0.27 + uHue, vec3(0.0, 0.33, 0.67)), 0.001), 1e-6), vec3(1.6)) * 1.25; }
/** What a small mirror sees: colored lamps that go around the room, and the dark between them. */
vec3 party(vec3 d) {
  vec3 sum = mix(vec3(0.012, 0.01, 0.03), vec3(0.07, 0.04, 0.12), smoothstep(-0.5, 1.0, d.y));
  for (int i = 0; i < 6; i++) {
    float n = float(i), way = n * 1.047 + uSpin * (0.5 + 0.13 * mod(n, 3.0)), high = 0.35 + 0.35 * sin(n * 2.4 + uSpin * 0.4);
    vec3 at = normalize(vec3(cos(way), high, sin(way) * 0.8 + 0.35));
    float near1 = max(0.0, dot(d, at));
    sum += lamp(n) * (pow(near1, 34.0) * 3.4 + pow(near1, 5.0) * 0.3);
  }
  float white = max(0.0, dot(d, normalize(vec3(-0.35, 0.72, 0.6))));
  return sum + vec3(1.0, 0.97, 0.92) * pow(white, 60.0) * 4.5;
}
/** Light spots that the ball throws around: small squares in rows. */
vec3 spots(vec2 at, float scale) {
  vec2 g = vec2(at.x * scale + uSpin * 1.6, at.y * scale); g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 id = floor(g), f = fract(g) - 0.5; float n = chance(id);
  vec2 q = abs(turn(0.4 * (n - 0.5)) * f); float spot = smoothstep(0.2, 0.12, max(q.x, q.y * 1.3));
  return lamp(floor(n * 6.0)) * spot * step(0.35, n) * (0.35 + 0.65 * sin(uTime * 2.0 + n * 40.0) * sin(uTime * 2.0 + n * 40.0));
}
vec3 mirrorTile(vec3 facing, vec2 at, float seed) {
  vec3 eye = normalize(vec3(at * 0.45, -1.0)), back = reflect(eye, facing);
  return party(vec3(back.x, -back.y, back.z));
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen; float ratio = uScreen.x / uScreen.y; vec2 p = vec2((at.x - 0.5) * ratio, at.y);
  float horizon = 0.73; vec3 light;
  vec4 ink = inkAt(spot);
  if (at.y < horizon) {
    // The back wall, with spots that travel over it.
    light = mix(vec3(0.014, 0.007, 0.034), vec3(0.055, 0.02, 0.085), smoothstep(0.0, horizon, at.y));
    float panel = smoothstep(0.004, 0.0, abs(fract(p.x * 2.6) - 0.5) - 0.488); light *= 0.62 + 0.38 * (1.0 - panel);
    light += spots(vec2(p.x * (1.0 - 0.12 * p.x * p.x), at.y), 11.5) * 0.17;
  } else {
    // A floor of lit squares, in perspective, that mirrors.
    float away = 0.26 / (at.y - horizon + 0.02); vec2 g = vec2(p.x * away * 2.1, away * 2.2 + 0.2), id = floor(g), f = fract(g) - 0.5;
    float n = chance(id), on = pow(0.5 + 0.5 * sin(uTime * 2.4 + n * 6.283 + id.x * 0.9 + id.y * 0.7), 3.0);
    float wave = near(length(g - vec2(0.0, 1.6)) - uDrop * 9.0, 1.3) * exp(-uDrop * 0.8);
    float tile = smoothstep(0.5, 0.44, max(abs(f.x), abs(f.y)));
    light = lamp(floor(n * 6.0) + floor(uHue * 6.0)) * tile * (0.09 + 0.6 * on + 0.5 * uBeat * step(0.5, n) + 2.0 * wave) * (0.62 + 0.5 * near(length(f), 0.4));
    light *= exp(-away * 0.17);
    vec2 mirror = vec2(spot.x + uFont * 0.02 * sin(spot.y * 0.2), (horizon - (at.y - horizon) * 1.35) * uScreen.y);
    light += lamp(ink.g + uSpin * 0.2) * smoothstep(-uFont * 0.02, uFont * 0.03, words(mirror)) * 0.2 * exp(-(at.y - horizon) * 5.0);
    light += vec3(0.32, 0.18, 0.5) * exp(-(at.y - horizon) * 34.0) * 0.32;
  }
  // Beams from lamps at the top, in the haze.
  for (int i = 0; i < 6; i++) {
    float n = float(i), x = (n - 2.5) * 0.36 * max(0.6, ratio * 0.6), way = 0.62 * sin(uSpin * 0.6 + n * 1.9) + 0.18 * (2.5 - n);
    vec2 d = p - vec2(x, -0.03); float along = d.y * cos(way) + d.x * sin(way), across = d.x * cos(way) - d.y * sin(way), wide = 0.012 + 0.085 * along;
    float beam = near(across, wide) * step(0.0, along) * exp(-along * 1.25) * (0.62 + 0.55 * fbm3(vec2(along * 5.0 - uTime * 0.3, across * 8.0 + n)));
    light += lamp(n) * beam * (0.3 + 0.55 * uBeat + 0.8 * exp(-uDrop * 1.4)) ;
    light += lamp(n) * near(length(d - vec2(0.0, 0.03)), 0.012) * 3.5;
  }
  // The ball.
  float size = 0.105; vec2 b = (p - vec2(0.0, 0.145)) / size; float r = length(b);
  light = mix(light, vec3(0.12), step(abs(p.x), 0.0014) * step(at.y, 0.05));
  if (r < 1.0) {
    vec3 n = vec3(b.x, -b.y, sqrt(1.0 - r * r)); float lat = asin(clamp(n.y, -0.999, 0.999)), rows = 13.0, row = floor(lat / 3.1416 * rows + 0.5) / rows * 3.1416;
    float many = floor(26.0 * cos(row) + 1.0), lon = atan(n.x, n.z) + uSpin * 0.8, cell = floor(lon / 6.283 * many) + 0.5, l = cell / many * 6.283 - uSpin * 0.8;
    vec3 flat1 = vec3(cos(row) * sin(l), sin(row), cos(row) * cos(l)); float seed = chance(vec2(cell, row * 9.0));
    flat1 = normalize(flat1 + 0.07 * (vec3(seed, fract(seed * 7.0), fract(seed * 13.0)) - 0.5));
    vec2 in1 = vec2(fract(lon / 6.283 * many), fract(lat / 3.1416 * rows + 0.5)); float grout = smoothstep(0.0, 0.09, min(min(in1.x, 1.0 - in1.x), min(in1.y, 1.0 - in1.y)));
    light = party(reflect(vec3(0.0, 0.0, -1.0), flat1)) * grout * 1.15 + 0.012;
  }
  light += vec3(1.0, 0.9, 0.95) * exp(-r * 1.5) * 0.12;
  // The letters: small mirrors on a round shape, each a little crooked.
  float cell = max(4.0, uFont * 0.0245); vec2 q = spot / cell, id = floor(q), f = fract(q) - 0.5, center = (id + 0.5) * cell;
  float depth = words(center) / uFont, seed = chance(id);
  light *= 1.0 - 0.62 * smoothstep(-0.1, -0.005, words(spot) / uFont);
  if (depth > 0.001) {
    vec4 there = inkAt(center);
    // They turn over in a wave when the words come, and when the beat drops.
    float come = clamp((uAge - 0.4 - there.b * 1.6 - seed * 0.25) / 0.5, 0.0, 1.0), far = length(center - uTaps[0].xy) / uFont;
    float flip = clamp((uDrop - far * 0.42 - seed * 0.08) / 0.55, 0.0, 1.0), angle = (1.0 - come) * 1.571 + (flip < 1.0 ? flip * 6.283 : 0.0);
    float shown = abs(cos(angle));
    vec2 side = f / vec2(max(shown, 0.02), 1.0);
    float tile = smoothstep(0.46, 0.4, max(abs(side.x), abs(side.y))) * step(0.001, come);
    vec2 deeper = inward(center, uFont * 0.012); float round = 1.0 - clamp(there.a / uFont / 0.062, 0.0, 1.0);
    vec2 wobble = (chance2(id + 3.0) - 0.5) * 0.36 + 0.1 * vec2(sin(uTime * 1.3 + seed * 30.0), cos(uTime * 1.1 + seed * 50.0));
    vec3 facing = normalize(vec3(-deeper * round * 1.05 + wobble + vec2(sin(angle), 0.0), max(0.18, shown)));
    vec3 glass = mirrorTile(facing, (at - 0.5) * 2.0, seed);
    glass += vec3(0.2, 0.19, 0.27) * (0.5 + 0.5 * seed) + lamp(there.g * 0.8 + 0.3 * at.x * 6.0) * 0.24;
    float flashy = pow(0.5 + 0.5 * sin(uTime * (1.5 + 3.0 * seed) + seed * 120.0), 40.0);
    glass += vec3(1.0) * flashy * 2.6;
    glass *= 0.85 + 0.35 * (0.5 - side.y);
    light = mix(vec3(0.015, 0.012, 0.022), glass, tile);
  }
  // Glitter in the air.
  vec2 g = p * 17.0 + vec2(uTime * 0.05, -uTime * 0.11), gid = floor(g);
  light += vec3(1.0, 0.92, 0.86) * near(length(fract(g) - 0.25 - 0.5 * chance2(gid)), 0.035) * step(0.8, chance(gid)) * pow(0.5 + 0.5 * sin(uTime * 3.0 + chance(gid + 2.0) * 60.0), 6.0) * 0.8;
  colour = vec4(clamp(light, 0.0, 30.0), 1.0);
}`;
