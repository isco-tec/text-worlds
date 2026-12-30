import { COVER, INK } from '../shared/glsl.js';

/** Follows light rays as they bend around the hole, through the disk of gas and out to the stars. */
export const SPACE_FRAGMENT = `${COVER}
uniform vec2 uHole;
uniform float uFeed;
vec3 gas(vec3 at, vec3 way) {
  float far = length(at.xz);
  float edge = smoothstep(2.5, 3.3, far) * smoothstep(12.5, 5.5, far);
  if (edge <= 0.0) return vec3(0.0);
  // Gas near the hole goes around faster.
  float round = atan(at.z, at.x), pace = 5.2 / pow(max(1e-6, far), 1.5);
  float streaks = 0.0;
  for (int i = 0; i < 2; i++) {
    float beat = fract(uTime * 0.07 + float(i) * 0.5), turned = round + pace * (beat - 0.5) * 7.0;
    vec2 p = vec2(far * 2.4, 0.0) + vec2(cos(turned), sin(turned)) * 2.6;
    streaks += (fbm3(vec2(far * 5.5 + 3.0 * noise(p), turned * 1.0) + float(i) * 13.0) * 0.55 + fbm3(p * 1.7) * 0.6) * (1.0 - abs(beat * 2.0 - 1.0));
  }
  streaks = smoothstep(0.3, 0.95, streaks);
  vec3 along = normalize(vec3(-at.z, 0.0, at.x));
  float toward = 1.0 + 0.62 * dot(along, -way) / sqrt(far * 0.42);
  float hot = pow(max(1e-6, 3.0 / far), 1.15);
  vec3 tint = mix(vec3(1.0, 0.27, 0.05), vec3(1.0, 0.8, 0.52), smoothstep(0.25, 0.95, hot * toward));
  return tint * edge * hot * (0.24 + 1.7 * streaks) * toward * toward * toward * (1.0 + uFeed);
}
vec3 stars(vec3 way) {
  vec2 at = vec2(atan(way.x, way.z), asin(clamp(way.y, -1.0, 1.0))) * vec2(1.0, 1.2);
  vec3 sum = vec3(0.012, 0.014, 0.034) + vec3(0.09, 0.045, 0.14) * pow(max(1e-6, fbm(at * 2.4 + 3.0)), 2.6) + vec3(0.02, 0.05, 0.1) * pow(max(1e-6, fbm3(at * 3.7 + 9.0)), 2.2);
  for (int i = 0; i < 3; i++) {
    float many = 46.0 + float(i) * 52.0;
    vec2 p = at * many, id = floor(p);
    float seed = chance(id + float(i) * 37.0);
    float bright = step(0.9, seed) * pow(chance(id + 8.0), 5.0);
    sum += mix(vec3(1.0, 0.75, 0.55), vec3(0.65, 0.8, 1.0), chance(id + 2.0)) * bright * 2.4 * near(length(fract(p) - 0.3 - 0.4 * chance2(id)), 0.13);
  }
  return sum;
}
void main() {
  vec2 from = (spotAt() - uHole) / min(uScreen.y, uScreen.x * 1.1);
  from *= turn(-0.16);
  float tip = 0.13 + 0.035 * sin(uTime * 0.11), c = cos(tip), s = sin(tip);
  vec3 at = vec3(0.0, 17.0 * s, -17.0 * c);
  vec3 ahead = vec3(0.0, -s, c), up = vec3(0.0, c, s);
  vec3 way = normalize(ahead * 1.12 + vec3(1, 0, 0) * from.x - up * from.y);
  vec3 spin = cross(at, way);
  float turnRate = dot(spin, spin), passed = 1.0;
  vec3 light = vec3(0.0);
  bool isIn = false;
  for (int i = 0; i < 72; i++) {
    float r2 = dot(at, at), r = sqrt(r2);
    if (r < 1.0) { isIn = true; break; }
    if (r > 24.0 && dot(at, way) > 0.0) break;
    float pace = clamp((r - 0.6) * 0.23, 0.07, 1.5);
    vec3 before = at;
    way += -1.5 * turnRate * at / (r2 * r2 * r) * pace;
    at += way * pace;
    if (before.y * at.y < 0.0) {
      vec3 meets = mix(before, at, before.y / (before.y - at.y));
      vec3 found = gas(meets, normalize(way));
      light += found * passed;
      passed *= 1.0 - clamp(dot(found, vec3(0.45)), 0.0, 0.85);
    }
  }
  if (!isIn) light += stars(normalize(way)) * passed;
  colour = vec4(light, 1.0);
}`;

