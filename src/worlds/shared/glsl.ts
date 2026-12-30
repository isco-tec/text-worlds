/** Pieces of shader that many worlds share. */

export const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
`;

/**
 * A number from 0 to 1 for each place. It has no sine in it, because phones round one in their own
 * way, and then patches that should meet don't.
 */
export const CHANCE = `float chance(vec2 n) { vec3 p = fract(vec3(n.xyx) * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }`;

/** Chance, noise, turns and colors. */
export const TOOLS = `
#define PI 3.14159265
float chance(float n) { return fract(sin(n * 127.1) * 43758.5453); }
${CHANCE}
vec2 chance2(vec2 n) { vec3 p = fract(vec3(n.xyx) * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.xx + p.yz) * p.zy); }
float noise(vec2 at) {
  vec2 cell = floor(at), f = fract(at);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(chance(cell), chance(cell + vec2(1, 0)), f.x), mix(chance(cell + vec2(0, 1)), chance(cell + vec2(1, 1)), f.x), f.y);
}
mat2 turn(float angle) { float c = cos(angle), s = sin(angle); return mat2(c, -s, s, c); }
float fbm(vec2 at) {
  float sum = 0.0, part = 0.5;
  for (int i = 0; i < 5; i++) { sum += part * noise(at); at = mat2(1.6, 1.2, -1.2, 1.6) * at + 7.3; part *= 0.5; }
  return sum;
}
float fbm3(vec2 at) {
  float sum = 0.0, part = 0.57;
  for (int i = 0; i < 3; i++) { sum += part * noise(at); at = mat2(1.6, 1.2, -1.2, 1.6) * at + 7.3; part *= 0.5; }
  return sum;
}
vec3 rainbow(float t, vec3 shift) { return 0.5 + 0.5 * cos(2.0 * PI * (t + shift)); }
float near(float far, float wide) { return exp(-far * far / (wide * wide)); }
`;

/** A pass over the whole picture. `spotAt()` is in screen pixels, from the top left. */
export const COVER = `${HEAD}
in vec2 vAt;
out vec4 colour;
uniform vec2 uScreen;
uniform float uTime, uAge, uChange, uFont, uRatio, uLetterCount;
uniform vec4 uHand, uTaps[4];
uniform vec2 uSwipe;
vec2 spotAt() { return vec2(vAt.x, 1.0 - vAt.y) * uScreen; }
vec2 uvOf(vec2 spot) { return vec2(spot.x / uScreen.x, 1.0 - spot.y / uScreen.y); }
${TOOLS}`;

/** The map of the letters. */
export const INK = `
uniform sampler2D uInk, uInkBefore;
/** Depth inside a letter (below 0 outside), its number, when it is read (0 to 1), and a depth without ridges. */
vec4 inkAt(vec2 spot) { return texture(uInk, spot / uScreen); }
float words(vec2 spot) {
  float now = texture(uInk, spot / uScreen).r;
  return uChange > 0.999 ? now : mix(max(texture(uInkBefore, spot / uScreen).r, -uFont), max(now, -uFont), uChange);
}
float puff(vec2 spot) {
  float now = texture(uInk, spot / uScreen).a;
  return uChange > 0.999 ? now : mix(texture(uInkBefore, spot / uScreen).a, now, uChange);
}
/** Which way is deeper into the letter. */
vec2 inward(vec2 spot, float reach) {
  vec2 e = vec2(reach, 0.0);
  return vec2(words(spot + e.xy) - words(spot - e.xy), words(spot + e.yx) - words(spot - e.yx)) / (2.0 * reach);
}
/** 1 inside, 0 outside, with an edge one pixel wide. */
float sharp(float depth) { return clamp(depth * uRatio + 0.5, 0.0, 1.0); }
`;

/** The last touch on a picture: a little grain, so dark skies fade smoothly. */
export const GRAIN = `
vec3 grain(vec3 picture) { return picture + (chance(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.016; }
/** Film-like: bright spots roll off softly and keep their color. */
vec3 film(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
`;

/** For shaders that place many small things. `place()` takes screen pixels. */
export const CROWD = `${HEAD}
uniform vec2 uScreen;
uniform float uTime, uAge, uFont, uRatio;
uniform vec4 uHand;
vec4 place(vec2 spot) { vec2 at = spot / uScreen * 2.0 - 1.0; return vec4(at.x, -at.y, 0.0, 1.0); }
/** Corner 0 to 3 of a rectangle, from -1 to 1. */
vec2 corner() { return vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; }
${TOOLS}`;

/** Puts a picture on the canvas as it is. */
export const SHOW_FRAGMENT = `${HEAD}
in vec2 vAt;
out vec4 colour;
uniform sampler2D uScene;
void main() { colour = vec4(texture(uScene, vAt).rgb, 1.0); }`;
