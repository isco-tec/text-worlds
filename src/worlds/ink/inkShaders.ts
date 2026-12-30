import { COVER, GRAIN, INK } from '../shared/glsl.js';

/** How the water moves: slow turns, and rings that run out from a drop. */
const FLOW = `
vec2 curl(vec2 at) {
  float e = 0.09;
  float a = fbm3(at + vec2(0.0, e)) - fbm3(at - vec2(0.0, e)), b = fbm3(at + vec2(e, 0.0)) - fbm3(at - vec2(e, 0.0));
  return vec2(a, -b) / (2.0 * e);
}`;

/**
 * Moves the ink one step. The picture holds how much of three dyes the water takes out of the
 * light, so that colors mix like real ones.
 */
export const DRIFT_FRAGMENT = `${COVER}${INK}${FLOW}
uniform sampler2D uDye;
uniform float uStep;
#define uDrops uTaps
vec3 dyeOf(float n) {
  n = mod(n, 5.0);
  return n < 0.5 ? vec3(2.4, 1.5, 0.35) : n < 1.5 ? vec3(0.35, 2.3, 1.25) : n < 2.5 ? vec3(0.3, 1.25, 2.6)
    : n < 3.5 ? vec3(1.5, 2.2, 0.4) : vec3(2.3, 0.75, 1.2);
}
void main() {
  vec2 spot = spotAt(), at = spot / uFont;
  vec4 ink = inkAt(spot);
  float depth = words(spot) / uFont;
  // Around the words the water is almost still, so the ink holds there.
  float loose = smoothstep(0.02, -0.12, depth);
  vec2 push = curl(at * 2.3 + vec2(uTime * 0.06, uTime * -0.05)) * uFont * (0.03 + 0.12 * loose);
  push += curl(at * 6.5 - uTime * 0.1) * uFont * 0.022;
  push.y -= uFont * 0.012 * loose;
  vec3 fresh = vec3(0.0);
  float strong = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 drop = uDrops[i];
    if (drop.z > 5.0) continue;
    vec2 d = spot - drop.xy;
    float far = length(d) / uFont, way = atan(d.y, d.x);
    // The drop opens in arms, like a flower.
    float arms = 0.65 + 0.35 * sin(way * 7.0 + drop.w * 20.0 + 2.0 * noise(at * 4.0)), front = 0.62 * (1.0 - exp(-drop.z * 1.5)) * (0.72 + 0.4 * arms);
    push += d / (far * uFont + 1.0) * uFont * 0.95 * exp(-drop.z * 2.1) * smoothstep(front + 0.12, 0.0, far) * (0.55 + 0.6 * arms);
    fresh += dyeOf(floor(drop.w * 4.99)) * near(far, 0.035 + 0.035 * arms) * exp(-drop.z * 3.2) * 8.0;
    strong = max(strong, exp(-drop.z * 0.9) * smoothstep(0.75, 0.2, far));
  }
  float hand = near(length(spot - uHand.xy) / uFont, 0.16) * uHand.z;
  push += uSwipe * hand * 0.75;
  vec2 from = spot - push * uStep;
  vec3 dye = texture(uDye, uvOf(from)).rgb;
  // A little of it spreads on its own.
  vec2 e = vec2(1.6 * uFont / 330.0, 0.0);
  vec3 around = 0.25 * (texture(uDye, uvOf(from + e.xy)).rgb + texture(uDye, uvOf(from - e.xy)).rgb + texture(uDye, uvOf(from + e.yx)).rgb + texture(uDye, uvOf(from - e.yx)).rgb);
  dye = mix(dye, around, 0.1);
  dye *= exp(-uStep * mix(0.12, 0.62, loose));
  // The words are fed all the time, as from a brush that is held there.
  float when = smoothstep(0.0, 0.9, uAge - 0.35 - ink.b * 2.3);
  float feed = smoothstep(-0.004, 0.03, depth + 0.02 * (noise(at * 15.0 + uTime * 0.15) - 0.5)) * when * (1.0 - 0.9 * max(strong, min(1.0, hand * length(uSwipe) / 300.0)));
  float letter = floor(ink.g + 0.5);
  vec3 goal = dyeOf(letter) * (0.62 + 0.55 * fbm3(at * 5.0 + uTime * 0.05 + letter));
  dye += (goal - dye) * feed * min(1.0, uStep * 3.0);
  dye += fresh * uStep;
  colour = vec4(min(dye, vec3(4.5)), 1.0);
}`;

/** Light from below, through white water with ink in it. */
export const WATER_FRAGMENT = `${COVER}${GRAIN}
uniform sampler2D uDye;
void main() {
  vec2 spot = spotAt(), at = spot / uScreen;
  float ratio = uScreen.x / uScreen.y;
  float reach = uFont * 0.006;
  vec3 dye = texture(uDye, vAt).rgb;
  vec2 slope = vec2(dot(texture(uDye, uvOf(spot + vec2(reach, 0.0))).rgb - texture(uDye, uvOf(spot - vec2(reach, 0.0))).rgb, vec3(0.33)),
    dot(texture(uDye, uvOf(spot + vec2(0.0, reach))).rgb - texture(uDye, uvOf(spot - vec2(0.0, reach))).rgb, vec3(0.33)));
  // It is deep: the same ink throws a soft shadow on the bottom.
  vec3 below = vec3(0.0);
  for (int i = 0; i < 6; i++) { float w = float(i) * 1.047; below += texture(uDye, uvOf(spot - uFont * vec2(0.03, 0.055) + uFont * 0.025 * vec2(cos(w), sin(w)))).rgb; }
  vec3 paper = mix(vec3(0.995, 0.99, 0.975), vec3(0.87, 0.905, 0.93), smoothstep(0.1, 1.1, length((at - vec2(0.45, 0.4)) * vec2(ratio * 0.72, 1.0))));
  float ripple1 = fbm3(spot / uFont * 2.2 + uTime * 0.1);
  paper += 0.05 * (ripple1 - 0.5);
  for (int i = 0; i < 4; i++) {
    float far = length(spot - uTaps[i].xy) / uFont, age = uTaps[i].z, ring = near(far - age * 0.85, 0.05) * exp(-age * 1.7);
    paper += ring * 0.13 * sin((far - age * 0.85) * 60.0);
  }
  vec3 light = paper * exp(-below / 6.0 * 0.17) * exp(-dye * (0.95 + 0.16 * dot(slope, vec2(-1.0, -1.0))));
  light += 0.075 * clamp(dot(slope, vec2(0.6, 0.8)), -0.6, 1.0) * exp(-dye.g);
  colour = vec4(grain(clamp(light, 0.0, 1.0)), 1.0);
}`;
