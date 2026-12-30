import { COVER, INK } from '../shared/glsl.js';

const POURED = `
uniform float uFront; // how far the gold has run, from 0 to 1
/** Seconds since the gold came here, or below 0. It runs a little ahead in the middle of a stroke. */
float pouredAt(vec2 spot, vec4 ink) { return (uFront - ink.b + 0.02 * clamp(ink.a / (uFont * 0.06), 0.0, 1.0) - 0.012 * noise(spot / uFont * 26.0)) * 3.4; }`;

/** Heat: it spreads, cools, and comes from fresh gold, the finger and taps. */
export const HEAT_FRAGMENT = `${COVER}${INK}${POURED}
uniform sampler2D uHeat;
uniform float uStep;
void main() {
  vec2 spot = spotAt(); vec4 ink = inkAt(spot);
  vec2 e = vec2(2.2, 0.0) / uScreen;
  float heat = texture(uHeat, vAt).r;
  float around = 0.25 * (texture(uHeat, vAt + e.xy).r + texture(uHeat, vAt - e.xy).r + texture(uHeat, vAt + e.yx).r + texture(uHeat, vAt - e.yx).r);
  heat = mix(heat, around, 0.35) * exp(-uStep * 0.62);
  float since = pouredAt(spot, ink);
  if (since > 0.0 && since < 0.3 && uFront < 1.2) heat = max(heat, 1.15);
  heat = max(heat, 1.05 * near(length(spot - uHand.xy) / uFont, 0.13) * uHand.z);
  for (int i = 0; i < 4; i++) { float age = uTaps[i].z, far = length(spot - uTaps[i].xy) / uFont; if (age < 0.6) heat = max(heat, 1.5 * smoothstep(0.08 + age * 0.7, age * 0.7, far)); }
  colour = vec4(heat, 0.0, 0.0, 1.0);
}`;

