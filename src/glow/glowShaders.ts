import { FIREWORK_COLOURS, WORD_COLOURS, type Light } from './glowColours.js';

const VERSION = '#version 300 es\nprecision highp float;\n';
const list = (colours: readonly Light[]): string =>
  `vec3[${colours.length}](${colours.map((c) => `vec3(${c.join(',')})`).join(',')})`;

/** The words. Colours are worked out here, so only places and heat are sent each frame. */
export const WORDS_VERTEX = `${VERSION}
layout(location=0) in vec4 aMotion; // x, y, heat, blend
layout(location=1) in vec4 aFixed;  // place across the words, seed, is outline, opening firework
uniform vec2 uScreen;
uniform float uRatio, uSize, uTime, uShine;
uniform float uVariety; // 0 for sparks that are all alike, 1 for many faint ones and a few that blaze
out vec3 vLight;
const vec3 WORDS[${WORD_COLOURS.length}] = ${list(WORD_COLOURS)};
const vec3 FIREWORKS[${FIREWORK_COLOURS.length}] = ${list(FIREWORK_COLOURS)};
void main() {
  float heat = aMotion.z, blend = aMotion.w, seed = aFixed.y, isOutline = aFixed.z;
  if (blend < 0.0) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 1.0; return; }
  vec2 at = aMotion.xy / uScreen * 2.0 - 1.0;
  gl_Position = vec4(at.x, -at.y, 0.0, 1.0);
  gl_PointSize = uRatio * uSize * ((0.8 + seed * 0.5) * mix(1.0, 1.1, isOutline) + heat * 0.27);
  float luck = fract(seed * 57.31);
  float blaze = pow(luck, 34.0);
  gl_PointSize *= mix(1.0, 0.7 + 0.42 * luck + 1.1 * blaze, uVariety);

  float place = clamp(aFixed.x, 0.0, 0.999) * ${(WORD_COLOURS.length - 1).toFixed(1)};
  vec3 inWords = mix(WORDS[int(place)], WORDS[int(place) + 1], fract(place));
  vec3 colour = mix(FIREWORKS[int(aFixed.w + 0.5)], inWords, blend);
  float twinkle = 0.75 + 0.25 * sin(uTime * (3.0 + seed * 5.0) + seed * 400.0);
  float shine = exp(-pow((aFixed.x - uShine) * 9.0, 2.0));
  float white = clamp(heat * heat * 0.3 + shine * 0.5 + (seed > 0.97 ? 0.5 * twinkle : 0.0), 0.0, 1.0);
  float strength = mix(1.05, 2.5, isOutline) * twinkle * (1.0 + heat * 1.2 + shine);
  strength *= mix(1.0, 0.42 + 0.85 * luck * luck + 1.5 * blaze, uVariety);
  white = min(1.0, white + 0.5 * blaze * twinkle * uVariety);
  vLight = mix(colour, vec3(1.0, 0.93, 0.75), white) * strength * 0.8 * mix(0.66, 1.0, blend);
}`;

/** Everything else that glows: loose sparks, flashes, dust and the pointer. */
export const LIGHTS_VERTEX = `${VERSION}
layout(location=0) in vec3 aSpot; // x, y, size
layout(location=1) in vec3 aLight;
uniform vec2 uScreen;
uniform float uRatio;
out vec3 vLight;
void main() {
  vec2 at = aSpot.xy / uScreen * 2.0 - 1.0;
  gl_Position = vec4(at.x, -at.y, 0.0, 1.0);
  gl_PointSize = min(aSpot.z * uRatio, 500.0);
  vLight = aLight;
}`;

export const POINT_FRAGMENT = `${VERSION}
in vec3 vLight;
out vec4 colour;
void main() {
  float edge = 1.0 - smoothstep(0.0, 1.0, length(gl_PointCoord - 0.5) * 2.0);
  colour = vec4(vLight * edge * edge, 1.0);
}`;

/** One triangle that covers the whole picture. */
export const COVER_VERTEX = `${VERSION}
out vec2 vAt;
void main() {
  vAt = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(vAt * 2.0 - 1.0, 0.0, 1.0);
}`;

/** The last trail, faded, with this frame added. */
export const TRAIL_FRAGMENT = `${VERSION}
in vec2 vAt;
out vec4 colour;
uniform sampler2D uBefore, uScene;
uniform float uKeep;
void main() {
  vec3 before = max(texture(uBefore, vAt).rgb * uKeep - 0.0008, 0.0);
  colour = vec4(before + texture(uScene, vAt).rgb * 2.0 * (1.0 - uKeep), 1.0);
}`;

export const BLUR_FRAGMENT = `${VERSION}
in vec2 vAt;
out vec4 colour;
uniform sampler2D uSource;
uniform vec2 uStep;
void main() {
  vec3 sum = texture(uSource, vAt).rgb * 0.1964;
  sum += (texture(uSource, vAt + uStep * 1.411).rgb + texture(uSource, vAt - uStep * 1.411).rgb) * 0.2969;
  sum += (texture(uSource, vAt + uStep * 3.294).rgb + texture(uSource, vAt - uStep * 3.294).rgb) * 0.0945;
  sum += (texture(uSource, vAt + uStep * 5.17).rgb + texture(uSource, vAt - uStep * 5.17).rgb) * 0.0104;
  colour = vec4(sum, 1.0);
}`;

/** Adds it all up, keeps bright spots coloured, and lays it over a night sky. */
export const FINISH_FRAGMENT = `${VERSION}
in vec2 vAt;
out vec4 colour;
uniform sampler2D uScene, uTrail, uNear, uMiddle, uFar;
uniform float uTime;
float noise(vec2 at) { return fract(sin(dot(at, vec2(12.98, 78.23))) * 43758.5); }
void main() {
  vec3 light = texture(uScene, vAt).rgb + texture(uTrail, vAt).rgb * 0.5
    + texture(uNear, vAt).rgb * 0.5 + texture(uMiddle, vAt).rgb * 0.55 + texture(uFar, vAt).rgb * 0.75;
  light = 1.0 - exp(-light * 1.5);
  light = mix(light, vec3(dot(light, vec3(0.3, 0.6, 0.1))), -0.12);
  vec3 sky = mix(vec3(0.022, 0.008, 0.035), vec3(0.004, 0.004, 0.008),
    smoothstep(0.0, 0.75, length((vAt - 0.5) * vec2(1.0, 0.9))));
  // Fine noise, so the dark sky fades smoothly instead of in visible bands.
  colour = vec4(light + sky + (noise(vAt * 1000.0 + fract(uTime)) - 0.5) * 0.012, 1.0);
}`;
