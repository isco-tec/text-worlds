import { COVER, CROWD, GRAIN } from '../shared/glsl.js';

/** A plate of brushed steel, lit from the side, that ripples while a note sounds. */
export const PLATE_FRAGMENT = `${COVER}${GRAIN}
uniform vec2 uTone;
uniform float uHum;
float wave(vec2 at) {
  return cos(uTone.x * PI * at.x) * cos(uTone.y * PI * at.y) - cos(uTone.y * PI * at.x) * cos(uTone.x * PI * at.y);
}
void main() {
  vec2 spot = spotAt();
  vec2 from = (spot - uScreen * 0.5) / uScreen.y;
  float far = length(from), way = abs(atan(from.y, from.x));
  // Turned on a lathe: the brush went in circles, so the light makes a bow tie.
  float brushed = noise(vec2(far * 900.0, way * 3.0)) * 0.6 + noise(vec2(far * 260.0, way * 1.3 + 9.0)) * 0.4;
  float shine = pow(abs(cos(way - 0.72 - (brushed - 0.5) * 0.16)), 9.0) + 0.45 * pow(abs(cos(way + 0.95)), 16.0);
  vec3 steel = mix(vec3(0.052, 0.058, 0.07), vec3(0.098, 0.106, 0.122), brushed);
  steel += vec3(0.2, 0.215, 0.24) * shine * (0.34 + 0.4 * brushed) * smoothstep(0.02, 0.4, far);
  // The part of the plate that moves tips the light this way and that.
  vec2 at = 0.5 + (spot - uScreen * 0.5) / min(uScreen.x, uScreen.y), e = vec2(0.004, 0.0);
  float here = wave(at);
  vec2 tilt = vec2(wave(at + e.xy) - wave(at - e.xy), wave(at + e.yx) - wave(at - e.yx)) / 0.008;
  float shake = uHum * sin(uTime * 74.0);
  steel *= 1.0 + dot(tilt, vec2(0.032, 0.022)) * shake;
  steel += vec3(0.1, 0.075, 0.035) * uHum * smoothstep(0.35, 1.0, abs(here)) * 0.6;
  for (int i = 0; i < 4; i++) {
    float age = uTaps[i].z;
    if (age > 2.5) continue;
    float ring = near(length(spot - uTaps[i].xy) - age * uScreen.y * 0.75, 16.0 + age * 30.0);
    steel += vec3(0.35, 0.28, 0.17) * ring * exp(-age * 2.4) * 0.5;
  }
  // The bolt that holds it.
  steel *= 1.0 - 0.55 * smoothstep(0.5, 1.1, length(from * vec2(0.72, 1.0)));
  colour = vec4(grain(steel), 1.0);
}`;

export const GRAIN_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, height off the plate, seed
uniform float uSize, uShadow;
out vec3 vTone;
flat out float vSeed;
void main() {
  float seed = aSpot.w, high = aSpot.z;
  vec2 at = aSpot.xy + (uShadow > 0.5 ? vec2(1.0 + high * 0.5, 1.4 + high * 0.75) : vec2(0.0, -high * 0.5));
  gl_Position = place(at);
  float size = uSize * (0.72 + 0.62 * fract(seed * 7.13)) * (1.0 + high * 0.006);
  gl_PointSize = max(1.0, size * uRatio * (uShadow > 0.5 ? 1.25 + high * 0.02 : 1.0));
  float kind = fract(seed * 31.7);
  vTone = mix(vec3(0.93, 0.8, 0.56), vec3(1.0, 0.94, 0.8), fract(seed * 13.3));
  if (kind > 0.9) vTone = vec3(0.62, 0.4, 0.22);
  else if (kind > 0.84) vTone = vec3(1.0, 1.0, 0.98) * 1.12;
  vTone *= 0.86 + 0.2 * fract(seed * 91.1);
  vSeed = seed;
}`;

export const GRAIN_FRAGMENT = `#version 300 es
precision highp float;
uniform float uShadow;
in vec3 vTone;
flat in float vSeed;
out vec4 colour;
void main() {
  vec2 at = gl_PointCoord * 2.0 - 1.0;
  // No two grains are quite round.
  float bend = 1.0 + 0.22 * sin(atan(at.y, at.x) * 3.0 + vSeed * 40.0);
  float far = length(at) * bend;
  if (uShadow > 0.5) { colour = vec4(0.0, 0.0, 0.0, 0.42 * smoothstep(1.0, 0.25, far)); return; }
  float solid = smoothstep(1.0, 0.68, far);
  vec3 facing = normalize(vec3(at, sqrt(max(0.05, 1.0 - far * far))));
  float light = 0.36 + 0.78 * max(0.0, dot(facing, normalize(vec3(-0.5, -0.62, 0.6))));
  vec3 lit = vTone * light + pow(max(0.0, dot(facing, normalize(vec3(-0.35, -0.5, 0.85)))), 22.0) * 0.35;
  colour = vec4(lit * solid, solid);
}`;