/** The words, bent by the hole and by the finger. */
export const FALL_FRAGMENT = `${COVER}${INK}
uniform sampler2D uSpace;
uniform vec2 uHole;
uniform float uPull, uWhirl;
void main() {
  vec2 spot = spotAt();
  vec2 from = spot - uHole;
  float reach = uFont * 0.95, far = length(from);
  // What is close to the hole goes first, and is pulled long on its way.
  float closeness = 1.0 / (1.0 + pow(max(1e-6, far / reach), 1.6) * 0.8);
  float pull = clamp(uPull * (1.25 + 0.5 * closeness), 0.0, 1.0);
  float shrink = 1.0 / max(0.0008, 1.0 - pull);
  vec2 turned = from * turn(-uWhirl * (0.35 + 1.5 * closeness));
  vec2 seen = uHole + turned * shrink;
  // The finger is a small mass of its own.
  vec2 d = seen - uHand.xy;
  float bend = uHand.z * near(length(d), uFont * 0.34);
  seen -= d * bend * 0.62;
  vec3 light = texture(uSpace, uvOf(spot - (spot - uHand.xy) * bend * 0.35)).rgb;

  float isOn = step(max(abs(seen.x / uScreen.x - 0.5), abs(seen.y / uScreen.y - 0.5)), 0.5);
  float depth = mix(-uFont, words(seen), isOn);
  vec4 ink = inkAt(seen);
  vec2 slope = inward(seen, uFont * 0.008);
  float inside = clamp(depth / shrink * uRatio + 0.5, 0.0, 1.0);
  float shade = smoothstep(-uFont * 0.16, 0.0, depth) * (1.0 - 0.7 * pull);
  light *= 1.0 - 0.72 * shade;
  // Streams of light that keep going around the hole inside the letters.
  float round = atan(turned.y, turned.x), away = length(turned) / uFont;
  vec2 orbit = vec2(cos(round - uTime * 0.16 + away * 2.6), sin(round - uTime * 0.16 + away * 2.6));
  float stream = fbm(vec2(away * 13.0, 0.0) + orbit * 1.7);
  float fine = noise(vec2(away * 75.0, 0.0) + orbit * 5.0);
  stream = clamp(stream + 0.22 * (fine - 0.5), 0.0, 1.0);
  float body = smoothstep(0.0, uFont * 0.045, depth);
  vec3 cold = mix(vec3(0.07, 0.2, 0.95), vec3(0.62, 0.82, 1.0), smoothstep(0.42, 0.72, stream));
  vec3 plasma = cold * (0.5 + 1.35 * pow(smoothstep(0.3, 0.75, stream), 2.0)) * (0.8 + 0.35 * body);
  float rim = near(depth - uFont * 0.004, uFont * 0.007 + 0.5);
  plasma += vec3(1.0, 0.62, 0.32) * rim * (0.5 + 0.8 * smoothstep(-0.2, 1.0, dot(slope, normalize(turned + 1e-3)))) ;
  // As it falls it is stretched, heats up, and glows like the disk.
  plasma = mix(plasma, vec3(1.5, 0.72, 0.28) * (0.5 + stream), smoothstep(0.05, 0.8, pull));
  light = mix(light, plasma, inside * (1.0 - smoothstep(0.93, 1.0, pull)));
  light += vec3(0.1, 0.24, 0.6) * exp(min(depth, 0.0) / (uFont * 0.055)) * (1.0 - inside) * 0.4 * (1.0 - pull);
  colour = vec4(light, 1.0);
}`;
