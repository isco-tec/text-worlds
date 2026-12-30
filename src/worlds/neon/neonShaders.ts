import { COVER, CROWD, GRAIN, INK } from '../shared/glsl.js';

/** Where the wall ends and the wet ground starts, in parts of the screen from the top. */
export const GROUND = 0.8;

const SIGN = `
uniform vec4 uShort; // letter, seconds since, 0, 0
/** How bright each letter's gas is right now. */
float power(float letter) {
  float seed = chance(letter * 3.7 + 1.3), since = uAge - 0.6 - letter / uLetterCount * 2.1;
  // A tube catches, dies, and catches again before it stays on.
  float strike = since < 0.0 ? 0.0 : since > 0.75 ? 1.0 : step(0.52, chance(floor(since * 22.0) + letter * 9.0)) * 0.9;
  float hum = 0.965 + 0.035 * sin(uTime * 51.0 + seed * 6.0);
  float slow = noise(vec2(uTime * 0.55, letter * 5.3));
  float dip = slow > 0.79 ? 0.35 + 0.65 * step(0.45, chance(floor(uTime * 24.0) + letter)) : 1.0;
  float shorted = 1.0;
  if (abs(uShort.x - letter) < 0.5 && uShort.y < 2.6) {
    float t = uShort.y;
    shorted = t < 0.28 ? step(0.5, chance(floor(t * 40.0))) * 1.7 : t < 1.5 ? 0.012 : step(0.42, chance(floor(t * 17.0) + 3.0)) * 0.8;
  }
  return strike * hum * dip * shorted;
}
/** Neighbors take turns: pink, blue, and once in a while amber. */
vec3 gas(float letter) {
  float kind = mod(letter, 3.0);
  return kind < 0.5 ? vec3(1.0, 0.09, 0.36) : kind < 1.5 ? vec3(0.06, 0.55, 1.0) : vec3(1.0, 0.36, 0.05);
}`;

/** Only the light of the tubes, which the wall then catches. */
export const TUBE_LIGHT_FRAGMENT = `${COVER}${INK}${SIGN}
void main() {
  vec2 spot = spotAt();
  vec4 ink = inkAt(spot);
  colour = vec4(gas(floor(ink.g + 0.5)) * power(floor(ink.g + 0.5)) * smoothstep(-1.0, uFont * 0.03, words(spot)), 1.0);
}`;

