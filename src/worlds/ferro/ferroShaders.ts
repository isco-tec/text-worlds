import { COVER, CROWD, GRAIN, INK } from '../shared/glsl.js';

/** A pool of black liquid in a white studio. */
export const FERRO_FRAGMENT = `${COVER}${INK}${GRAIN}
/** White boxes of light in a studio. */
vec3 studio(vec3 way) {
  vec3 room = mix(vec3(0.1, 0.105, 0.12), vec3(0.42, 0.44, 0.48), smoothstep(-0.3, 0.9, way.z));
  float top = smoothstep(0.44, 0.38, abs(way.x + 0.1)) * smoothstep(0.32, 0.27, abs(way.y + 0.52));
  float side = smoothstep(0.1, 0.06, abs(way.x - 0.76)) * smoothstep(0.52, 0.42, abs(way.y));
  float low = smoothstep(0.09, 0.05, abs(way.y - 0.78)) * smoothstep(0.6, 0.4, abs(way.x));
  float oil = dot(way, vec3(1.7, 2.3, 1.1));
  vec3 film1 = 0.5 + 0.5 * cos(6.283 * (oil + vec3(0.0, 0.33, 0.67)));
  return room * 0.34 + vec3(2.5) * top + vec3(1.0, 1.3, 1.9) * side * 0.85 + vec3(1.7, 1.25, 1.0) * low * 0.5 + film1 * 0.07;
}
void main() {
  vec2 spot = spotAt();
  // The pool gathers from one drop, and then parts into letters.
  float gather = smoothstep(0.0, 1.0, uAge / 1.1), part = smoothstep(0.0, 1.0, (uAge - 0.75) / 1.2);
  float ink = words(spot);
  vec2 middle = (spot - uScreen * 0.5) / vec2(1.9, 1.0);
  float drop = uFont * 0.62 * gather - length(middle) - uFont * 0.03 * sin(atan(middle.y, middle.x) * 5.0 + uTime * 2.0);
  float k = uFont * 0.12 * (1.0 - part) + 1e-3;
  float depth = mix(drop, ink, part) + k * 0.4 * (noise(spot / uFont * 7.0) - 0.5);

  vec2 at = spot / uScreen;
  vec3 floor1 = mix(vec3(0.95, 0.955, 0.97), vec3(0.74, 0.76, 0.8), smoothstep(0.15, 0.85, length((at - vec2(0.45, 0.32)) * vec2(0.9, 1.1))));
  floor1 *= 0.985 + 0.015 * noise(spot * 0.6);
  // Soft shadow and the dark mirror image on the white floor.
  float shade = smoothstep(-uFont * 0.12, uFont * 0.03, words(spot - vec2(uFont * 0.018, uFont * 0.045)));
  float shadeNow = mix(smoothstep(-uFont * 0.16, 0.0, drop), shade, part);
  vec3 picture = floor1 * (1.0 - 0.52 * shadeNow * vec3(1.0, 0.97, 0.9));
  float inside = sharp(depth);
  if (inside > 0.0) {
    // The pool the spikes stand in: smooth, black, and round at its edge.
    float round = 1.0 - smoothstep(0.0, uFont * 0.03, depth);
    vec2 deeper = mix(normalize(-middle + 1e-3), inward(spot, 2.0), part);
    vec3 facing = normalize(vec3(-deeper * round * round * 1.6 - 0.12 * (vec2(noise(spot / uFont * 9.0 + uTime * 0.4), noise(spot / uFont * 9.0 + 7.0 - uTime * 0.4)) - 0.5), 1.0));
    vec3 back = reflect(vec3((at - 0.5) * 0.35, -1.0), facing);
    float edge = pow(1.0 - clamp(facing.z, 0.0, 1.0), 3.0);
    vec3 liquid = vec3(0.004, 0.004, 0.006) + studio(back) * (0.1 + 0.7 * edge);
    picture = mix(picture, liquid, inside);
  }
  colour = vec4(grain(pow(max(clamp(picture, 0.0, 1.0), 1e-6), vec3(0.92))), 1.0);
}`;

/** One spike, seen a little from above. It gets thinner in a curve, like all of them do. */
export const SPIKE_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x and y of its foot, height, half its width
layout(location=1) in vec4 aKind; // lean x, lean y, seed, 0
out vec2 vAt;
flat out vec2 vKind;
void main() {
  vec2 at = corner();
  float up = at.y * 0.5 + 0.5, wide = aSpot.w * 1.15;
  vec2 tip = vec2(aKind.x, aKind.y - 1.0) * aSpot.z;
  vec2 spot = aSpot.xy + vec2(at.x * wide, 0.0) + tip * up * up * 0.35 + tip * up * 0.65 + vec2(0.0, wide * 0.55 * (1.0 - up));
  gl_Position = place(spot);
  vAt = vec2(at.x * 1.15, up);
  vKind = vec2(aKind.z, aSpot.z / max(1.0, aSpot.w));
}`;

export const SPIKE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec2 vKind;
out vec4 colour;
void main() {
  float up = vAt.y, wide = pow(max(1e-6, 1.0 - up), 1.45) * 0.93 + 0.07 * (1.0 - up);
  float foot = sqrt(max(0.0, 1.0 - vAt.x * vAt.x)) * 0.16;
  float edge = wide - abs(vAt.x), soft = fwidth(vAt.x) * 1.2;
  float solid = smoothstep(0.0, soft, edge) * smoothstep(-0.01, 0.03, up + foot - 0.13);
  float side = clamp(vAt.x / max(wide, 0.02), -1.0, 1.0);
  float stand = clamp(vKind.y * 0.4, 0.0, 1.0);
  // White boxes of light bend around it.
  vec3 light = vec3(0.012, 0.012, 0.016);
  light += vec3(1.5, 1.55, 1.65) * smoothstep(0.17, 0.05, abs(side + 0.47)) * smoothstep(0.02, 0.35, up) * (0.35 + 0.65 * up);
  light += vec3(0.35, 0.5, 0.85) * smoothstep(0.62, 0.95, side) * (0.35 + 0.5 * up);
  light += vec3(0.55, 0.42, 0.34) * smoothstep(-0.78, -0.98, side) * 0.55;
  light += vec3(0.3) * smoothstep(0.1, 0.0, abs(side - 0.22)) * 0.35 * up;
  light += vec3(1.6) * smoothstep(0.86, 0.99, up) * 0.7;
  light *= mix(0.45, 1.0, stand) * mix(0.35, 1.0, smoothstep(0.0, 0.3, up));
  colour = vec4(light * solid, solid);
}`;
