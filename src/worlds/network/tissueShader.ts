import { CHANCE } from '../shared/glsl.js';
import { COVER_IN } from '../shared/liquidShaders.js';

/** Deep inside something alive: threads out of focus, near and far, that light up with the web. */
export const TISSUE_BACKDROP = `${COVER_IN}
uniform vec2 uScreen;
uniform float uTime, uSurge;
${CHANCE}
float soft(vec2 at) {
  vec2 whole = floor(at), part = fract(at);
  part = part * part * (3.0 - 2.0 * part);
  return mix(mix(chance(whole), chance(whole + vec2(1, 0)), part.x),
    mix(chance(whole + vec2(0, 1)), chance(whole + vec2(1, 1)), part.x), part.y);
}
/** Bright where two clouds meet, which makes long branching threads. */
float threads(vec2 at, float sharp) {
  at += (vec2(soft(at * 1.3), soft(at * 1.3 + 8.0)) - 0.5) * 1.1;
  float one = 1.0 - abs(soft(at) * 2.0 - 1.0);
  float two = 1.0 - abs(soft(at * 1.7 + 4.0) * 2.0 - 1.0);
  return pow(max(1e-6, one), sharp) + pow(max(1e-6, two), sharp) * 0.6;
}
void main() {
  float wide = uScreen.x / uScreen.y;
  vec2 at = vec2((vAt.x - 0.5) * wide, vAt.y - 0.5);
  float breath = 0.5 + 0.5 * sin(uTime * 0.6);
  vec3 deep = mix(vec3(0.012, 0.008, 0.05), vec3(0.075, 0.018, 0.12), smoothstep(-0.6, 0.6, at.y + at.x * 0.35));
  deep += vec3(0.14, 0.02, 0.17) * exp(-dot(at, at) * 3.0) * (0.7 + 0.3 * breath);
  float far = threads(at * 3.2 + vec2(uTime * 0.012, 3.0), 13.0);
  float near = threads(at * 1.5 + vec2(-uTime * 0.02, uTime * 0.008), 9.0);
  // Now and then a glow runs along the far threads.
  float run = pow(soft(at * 2.4 + vec2(-uTime * 0.55, uTime * 0.3)), 5.0);
  deep += vec3(0.2, 0.07, 0.42) * far * (0.3 + 0.4 * uSurge);
  deep += vec3(0.12, 0.65, 0.9) * far * (run * 0.7 + uSurge * 0.3);
  deep += vec3(0.42, 0.05, 0.3) * near * (0.16 + 0.12 * breath + 0.2 * uSurge);
  // Cell bodies far away, as soft round lights.
  vec2 grid = at * 2.6 + vec2(uTime * 0.01, 0.0);
  vec2 cell = floor(grid);
  float luck = chance(cell);
  vec2 middle = 0.3 + 0.4 * vec2(chance(cell + 2.0), chance(cell + 5.0));
  float body = length(fract(grid) - middle);
  deep += mix(vec3(0.55, 0.08, 0.42), vec3(0.1, 0.4, 0.75), chance(cell + 9.0))
    * step(0.45, luck) * smoothstep(0.26, 0.0, body) * (0.2 + 0.16 * sin(uTime * (0.5 + luck) + luck * 30.0));
  deep *= 1.0 - 0.6 * smoothstep(0.3, 1.1, length(at * vec2(0.85, 1.2)));
  colour = vec4(deep, 1.0);
}`;
