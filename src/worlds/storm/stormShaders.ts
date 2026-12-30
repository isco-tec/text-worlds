import { COVER, INK } from '../shared/glsl.js';

export const STORM_FRAGMENT = `${COVER}${INK}
uniform vec4 uBolts[24]; // each: from x, from y, to x, to y
uniform float uBoltCount, uFlash, uDim, uSince; // seconds since the last stroke
uniform vec2 uStruck;
const float LAND = 0.86;
float billow(vec2 at) {
  float sum = 0.0, part = 0.55;
  for (int i = 0; i < 6; i++) { sum += part * abs(2.0 * noise(at) - 1.0); at = mat2(1.6, 1.2, -1.2, 1.6) * at + 4.1; part *= 0.5; }
  return 1.0 - sum;
}
/** How thick the clouds are. The letters are clouds of their own, whiter and closer. */
float cloud(vec2 at, float push) {
  vec2 warp = vec2(fbm3(at * 0.8 + vec2(uTime * 0.035, 0.0)), fbm3(at * 0.8 + vec2(5.0, -uTime * 0.03)));
  return billow(at * vec2(0.8, 1.35) + warp * 0.55 + vec2(-uTime * 0.045, push));
}
/** Lightning runs through the words, away from where it struck. This is how strong it is here now. */
float chargeAt(vec2 spot) {
  float front = uSince * 2.6 - length(spot - uStruck) / uFont;
  return smoothstep(0.0, 0.1, front) * exp(-max(front, 0.0) * 0.42);
}
/** Falling drops, one in each cell of a leaning grid. */
float rainAt(vec2 spot, vec2 size, float speed) {
  vec2 g = vec2(spot.x + spot.y * (0.17 + 0.05 * sin(uTime * 0.23)), spot.y) / size;
  float column = floor(g.x), along = g.y - uTime * speed + chance(column) * 17.0, row = floor(along), f = along - row;
  float there = step(0.62, chance(vec2(column, row)));
  return there * smoothstep(0.5, 0.1, abs(fract(g.x) - 0.5) * size.x) * smoothstep(0.55, 0.95, f) * smoothstep(1.0, 0.98, f);
}
/** Where drops fall on the ground: small rings that open and fade. */
float rings(vec2 g) {
  vec2 id = floor(g); float t = fract(uTime * 1.3 + chance(id) * 7.0), k = chance(id + floor(uTime * 1.3 + chance(id) * 7.0));
  float far = length(fract(g) - 0.5 - 0.3 * (vec2(k, fract(k * 7.0)) - 0.5));
  return near(far - t * 0.3, 0.035) * (1.0 - t) * step(0.4, k);
}
/** A wet plain, that mirrors the words, the clouds and the stroke. */
vec3 wetGround(vec2 spot, vec2 on, vec2 at, float glow) {
  float down = (on.y - LAND) / (1.0 - LAND), ratio = uScreen.x / uScreen.y;
  vec2 flat1 = vec2((on.x - 0.5) * ratio * 8.0, 7.0) / (0.12 + down);
  float shake = noise(flat1 * vec2(1.0, 1.4) + vec2(0.0, uTime * 0.8)) - 0.5, ring = rings(flat1 * vec2(0.6, 1.2));
  float puddle = smoothstep(0.3, 0.6, noise(flat1 * vec2(0.22, 0.5) + 3.0));
  vec2 other = vec2(spot.x + (shake * 0.12 + ring * 0.05) * uFont * (0.3 + down), LAND * uScreen.y - (spot.y - LAND * uScreen.y) * 5.0);
  float depth = words(other) / uFont, charge = chargeAt(other);
  vec3 sky = mix(vec3(0.2, 0.2, 0.17), vec3(0.045, 0.055, 0.078), smoothstep(0.0, 0.3, down)) + vec3(0.16, 0.19, 0.34) * (glow * 0.35 + uFlash * 0.5);
  sky = mix(sky, vec3(0.42, 0.47, 0.56) + vec3(0.5, 0.7, 1.4) * charge, smoothstep(-0.05, 0.05, depth) * 0.75 * smoothstep(0.3, 2.4, uAge));
  sky += vec3(1.3, 1.6, 2.6) * uFlash * near((other.x - uStruck.x) / uFont, 0.05) + vec3(0.4, 0.6, 1.4) * charge * near(depth, 0.03) * 0.6;
  vec3 grass = mix(vec3(0.055, 0.06, 0.05), vec3(0.016, 0.02, 0.02), sqrt(down)) * (0.6 + 0.8 * noise(flat1 * vec2(2.0, 3.0))) + vec3(0.07, 0.085, 0.13) * uFlash;
  return mix(grass, sky, 0.3 + 0.6 * puddle) + vec3(0.32, 0.37, 0.45) * ring * (0.25 + glow + uFlash);
}
float bolt(vec2 spot, vec2 a, vec2 b) {
  vec2 p = spot - a, d = b - a; float t = clamp(dot(p, d) / max(dot(d, d), 1.0), 0.0, 1.0);
  return length(p - d * t);
}
void main() {
  vec2 spot = spotAt(), on = spot / uScreen, at = spot / uFont;
  float ratio = uScreen.x / uScreen.y;
  vec4 ink = inkAt(spot);
  // Every so often a light goes on somewhere inside the clouds.
  float glow = 0.0; vec2 tint = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    float n = float(i), beat = uTime * (0.33 + 0.09 * n) + n * 3.7, id = floor(beat), t = fract(beat);
    vec2 middle = vec2(chance(id * 3.1 + n), 0.05 + 0.6 * chance(id * 5.3 + n)) * vec2(ratio, 1.0);
    float flicker = exp(-t * 9.0) + 0.75 * exp(-abs(t - 0.12) * 34.0) + 0.4 * exp(-abs(t - 0.2) * 40.0);
    glow += flicker * step(0.3, chance(id + n * 9.0)) * near(length(on * vec2(ratio, 1.0) - middle), 0.34);
  }
  float struck = uFlash * near(length(spot - uStruck) / uFont, 1.7);
  float part = smoothstep(0.0, 1.0, (uAge - 0.5 - ink.b * 1.3) / 2.0);
  float rough = (fbm3(at * 5.5 + uTime * 0.1) - 0.5) * uFont * 0.034;
  float depth = words(spot) + rough - uFont * 0.05 * (1.0 - part);

  vec3 picture;
  if (on.y < LAND) {
    vec2 sky = vec2((on.x - 0.5) * ratio, on.y) * (2.3 + 0.7 * on.y);
    float here = cloud(sky, 0.0), above = cloud(sky + vec2(-0.05, -0.1), 0.0);
    float lit = clamp((here - above) * 3.4 + 0.42, 0.0, 1.0), thick = smoothstep(0.26, 0.86, here);
    vec3 dark = mix(vec3(0.018, 0.022, 0.034), vec3(0.15, 0.175, 0.23), lit * thick);
    dark = mix(dark, dark * vec3(0.72, 0.95, 0.9) + vec3(0.02, 0.05, 0.05), smoothstep(0.45, 0.86, on.y));
    // A strip of last light far away, and rain that falls in front of it.
    float far = exp(-abs(on.y - LAND) * 15.0);
    dark += vec3(0.42, 0.4, 0.27) * far * (0.32 + 0.5 * noise(vec2(on.x * 5.0, 1.0)));
    float rain = smoothstep(0.5, 0.76, noise(vec2(on.x * ratio * 3.2 + (1.0 - on.y) * 0.5 - uTime * 0.012, 2.0))) * smoothstep(0.5, LAND, on.y);
    dark = mix(dark, vec3(0.075, 0.09, 0.105) * (0.8 + 0.35 * noise(vec2(on.x * ratio * 60.0 + on.y * 20.0, on.y * 5.0 - uTime * 2.5))), rain * 0.7);
    vec3 inner = vec3(0.5, 0.58, 1.05) * (glow * 0.4 + struck * 0.85 + uFlash * 0.1);
    dark += inner * (0.06 + 1.1 * smoothstep(0.35, 0.8, here) * (0.45 + 0.55 * lit)) * (1.0 - rain * 0.5);
    float hollow = smoothstep(-uFont * 0.2, uFont * 0.005, depth) * part;
    dark *= 1.0 - 0.58 * hollow;

    // The letters: heaps of cloud, bright on top and heavy below.
    vec2 heap = at * 4.6 + vec2(uTime * 0.05, 0.0);
    float puffHere = billow(heap + 0.8 * vec2(noise(heap * 0.7 + uTime * 0.09), noise(heap * 0.7 + 4.0)));
    float puffUp = billow(heap + vec2(-0.1, -0.2) + 0.8 * vec2(noise(heap * 0.7 + uTime * 0.09), noise(heap * 0.7 + 4.0)));
    vec2 deeper = inward(spot, uFont * 0.014);
    float round = clamp(depth / (uFont * 0.055), 0.0, 1.0);
    float top = clamp(0.5 + deeper.y * 0.62 * (1.0 - round) + (puffHere - puffUp) * 1.9, 0.0, 1.0);
    vec3 body = mix(vec3(0.14, 0.17, 0.24), vec3(0.86, 0.9, 0.97), top) * (0.68 + 0.42 * puffHere);
    // Each letter flickers from the inside, one after the other.
    float beat = uTime * 0.42 - floor(ink.g + 0.5) * 0.23, id = floor(beat), t = fract(beat);
    float own = (exp(-t * 7.0) + 0.7 * exp(-abs(t - 0.13) * 30.0)) * step(0.35, chance(id + floor(ink.g + 0.5) * 7.0));
    float hot = smoothstep(0.25, 0.85, puffHere) * (0.4 + 0.6 * round);
    body += vec3(0.6, 0.72, 1.3) * hot * (own * 0.6 + struck * 1.3 + glow * 0.14);
    // The stroke goes on through the word: the clouds light up, and sparks crawl along their edges.
    float charge = chargeAt(spot) * part, jump = floor(uTime * 20.0) * 7.3;
    body += vec3(0.5, 0.72, 1.5) * hot * charge * (0.75 + 0.5 * noise(at * 3.0 + jump));
    body *= 1.0 - 0.62 * uDim * near(length(spot - uStruck) / uFont, 0.7);
    float edge = smoothstep(-uFont * 0.004, uFont * 0.016, depth) * smoothstep(0.0, 0.35, part);
    picture = mix(dark, body, edge);
    if (charge > 0.01) {
      float crawl = noise(at * 9.0 + jump) - 0.5 + 0.55 * (noise(at * 24.0 + jump * 1.7) - 0.5);
      float arc = near(depth / uFont - 0.012 - 0.085 * crawl, 0.0042) * smoothstep(0.35, 0.5, noise(at * 3.2 + jump * 0.6));
      picture += vec3(1.5, 2.1, 4.0) * arc * min(1.0, charge * 1.6) + vec3(0.25, 0.4, 1.1) * charge * exp(-abs(depth) / (uFont * 0.045)) * 0.45;
    }
  } else {
    picture = wetGround(spot, on, at, glow);
  }
  float nearest = 1e4;
  // No two parts of a stroke are straight.
  vec2 crooked = spot + (vec2(noise(spot / uFont * 26.0 + uStruck.x), noise(spot / uFont * 26.0 + 9.0 + uStruck.x)) - 0.5) * uFont * 0.052 + (vec2(noise(spot / uFont * 75.0), noise(spot / uFont * 75.0 + 5.0)) - 0.5) * uFont * 0.014;
  for (int i = 0; i < 24; i++) {
    if (float(i) >= uBoltCount) break;
    float far = bolt(crooked, uBolts[i].xy, uBolts[i].zw);
    if (i >= 13) far = far * 1.9 + 0.6;
    nearest = min(nearest, far);
  }
  float small = min(uScreen.x, uScreen.y) / 720.0;
  float drops = rainAt(spot, vec2(11.0, 130.0) * small, 5.2) * 0.6 + rainAt(spot + 400.0, vec2(23.0, 230.0) * small, 4.4);
  picture += vec3(0.62, 0.7, 0.85) * drops * (0.13 + 0.5 * uFlash + 0.2 * glow) * smoothstep(0.0, 2.0, uAge);
  float wide = uFont * 0.0042 + 0.4;
  picture += vec3(2.6, 2.9, 4.2) * uFlash * near(nearest, wide) * 1.6 + vec3(0.35, 0.42, 1.0) * uFlash * exp(-nearest / (uFont * 0.035)) * 0.7;
  colour = vec4(picture, 1.0);
}`;
