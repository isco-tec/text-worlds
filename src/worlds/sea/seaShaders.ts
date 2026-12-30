import { COVER, GRAIN, INK } from '../shared/glsl.js';

/** Light that small living things leave in the water where it was moved. It fades slowly. */
export const WAKE_FRAGMENT = `${COVER}
uniform sampler2D uWake;
uniform float uSeconds;
void main() {
  vec2 spot = spotAt(), px = 1.6 / uScreen;
  float around = texture(uWake, vAt + vec2(px.x, 0)).r + texture(uWake, vAt - vec2(px.x, 0)).r + texture(uWake, vAt + vec2(0, px.y)).r + texture(uWake, vAt - vec2(0, px.y)).r;
  float light = mix(texture(uWake, vAt).r, around * 0.25, 0.16) * exp(-uSeconds * 0.85);
  float speed = min(1.0, length(uSwipe) / 420.0);
  float brush = near(length((spot - uHand.xy) * vec2(1.0, 1.5)), uFont * 0.085) * uHand.z;
  light = max(light, brush * (0.12 + 1.1 * speed));
  for (int i = 0; i < 4; i++)
    light = max(light, near(length((spot - uTaps[i].xy) * vec2(1.0, 1.6)), uFont * 0.12) * step(uTaps[i].z, 0.12) * 1.5);
  colour = vec4(light, 0.0, 0.0, 1.0);
}`;

