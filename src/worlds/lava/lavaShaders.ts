import { COVER, CROWD, INK } from '../shared/glsl.js';

/** Cooled rock over glowing rock. The letters are open, and everything around them is cracked. */
export const ROCK_FRAGMENT = `${COVER}${INK}
/** The colors rock has as it gets hotter, from black through red to nearly white. */
vec3 heat(float t) {
  t = clamp(t, 0.0, 1.6);
  return vec3(2.6 * smoothstep(0.02, 0.62, t), 1.7 * smoothstep(0.24, 1.05, t), 1.25 * smoothstep(0.72, 1.55, t)) * (0.2 + 1.25 * t);
}
/** x: distance to the nearest crack, y: a number for each plate of crust. */
vec2 plates(vec2 at) {
  vec2 cell = floor(at), f = fract(at), nearest, toNearest;
  float best = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(i, j), r = g + 0.12 + 0.76 * chance2(cell + g) - f;
    float d = dot(r, r);
    if (d < best) { best = d; toNearest = r; nearest = g; }
  }
  float edge = 9.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = nearest + vec2(i, j), r = g + 0.12 + 0.76 * chance2(cell + g) - f, d = r - toNearest;
    if (dot(d, d) > 1e-4) edge = min(edge, dot(0.5 * (toNearest + r), normalize(d)));
  }
  return vec2(edge, chance(cell + nearest));
}
float ground(vec2 at) { return fbm(at * 2.3) * 0.7 + fbm3(at * 9.0) * 0.22 + noise(at * 42.0) * 0.05; }
void main() {
  vec2 spot = spotAt();
  float size = uFont;
  vec2 at = spot / size;
  // Hot air bends what is seen through it.
  vec2 bend = vec2(noise(vec2(at.x * 7.0, at.y * 5.0 + uTime * 1.7)), noise(vec2(at.x * 6.0 + 9.0, at.y * 5.0 + uTime * 1.4))) - 0.5;
  float hot = smoothstep(-0.5 * size, 0.0, puff(spot) - 0.02 * size);
  spot += bend * size * 0.012 * hot;
  at = spot / size;
  vec4 ink = inkAt(spot);
  float depth = words(spot) + (fbm3(at * 11.0) - 0.5) * size * 0.022;
  float open = smoothstep(0.0, 1.0, (uAge - 0.5 - ink.b * 1.9) / 1.6);
  float gape = depth - size * 0.075 * (1.0 - open);

  float burst = 0.0;
  for (int i = 0; i < 4; i++) {
    float far = length(spot - uTaps[i].xy) / size, age = uTaps[i].z;
    burst += near(far, 0.16 + 0.3 * smoothstep(0.0, 0.7, age)) * exp(-age * 0.75) * step(age, 8.0);
  }
  burst += 0.32 * uHand.z * near(length(spot - uHand.xy) / size, 0.2);

  // The crust.
  vec2 warp = vec2(fbm3(at * 1.9), fbm3(at * 1.9 + 31.0)) - 0.5;
  vec2 big = plates(at * 2.1 + warp * 1.5), small = plates(at * 6.5 + warp * 3.4 + 7.0);
  float breath = 0.62 + 0.38 * sin(uTime * 0.7 + big.y * 6.0 + at.x * 1.3);
  float e = 0.006;
  float high = ground(at) + 0.09 * big.y - 0.24 * exp(-big.x * 22.0) - 0.08 * exp(-small.x * 20.0);
  vec2 lean = vec2(ground(at + vec2(e, 0)) - ground(at - vec2(e, 0)), ground(at + vec2(0, e)) - ground(at - vec2(0, e))) / (2.0 * e);
  vec3 facing = normalize(vec3(-lean * 0.62, 1.0));
  float sky = max(0.0, dot(facing, normalize(vec3(-0.45, -0.7, 0.55))));
  vec3 rock = vec3(0.02, 0.019, 0.023) + vec3(0.075, 0.078, 0.095) * sky * (0.5 + high * 0.8);
  rock += vec3(0.16, 0.17, 0.2) * pow(max(0.0, dot(facing, normalize(vec3(-0.3, -0.5, 0.9)))), 28.0) * 0.4;
  float shut = smoothstep(0.0, 1.0, uAge / 2.0);
  float near1 = smoothstep(-0.95 * size, 0.0, depth);
  float crack = exp(-big.x * (30.0 - 14.0 * near1)) * (0.18 + 0.95 * near1) + exp(-small.x * 42.0) * 0.6 * near1 * near1;
  crack = crack * breath * shut + burst * (0.5 * exp(-small.x * 9.0) + 0.75 * exp(-big.x * 7.0) + burst * 0.5);
  // Rock next to the letters is lit by them, from their side.
  vec2 deeper = inward(spot, size * 0.02);
  float lit = max(0.0, dot(facing.xy, normalize(deeper + 1e-4)) * 1.6 + 0.3);
  float reach = exp(min(depth, 0.0) / (size * 0.085)) * 0.55 + exp(min(depth, 0.0) / (size * 0.3)) * 0.12;
  vec3 picture = rock * (1.0 + burst) + vec3(1.0, 0.24, 0.04) * reach * open * (0.12 + 0.75 * lit) * (0.8 + 0.2 * breath);
  picture += heat(crack * 1.05);

  // The molten rock that wells up in the letters, with skins that form and tear.
  vec2 flow = at * 3.1 + vec2(0.0, uTime * 0.085);
  vec2 swirl = vec2(fbm3(flow + uTime * 0.05), fbm3(flow + 17.0 - uTime * 0.06));
  float melt = fbm(flow * 1.2 + swirl * 2.6);
  float skin = smoothstep(0.47, 0.6, melt + 0.1 * swirl.x) * smoothstep(0.012 * size, 0.05 * size, depth);
  float vein = 1.0 - smoothstep(0.0, 0.075, abs(melt - 0.52));
  float bubble = 0.12 * sin(uTime * 1.2 + swirl.y * 13.0);
  float warm = 0.66 + 0.34 * vein - 0.44 * skin + bubble + burst * 0.75 + 0.12 * sin(uTime * 0.6 + ink.g * 2.1);
  warm *= 0.72 + 0.32 * smoothstep(0.0, 0.055 * size, gape);
  warm += near(uAge - 1.1 - ink.b * 1.9, 0.5) * 0.35;
  vec3 molten = heat(warm);
  float bank = smoothstep(0.0, 0.02 * size, gape);
  molten *= mix(0.55, 1.0, bank);
  float inside = sharp(gape) * step(0.001, open);
  picture = mix(picture, molten, inside);
  colour = vec4(picture, 1.0);
}`;