export const WALL_FRAGMENT = `${COVER}${INK}${SIGN}
uniform sampler2D uGlow0, uGlow1, uGlow2;
const float GROUND = ${GROUND.toFixed(2)};
/** x: distance to the mortar, y: how high the brick stands, z: a number for each brick. */
vec3 bricks(vec2 at) {
  vec2 cell = at * vec2(1.0, 2.7);
  float row = floor(cell.y);
  cell.x += 0.5 * mod(row, 2.0);
  vec2 f = fract(cell), id = floor(cell);
  float seed = chance(id + 3.0);
  vec2 edge = min(f, 1.0 - f) * vec2(1.0, 0.37) - 0.022 - 0.012 * noise(at * 9.0);
  return vec3(min(edge.x, edge.y), 0.0, seed);
}
float high(vec2 at) {
  vec3 b = bricks(at);
  return smoothstep(0.0, 0.035, b.x) * (0.75 + 0.35 * b.z) + 0.2 * fbm3(at * 6.0) + 0.07 * noise(at * 46.0);
}
void main() {
  vec2 spot = spotAt();
  float size = uFont;
  vec2 at = spot / (size * 0.3);
  float e = 0.012;
  vec2 lean = vec2(high(at + vec2(e, 0)) - high(at - vec2(e, 0)), high(at + vec2(0, e)) - high(at - vec2(0, e))) / (2.0 * e);
  vec3 facing = normalize(vec3(-lean * 0.16, 1.0));
  vec3 brick = bricks(at);
  float solid = smoothstep(0.0, 0.03, brick.x);
  vec3 clay = mix(vec3(0.17, 0.155, 0.15), mix(vec3(0.3, 0.115, 0.085), vec3(0.2, 0.1, 0.1), brick.z), solid);
  clay *= 0.65 + 0.6 * fbm3(at * 2.4);
  float old = smoothstep(0.52, 0.72, fbm(at * 0.42 + 4.0));
  clay = mix(clay, vec3(0.2, 0.19, 0.19), old * 0.35 * solid);
  // Light of the tubes on the wall, from the side it comes from.
  vec3 wide = texture(uGlow2, vAt).rgb, mid = texture(uGlow1, vAt).rgb, tight = texture(uGlow0, vAt).rgb;
  vec2 px = vec2(size * 0.06) / uScreen;
  vec2 from = vec2(dot(texture(uGlow1, vAt + vec2(px.x, 0)).rgb - texture(uGlow1, vAt - vec2(px.x, 0)).rgb, vec3(1.0)),
    -dot(texture(uGlow1, vAt + vec2(0, px.y)).rgb - texture(uGlow1, vAt - vec2(0, px.y)).rgb, vec3(1.0)));
  float side = clamp(0.62 + dot(facing.xy, from) * 9.0, 0.0, 2.2);
  vec3 light = wide * 10.0 * (0.6 + 0.4 * side) + mid * 3.6 * side + tight * 1.2;
  vec3 street = vec3(0.045, 0.06, 0.1) * (0.5 + facing.y * -1.4 + 0.6);
  vec3 picture = clay * (light * 1.5 + street * 2.2);
  // Wet bricks shine.
  float wet = smoothstep(0.35, 0.8, fbm3(vec2(at.x * 1.4, at.y * 0.22)));
  picture += (mid * 0.5 + wide * 0.3) * wet * pow(max(0.0, side - 0.5), 2.0) * 0.22;

  // The wires and the clamps that hold the glass.
  vec4 ink = inkAt(spot);
  float depth = words(spot), letter = floor(ink.g + 0.5), level = power(letter);
  float tube = size * 0.028;
  vec2 shade = spot - vec2(size * 0.012, size * 0.03);
  picture *= 1.0 - 0.5 * smoothstep(-size * 0.02, size * 0.012, words(shade)) * step(depth, 0.0);
  // The glass: a round tube with gas in the middle.
  float round = clamp(depth / tube, 0.0, 1.0);
  float inside = sharp(depth);
  vec3 tint = gas(letter);
  vec3 dead = vec3(0.075, 0.07, 0.08) + tint * 0.035 + 0.16 * pow(1.0 - round, 2.0);
  vec2 deeper = inward(spot, 1.5);
  float shine = near(round - 0.45, 0.2) * smoothstep(0.25, 0.95, dot(deeper, vec2(0.5, 0.86)));
  dead += vec3(0.4, 0.45, 0.55) * shine * 0.7;
  float core = smoothstep(0.25, 1.0, round);
  vec3 lit = tint * (1.1 + 0.9 * round) + mix(tint, vec3(1.0), 0.6) * core * core * 1.25;
  vec3 glass = mix(dead, lit + shine * 0.7, clamp(level, 0.0, 1.0)) + lit * max(0.0, level - 1.0);
  picture = mix(picture, glass, inside);
  picture *= smoothstep(GROUND + 0.004, GROUND - 0.05, spot.y / uScreen.y) * 0.75 + 0.25;
  colour = vec4(picture, 1.0);
}`;

