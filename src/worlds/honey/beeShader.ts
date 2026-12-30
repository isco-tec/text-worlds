import { BEE_COUNT } from './Bees.js';

/** Lays the bees over a picture. Expects `uTime`, and `screen` in screen pixels. */
export const BEES = `
uniform vec4 uBees[${BEE_COUNT}]; // x, y, facing, tilt
uniform float uBeeSize;
float spot(vec2 at, vec2 middle, vec2 size) { return length((at - middle) / size) - 1.0; }
float fill(float edge, float soft) { return 1.0 - smoothstep(-soft, soft, edge); }

vec3 withBee(vec3 picture, vec2 screen, vec4 bee, float seed) {
  vec2 at = (screen - bee.xy) / uBeeSize;
  vec2 below = at - vec2(0.55, 0.95);
  // A warm shade, or it would turn the yellow honey green.
  float shade = fill(spot(below, vec2(0.0), vec2(0.8, 0.45)), 0.75);
  picture *= mix(vec3(1.0), vec3(0.72, 0.42, 0.3), shade);
  if (dot(at, at) > 6.0) return picture;
  float turn = sin(bee.w), straight = cos(bee.w);
  at = mat2(straight, -turn, turn, straight) * at;
  at.x /= (abs(bee.z) < 0.25 ? 0.25 : abs(bee.z)) * (bee.z < 0.0 ? -1.0 : 1.0);

  // Legs, tail, chest and head, from the far side to the near one.
  float legs = min(min(abs(at.x + 0.1), abs(at.x - 0.16)), abs(at.x - 0.38)) - 0.025;
  legs = max(legs, max(0.25 - at.y, at.y - 0.66));
  picture = mix(picture, vec3(0.05, 0.02, 0.0), fill(legs, 0.03));

  vec2 tail = at - vec2(-0.52, 0.1);
  tail = mat2(0.96, 0.28, -0.28, 0.96) * tail;
  float isTail = fill(spot(tail, vec2(0.0), vec2(0.72 , 0.42 - 0.1 * smoothstep(0.0, -0.7, tail.x))), 0.06);
  float bands = smoothstep(-0.25, 0.25, sin(tail.x * 15.0 + tail.y * tail.y * 5.0 + 0.6));
  vec3 coat = mix(vec3(0.045, 0.02, 0.005), vec3(1.0, 0.62, 0.05), bands);
  coat *= 0.55 + 0.75 * smoothstep(0.35, -0.35, tail.y);
  coat += vec3(1.0, 0.9, 0.7) * fill(spot(tail, vec2(0.05, -0.2), vec2(0.4, 0.07)), 0.6) * 0.45;
  picture = mix(picture, coat, isTail);

  float fur = 0.05 * sin(atan(at.y, at.x - 0.12) * 23.0);
  float isChest = fill(spot(at, vec2(0.12, 0.0), vec2(0.41, 0.39)) + fur, 0.1);
  vec3 chest = mix(vec3(0.45, 0.2, 0.02), vec3(1.0, 0.7, 0.2), smoothstep(0.35, -0.3, at.y));
  picture = mix(picture, chest, isChest);

  float isHead = fill(spot(at, vec2(0.6, 0.08), vec2(0.27, 0.29)), 0.07);
  picture = mix(picture, vec3(0.07, 0.03, 0.01), isHead);
  picture = mix(picture, vec3(1.0, 0.95, 0.85), fill(spot(at, vec2(0.7, 0.0), vec2(0.075, 0.085)), 0.2));
  vec2 feeler = at - vec2(0.7, -0.16);
  float isFeeler = abs(feeler.y + 0.9 * feeler.x + 0.5 * feeler.x * feeler.x) - 0.025;
  picture = mix(picture, vec3(0.05, 0.02, 0.0), fill(max(isFeeler, max(-feeler.x, feeler.x - 0.3)), 0.03));

  // The wings beat too fast to see, so each is a blur with a shimmer in it.
  float beat = sin(uTime * 71.0 + seed * 9.0);
  for (int i = 0; i < 2; i++) {
    float lean = (i == 0 ? -0.55 : -0.12) + beat * 0.2;
    vec2 wing = at - vec2(0.08, -0.26);
    wing = mat2(cos(lean), -sin(lean), sin(lean), cos(lean)) * wing;
    float edge = spot(wing, vec2(0.0, -0.58), vec2(0.27, 0.6) * (i == 0 ? 1.0 : 0.85));
    float isWing = fill(edge, 0.12);
    float rim = isWing * smoothstep(-0.45, 0.0, edge);
    picture = mix(picture, vec3(0.95, 0.9, 0.82), isWing * 0.32 + rim * 0.34);
  }
  return picture;
}

vec3 withBees(vec3 picture, vec2 screen) {
  for (int i = 0; i < ${BEE_COUNT}; i++) picture = withBee(picture, screen, uBees[i], float(i));
  return picture;
}
`;