/** Embers and lumps of lava, drawn as short streaks along the way they fly. */
export const EMBER_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, heat
layout(location=1) in vec4 aWay; // speed x, speed y, seed, how much of a lump
out vec2 vAt;
flat out vec3 vKind;
void main() {
  vec2 at = corner(), way = aWay.xy;
  float speed = length(way);
  vec2 along = speed > 1.0 ? way / speed : vec2(0.0, 1.0);
  float stretch = 1.0 + min(3.5, speed * 0.004) * (1.0 - 0.6 * aWay.w);
  vec2 spot = aSpot.xy + aSpot.z * (along * at.x * stretch + vec2(-along.y, along.x) * at.y);
  gl_Position = place(spot);
  vAt = at;
  vKind = vec3(aSpot.w, aWay.z, aWay.w);
}`;

export const EMBER_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec3 vKind;
out vec4 colour;
void main() {
  float far = length(vAt), heat = vKind.x;
  vec3 hot = mix(vec3(1.7, 0.22, 0.02), vec3(3.4, 1.9, 0.7), smoothstep(0.35, 1.0, heat)) * heat;
  float bend = 1.0 + 0.16 * sin(atan(vAt.y, vAt.x) * 4.0 + vKind.y * 30.0);
  float soft = pow(max(0.0, 1.0 - far), 2.0) * 1.4;
  float lump = smoothstep(0.8, 0.62, far * bend);
  float solid = mix(0.0, lump, vKind.z);
  float crust = smoothstep(-0.35, 0.5, sin(vAt.x * 7.0 + vKind.y * 9.0) * sin(vAt.y * 6.0 + vKind.y * 5.0) + 1.1 - heat * 1.1);
  vec3 body = mix(hot * 0.9, vec3(0.06, 0.02, 0.02), crust * 0.85);
  colour = vec4(mix(hot * soft, body * lump + hot * soft * 0.2, vKind.z), solid);
}`;