export const GOLD_FRAGMENT = `${COVER}${INK}${POURED}
uniform sampler2D uHeat;
uniform vec4 uStream; // where the gold is poured, how strong, 0
/** What the gold mirrors: a dark workshop with a fire, a door and a few lamps. */
vec3 shop(vec3 d) {
  vec3 light = mix(vec3(0.05, 0.022, 0.012), vec3(0.42, 0.24, 0.12), smoothstep(-0.6, 0.9, d.y));
  light += vec3(2.4, 1.75, 1.0) * smoothstep(0.24, 0.17, abs(d.x + 0.38)) * smoothstep(0.12, 0.3, d.y) * smoothstep(0.98, 0.8, d.y);
  light += vec3(2.2, 1.2, 0.45) * near(length(d.xy - vec2(0.62, 0.32)), 0.17);
  light += vec3(0.9, 0.42, 0.14) * smoothstep(-0.2, -0.75, d.y) * 0.42;
  return light;
}
float stoneAt(vec2 at) {
  return fbm(at * 2.6) + 0.16 * smoothstep(0.35, 0.65, fbm3(at * 7.0 + 3.0));
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen, u = spot / uFont;
  float ratio = uScreen.x / uScreen.y;
  vec4 ink = inkAt(spot); float depth = words(spot) / uFont;
  vec2 deeper = inward(spot, uFont * 0.01);
  float since = pouredAt(spot, ink), full = smoothstep(0.0, 0.12, since);
  if (uChange < 0.999) full = 1.0;
  float heat = texture(uHeat, vAt).r;
  // Black marble, polished, with veins of gold, in the light of a fire.
  vec2 e = vec2(0.02, 0.0);
  float s = stoneAt(u * 0.45); vec2 rough = vec2(stoneAt(u * 0.45 + e.xy) - s, stoneAt(u * 0.45 + e.yx) - s) / 0.02;
  float wall = smoothstep(-0.034, 0.012, depth);
  float cut = wall * (1.0 - smoothstep(0.012, 0.03, depth));
  // A chiselled edge that goes down to the groove, and a fine line around it.
  vec3 facing = normalize(vec3(-rough * 0.035 - deeper * cut * 1.4, 1.0)), sun = normalize(vec3(-0.55, -0.62, 0.55));
  float lamp = exp(-length((at - vec2(0.33, 0.25)) * vec2(ratio * 0.72, 1.0)) * 1.5);
  vec3 rock = mix(vec3(0.008, 0.009, 0.011), vec3(0.03, 0.032, 0.036), smoothstep(0.3, 0.95, s)) * (0.14 + 1.6 * max(0.0, dot(facing, sun))) * (0.35 + 1.5 * lamp);
  rock *= 1.0 - 0.72 * smoothstep(-0.005, 0.03, depth);
  vec2 bent = u * 0.8 + 0.7 * vec2(fbm3(u * 1.1), fbm3(u * 1.1 + 5.0));
  float wide = abs(fbm(bent + 9.0) - 0.5), thin = abs(fbm(bent * 2.1 + 2.0) - 0.5), some = smoothstep(0.35, 0.65, noise(u * 1.3 + 4.0));
  float vein = smoothstep(0.007, 0.001, wide) * (0.2 + 0.6 * some) + 0.5 * smoothstep(0.007, 0.001, thin) * some, milk = near(wide, 0.05);
  float spark = 0.55 + 0.9 * pow(noise(u * 40.0), 3.0) + 0.7 * near(dot(u, vec2(0.8, 0.6)) - mod(uTime * 0.5, 9.0) + 1.0, 0.16);
  rock += vec3(0.02, 0.021, 0.023) * milk * (0.3 + lamp) + vec3(0.62, 0.38, 0.11) * vein * spark * (0.2 + 0.85 * lamp) * (1.0 - wall);
  // The lamp of the shop, mirrored in it.
  rock += vec3(0.5, 0.36, 0.22) * near(at.x + 0.35 * at.y - 0.3, 0.055) * 0.12 * (1.0 - wall);
  // Fire from below on the right.
  rock += vec3(1.0, 0.34, 0.07) * exp(-length((at - vec2(0.98, 1.04)) * vec2(ratio, 1.0)) * 2.4) * (0.35 + 0.5 * max(0.0, dot(facing, normalize(vec3(0.6, 0.6, 0.5))))) * (0.72 + 0.08 * sin(uTime * 6.0) + 0.06 * sin(uTime * 9.7));
  vec3 light = rock;
  float inside = sharp((depth - 0.004) * uFont) * full;
  // The gold swells above the groove, and ripples while it is hot.
  float melt = smoothstep(0.25, 0.8, heat);
  float round = clamp((depth - 0.004) / 0.052, 0.0, 1.0);
  vec2 swell = -deeper * (1.0 - round) * (1.35 - 0.35 * melt);
  float w = 0.0; vec2 ripple = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    float far = length(spot - uTaps[i].xy) / uFont, age = uTaps[i].z, ring = near(far - age * 0.75, 0.09) * exp(-age * 1.3);
    ripple += (spot - uTaps[i].xy) / (far * uFont + 1.0) * cos((far - age * 0.75) * 48.0) * ring * 0.9;
  }
  vec2 flowing = vec2(fbm3(u * 6.0 + uTime * 0.5) - fbm3(u * 6.0 + uTime * 0.5 + vec2(0.1, 0.0)), fbm3(u * 6.0 + uTime * 0.5) - fbm3(u * 6.0 + uTime * 0.5 + vec2(0.0, 0.1)));
  vec2 set = vec2(fbm3(u * 9.0) - fbm3(u * 9.0 + vec2(0.06, 0.0)), fbm3(u * 9.0) - fbm3(u * 9.0 + vec2(0.0, 0.06)));
  swell += set * 0.8 + flowing * melt * 3.2 + ripple;
  vec3 top = normalize(vec3(swell, 1.0)), eye = normalize(vec3((at - 0.5) * vec2(0.7, 0.5), -1.0)), back = reflect(eye, top);
  vec3 mirror = shop(vec3(back.x, -back.y, back.z));
  float edge = pow(1.0 - max(0.0, top.z), 3.0);
  vec3 gold = mirror * mix(vec3(1.0, 0.69, 0.24), vec3(1.0, 0.9, 0.62), edge) * 1.5;
  gold *= 0.72 + 0.5 * round; gold += vec3(0.13, 0.055, 0.008) * (0.5 + 0.9 * round);
  gold += vec3(1.0, 0.86, 0.5) * pow(max(0.0, dot(top, normalize(vec3(-0.4, -0.55, 0.75)))), 60.0) * 2.0;
  // Hot gold shines by itself: red, orange, then almost white.
  float hot = clamp(heat - 0.12, 0.0, 1.3), crust = smoothstep(0.35, 0.7, fbm3(u * 11.0 + uTime * 0.08) + (heat - 0.5) * 0.9);
  vec3 glow = vec3(3.2, 0.62, 0.05) * smoothstep(0.0, 0.5, hot) + vec3(1.6, 1.5, 0.25) * smoothstep(0.35, 0.9, hot) + vec3(0.6, 1.2, 1.3) * smoothstep(0.8, 1.2, hot);
  gold = mix(gold, glow * (0.3 + 0.7 * crust), smoothstep(0.05, 0.6, hot) * 0.9);
  light += vec3(1.0, 0.3, 0.05) * texture(uHeat, vAt).r * smoothstep(-0.07, 0.0, depth) * 0.5 * full;
  light = mix(light, gold, inside);
  // The stream from the crucible.
  if (uStream.z > 0.0 && spot.y < uStream.y) {
    float up = (uStream.y - spot.y) / uFont, x = (spot.x - uStream.x) / uFont + 0.01 * sin(up * 9.0 - uTime * 8.0), wide = 0.013 + 0.012 * min(up, 1.0);
    light = mix(light, vec3(3.4, 1.9, 0.5) * (0.7 + 0.5 * noise(vec2(x * 90.0, up * 5.0 + uTime * 9.0))), smoothstep(wide, wide * 0.6, abs(x)) * uStream.z);
  }
  colour = vec4(light, 1.0);
}`;