export const SEA_FRAGMENT = `${COVER}${INK}${GRAIN}
uniform sampler2D uWake;
const float HORIZON = 0.2;
const vec3 GLOW = vec3(0.05, 0.62, 1.0);
/** Rolling water. Crests are sharper than the hollows between them. */
float swell(vec2 at) {
  float sum = 0.0;
  sum += 0.5 * pow(max(1e-6, 0.5 + 0.5 * sin(at.y * 1.15 + at.x * 0.16 + uTime * 0.72 + 0.9 * noise(at * 0.35))), 2.6);
  sum += 0.27 * pow(max(1e-6, 0.5 + 0.5 * sin(at.y * 2.4 - at.x * 0.7 + uTime * 1.05 + 1.4 * noise(at * 0.6 + 3.0))), 2.2);
  sum += 0.13 * (0.5 + 0.5 * sin(at.y * 4.6 + at.x * 2.3 + uTime * 1.6 + 2.0 * noise(at * 1.1)));
  sum += 0.1 * noise(at * vec2(3.5, 6.0) + vec2(uTime * 0.35, uTime * 0.8));
  sum += 0.045 * noise(at * vec2(9.0, 16.0) + vec2(-uTime * 0.6, uTime * 1.3));
  return sum;
}
vec3 night(vec2 at) {
  float up = (HORIZON - at.y) / HORIZON;
  vec3 sky = mix(vec3(0.03, 0.075, 0.13), vec3(0.004, 0.008, 0.026), smoothstep(-0.1, 1.0, up));
  float side = (at.x - 0.72) * uScreen.x / uScreen.y;
  float milky = near((at.y - 0.02) * 2.2 + side * 0.42 + 0.1, 0.17) * fbm3(vec2(side * 6.0, at.y * 16.0) + 4.0);
  sky += vec3(0.055, 0.065, 0.12) * milky * 1.6;
  return sky;
}
vec3 stars(vec2 spot) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    float cell = 7.0 + float(i) * 9.0;
    vec2 id = floor(spot / cell), f = fract(spot / cell);
    float seed = chance(id + float(i) * 91.0);
    if (seed < 0.955 - float(i) * 0.02) continue;
    float twinkle = 0.65 + 0.35 * sin(uTime * (1.0 + 3.0 * chance(id + 5.0)) + seed * 900.0);
    sum += mix(vec3(1.0, 0.86, 0.7), vec3(0.7, 0.85, 1.0), chance(id + 9.0)) * near(length((f - 0.2 - 0.6 * chance2(id)) * cell), 0.65 + 0.35 * float(i)) * twinkle * 0.8;
  }
  return sum;
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen;
  float ratio = uScreen.x / uScreen.y;
  vec2 moon = vec2(0.72, 0.075);
  float toMoon = length((at - moon) * vec2(ratio, 1.0));
  vec3 moonlight = vec3(0.85, 0.92, 1.0);
  if (at.y < HORIZON) {
    vec3 sky = night(at) + stars(spot);
    float disc = smoothstep(0.024, 0.0225, toMoon);
    sky = mix(sky, moonlight * (0.95 - 0.28 * fbm3((at - moon) * 90.0)) * 1.5, disc);
    sky += moonlight * (0.12 * exp(-toMoon * 16.0) + 0.05 * exp(-toMoon * 4.0));
    float land = HORIZON - 0.012 - 0.03 * fbm3(vec2(at.x * ratio * 3.0, 1.0)) * smoothstep(0.55, 0.05, at.x);
    sky *= mix(1.0, 0.16, smoothstep(land - 0.001, land + 0.001, at.y));
    colour = vec4(grain(film(sky)), 1.0);
    return;
  }
  float down = (at.y - HORIZON) / (1.0 - HORIZON), away = 1.0 / (down * 0.9 + 0.045);
  vec2 water = vec2((at.x - 0.5) * ratio * away * 1.5, away * 2.1);
  // Everything is worked out in the water's own plane, so waves grow as they come near.
  float e = 0.02 + 0.012 * away * 0.4;
  float here = swell(water);
  vec2 lean = vec2(swell(water + vec2(e, 0)) - here, swell(water + vec2(0, e)) - here) / e;
  float calm = 1.0 / (1.0 + away * 0.13);
  vec3 facing = normalize(vec3(-lean.x * 0.55 * calm, 1.0, lean.y * 0.55 * calm));
  vec3 look = normalize(vec3((at.x - 0.5) * ratio, -0.12 - down * 0.62, 1.0));
  vec3 back = reflect(look, facing);
  float grazing = pow(1.0 - clamp(dot(-look, facing), 0.0, 1.0), 4.0);
  vec3 deep = mix(vec3(0.002, 0.016, 0.03), vec3(0.004, 0.045, 0.066), here);
  vec3 picture = deep + vec3(0.03, 0.07, 0.125) * grazing * (0.7 + back.y);
  // The moon's path.
  float path = near((at.x - moon.x + lean.x * 0.05) * ratio, 0.045 + 0.11 * down);
  float glitter = pow(clamp(0.55 + lean.y * 0.5 + 0.4 * (noise(water * vec2(8.0, 14.0) + uTime * 1.4) - 0.5), 0.0, 1.0), 9.0);
  picture += moonlight * path * (glitter * 1.6 + 0.035) * (1.0 - 0.55 * down);

  // The words ride on the waves.
  vec2 ride = spot + vec2(lean.x, lean.y * 0.8) * uFont * 0.021 * (0.4 + down);
  float depth = words(ride);
  vec4 ink = inkAt(ride);
  float front = 0.5 + 0.5 * sin(water.y * 1.15 + water.x * 0.16 + uTime * 0.72);
  float come = smoothstep(0.0, 1.0, (uAge - 0.5 - ink.b * 1.2 - 0.9 * noise(spot / uFont * 3.0)) / 1.5);
  float living = noise(spot / uFont * vec2(16.0, 24.0) + vec2(uTime * 0.25, uTime * 0.5));
  float inside = smoothstep(-uFont * 0.006, uFont * 0.02, depth) * come;
  float halo = exp(min(depth, 0.0) / (uFont * 0.07)) * come;
  float swellLight = 0.55 + 0.45 * front + 0.5 * (here - 0.4);

  float wake = texture(uWake, uvOf(ride)).r;
  float ringLight = 0.0;
  for (int i = 0; i < 4; i++) {
    float age = uTaps[i].z, far = length((ride - uTaps[i].xy) * vec2(1.0, 1.7)) / uFont;
    float ringAt = age * 1.15;
    ringLight += (near(far - ringAt, 0.045 + age * 0.03) + 0.45 * near(far - ringAt * 0.72, 0.04 + age * 0.03)) * exp(-age * 0.85);
  }
  float crest = smoothstep(0.5, 0.88, here) * smoothstep(0.0, 0.12, down);
  // Foam is fine lace, whether it is near or far.
  vec2 lacing = water * vec2(7.0, 12.0) + 1.6 * vec2(noise(water * 6.0 + uTime * 0.3), noise(water * 6.0 + 5.0)) + vec2(0.0, uTime * 0.5);
  float foam = pow(1.0 - abs(2.0 * fbm(lacing) - 1.0), 7.0) * (0.35 + 0.9 * noise(lacing * 3.1));
  float light = crest * foam * (0.3 + 0.9 * near(fract(water.y * 0.13 + uTime * 0.045) - 0.5, 0.09)) * 0.85;
  light += wake * (0.5 + 0.9 * living) + ringLight * (0.5 + living);
  // Inside the letters the light drifts in threads, brighter where more of it lives.
  vec2 drift = spot / uFont * vec2(7.0, 11.0) + vec2(uTime * 0.12, uTime * 0.2);
  float threads = pow(1.0 - abs(2.0 * fbm(drift + 1.4 * vec2(noise(drift * 0.8 + 3.0), noise(drift * 0.8 + 8.0))) - 1.0), 3.0);
  float inWords = inside * (0.2 + 0.3 * living + 1.05 * threads) * swellLight + halo * 0.16;
  // Single sparks of life, everywhere the light is.
  vec2 bit = spot / (uFont * 0.0125), id = floor(bit);
  float seed = chance(id), blink = pow(0.5 + 0.5 * sin(uTime * (1.5 + 4.0 * seed) + seed * 70.0), 6.0);
  float spark = step(0.8, seed) * near(length(fract(bit) - 0.25 - 0.5 * chance2(id + 3.0)), 0.21) * blink;
  float around = light + inWords + 0.012;
  picture += GLOW * (light * 0.8 + inWords * 1.05) + vec3(0.32, 0.85, 1.0) * (pow(max(1e-6, inWords), 2.6) * 0.5 + light * light * 0.32);
  picture += vec3(0.6, 0.95, 1.0) * spark * (around * 2.6 + 0.012);
  colour = vec4(picture, 1.0);
}`;