/** The wall, and all of it again upside down in the puddles. */
export const ALLEY_FRAGMENT = `${COVER}${GRAIN}
uniform sampler2D uScene, uGlow0, uGlow1, uGlow2;
const float GROUND = ${GROUND.toFixed(2)};
vec3 seen(vec2 at) {
  return texture(uScene, at).rgb + texture(uGlow0, at).rgb * 0.5 + texture(uGlow1, at).rgb * 0.3 + texture(uGlow2, at).rgb * 0.16;
}
/** Rings where drops fall in the puddles. */
vec2 drops(vec2 at) {
  vec2 push = vec2(0.0);
  for (int layer = 0; layer < 3; layer++) {
    vec2 p = at * (1.0 + float(layer) * 0.7) + float(layer) * 7.7, cell = floor(p);
    float beat = uTime * 1.15 + chance(cell) * 7.0, turnNow = floor(beat), age = fract(beat);
    vec2 middle = cell + 0.25 + 0.5 * chance2(cell + turnNow * 1.7), d = p - middle;
    float far = length(d);
    push += d / (far + 1e-3) * sin((far - age * 0.45) * 55.0) * near(far - age * 0.45, 0.06) * (1.0 - age);
  }
  return push;
}
float rain(vec2 spot, float scale, float speed) {
  vec2 p = spot / (uFont * scale);
  p.x += p.y * 0.09;
  vec2 cell = vec2(floor(p.x * 9.0), 0.0);
  float seed = chance(cell + scale * 77.0);
  float fall = p.y * 0.7 - uTime * speed * (0.8 + 0.5 * seed) + seed * 19.0;
  float drop = step(0.62, chance(vec2(cell.x, floor(fall)))) * smoothstep(0.0, 0.1, fract(fall)) * smoothstep(0.42, 0.1, fract(fall));
  return drop * near(fract(p.x * 9.0) - 0.5, 0.055 / scale * 0.3 + 0.05);
}
void main() {
  vec2 spot = spotAt();
  float down = spot.y / uScreen.y;
  vec3 picture;
  if (down < GROUND) picture = seen(vAt);
  else {
    float away = (down - GROUND) / (1.0 - GROUND);
    vec2 floorAt = vec2((spot.x / uScreen.x - 0.5) * uScreen.x / uScreen.y * 9.0 / (0.35 + away), 5.0 / (0.35 + away));
    float bumps = fbm3(floorAt * vec2(1.4, 2.8));
    float puddle = smoothstep(0.4, 0.55, fbm(floorAt * 0.6 + 2.0) + 0.05);
    vec2 push = drops(floorAt * 0.9) * 0.008 * puddle;
    push += (vec2(bumps, noise(floorAt * 7.0)) - 0.5) * mix(0.045, 0.004, puddle);
    // Straight below the sign, as far under the wall's foot as the sign is above it.
    vec2 mirror = vec2(vAt.x, 1.0 - GROUND + (down - GROUND) * 2.5) + push;
    vec3 below = seen(mirror);
    vec3 soft = vec3(0.0);
    for (int i = 1; i <= 6; i++) soft += seen(mirror + vec2(0.0, (float(i) - 3.0) * 0.022));
    soft /= 6.0;
    picture = mix(soft * 0.42 + 0.004, below * 0.85, puddle) * (1.0 - 0.45 * away);
    picture += vec3(0.01, 0.012, 0.018) * bumps;
    picture *= smoothstep(0.0, 0.06, away) * 0.7 + 0.3;
  }
  vec3 air = texture(uGlow2, vAt).rgb * 0.6 + texture(uGlow1, vAt).rgb * 0.35 + 0.02;
  float falling = rain(spot, 0.9, 2.6) * 0.8 + rain(spot + 91.0, 0.55, 3.1) * 0.5 + rain(spot + 37.0, 1.7, 2.1);
  picture += air * falling * 1.15;
  picture *= 1.0 - 0.45 * smoothstep(0.1, 0.62, dot(vAt - 0.5, vAt - 0.5) * 1.6);
  colour = vec4(grain(film(picture)), 1.0);
}`;

/** Sparks that fall from a letter that shorts out. */
export const SPARK_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, light
layout(location=1) in vec4 aWay; // speed x, speed y, 0, 0
out vec2 vAt;
flat out float vLight;
void main() {
  vec2 at = corner();
  float speed = length(aWay.xy);
  vec2 along = aWay.xy / max(1.0, speed);
  gl_Position = place(aSpot.xy + along * at.x * (aSpot.z + speed * 0.014) + vec2(-along.y, along.x) * at.y * aSpot.z);
  vAt = at;
  vLight = aSpot.w;
}`;

export const SPARK_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in float vLight;
out vec4 colour;
void main() {
  float thin = pow(max(0.0, 1.0 - abs(vAt.y)), 2.0) * smoothstep(1.0, 0.4, abs(vAt.x));
  colour = vec4(vec3(3.2, 2.3, 1.3) * thin * vLight, 0.0);
}`;
