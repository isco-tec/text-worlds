import { COVER, CROWD, GRAIN } from '../shared/glsl.js';

/** Where the lake starts, in parts of the screen from the top. */
export const SHORE = 0.76;

/** Mountains and a night sky, and all of it again in the lake. */
export const LAKE_FRAGMENT = `${COVER}${GRAIN}
uniform sampler2D uLights, uGlow0, uGlow1, uGlow2;
const float SHORE = ${SHORE.toFixed(2)};
float ridge(float x, float tall, float rough, float seed) {
  float sum = 0.0, part = 0.5, p = x * rough;
  for (int i = 0; i < 6; i++) { sum += part * (1.0 - abs(2.0 * noise(vec2(p, seed)) - 1.0)); p = p * 2.07 + 5.1; part *= 0.48; }
  return SHORE - tall * sum;
}
vec3 land(vec2 at) {
  float ratio = uScreen.x / uScreen.y, x = at.x * ratio;
  float up = clamp((SHORE - at.y) / SHORE, 0.0, 1.0);
  vec3 sky = mix(vec3(0.17, 0.15, 0.32), vec3(0.075, 0.1, 0.27), smoothstep(0.0, 0.35, up));
  sky = mix(sky, vec3(0.012, 0.022, 0.09), smoothstep(0.25, 1.0, up));
  sky += vec3(0.32, 0.12, 0.16) * exp(-up * 7.0) * 0.55;
  float milky = near((at.y - 0.3) * 1.3 + (at.x - 0.42) * 0.9, 0.15);
  sky += vec3(0.1, 0.095, 0.2) * milky * fbm3(vec2(x * 4.0, at.y * 4.0)) * 0.9;
  for (int i = 0; i < 2; i++) {
    vec2 grid = at * uScreen / (6.0 + 8.0 * float(i)), id = floor(grid);
    float seed = chance(id + float(i) * 31.0);
    float bright = step(0.965 - 0.03 * milky, seed) * (0.6 + 0.4 * sin(uTime * (0.8 + 2.0 * chance(id + 2.0)) + seed * 600.0));
    sky += vec3(0.75, 0.82, 1.0) * bright * near(length(fract(grid) - 0.3 - 0.4 * chance2(id)), 0.13) * 0.8 * smoothstep(0.05, 0.4, up);
  }
  for (int i = 0; i < 3; i++) {
    float n = float(i), top = ridge(x + n * 7.0, 0.42 - 0.13 * n, 0.85 + 0.55 * n, 3.0 + n * 4.0);
    float body = smoothstep(top - 0.0012, top + 0.0012, at.y);
    float high = clamp((at.y - top) / 0.18, 0.0, 1.0);
    vec3 rock = mix(vec3(0.075, 0.085, 0.2), vec3(0.018, 0.024, 0.06), n / 2.0);
    // Snow on the far ones, and haze at their feet.
    float snow = (1.0 - n * 0.5) * smoothstep(0.28, 0.0, high) * smoothstep(0.42, 0.62, noise(vec2(x * 26.0 + at.y * 30.0, at.y * 60.0)) + 0.25 * (1.0 - high));
    rock = mix(rock, vec3(0.27, 0.31, 0.5), snow * 0.55);
    rock = mix(rock, vec3(0.14, 0.12, 0.26), smoothstep(SHORE - 0.14, SHORE, at.y) * (0.75 - 0.3 * n));
    sky = mix(sky, rock, body);
  }
  return sky;
}
void main() {
  vec2 at = spotAt() / uScreen;
  vec3 picture;
  if (at.y < SHORE) {
    picture = land(at) + texture(uLights, vAt).rgb;
    picture += texture(uGlow0, vAt).rgb * 0.5 + texture(uGlow1, vAt).rgb * 0.55 + texture(uGlow2, vAt).rgb * 0.75;
  } else {
    float down = (at.y - SHORE) / (1.0 - SHORE), away = 1.0 / (down + 0.07);
    vec2 water = vec2((at.x - 0.5) * away * 5.0 * uScreen.x / uScreen.y, away * 7.0);
    float a = noise(water * vec2(0.5, 1.4) + vec2(0.0, uTime * 0.7)), b = noise(water * vec2(1.4, 3.1) + vec2(uTime * 0.2, uTime * 1.1));
    vec2 push = (vec2(a, b) + vec2(b, a) * 0.5 - 0.75) * vec2(0.006, 0.05) * (0.22 + down);
    for (int i = 0; i < 4; i++) {
      vec2 d = (at - uTaps[i].xy / uScreen) * vec2(uScreen.x / uScreen.y, 2.8);
      float far = length(d), age = uTaps[i].z;
      if (uTaps[i].y / uScreen.y > SHORE) push += d / (far + 0.01) * sin((far - age * 0.22) * 90.0) * near(far - age * 0.22, 0.05) * exp(-age * 1.2) * 0.02;
    }
    vec2 mirror = vec2(at.x, SHORE - (at.y - SHORE) * 2.6) + push;
    mirror.y = clamp(mirror.y, 0.002, SHORE - 0.002);
    vec2 uv = vec2(mirror.x, 1.0 - mirror.y);
    vec3 lights = texture(uLights, uv).rgb * 0.7;
    for (int i = 1; i <= 3; i++) lights += texture(uGlow0, uv + vec2(0.0, float(i) * 0.02)).rgb * 0.35;
    lights += texture(uGlow1, uv).rgb * 0.6 + texture(uGlow2, uv).rgb * 0.7;
    picture = land(mirror) * vec3(0.5, 0.56, 0.7) + lights * vec3(0.95, 0.75, 0.62);
    picture += vec3(0.05, 0.05, 0.09) * smoothstep(0.62, 0.85, b) * 0.35;
    picture *= 1.0 - 0.45 * down;
    picture = mix(picture, vec3(0.13, 0.1, 0.17), exp(-down * 26.0) * 0.6);
  }
  colour = vec4(grain(film(picture * 1.15)), 1.0);
}`;

/** A paper lantern, lit from below by its flame. */
export const LANTERN_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, swing
layout(location=1) in vec4 aKind; // seed, light, 0, 0
out vec2 vAt;
flat out vec2 vKind;
void main() {
  vec2 at = corner() * vec2(1.0, 1.3);
  float c = cos(aSpot.w), s = sin(aSpot.w);
  gl_Position = place(aSpot.xy + mat2(c, s, -s, c) * (at * aSpot.z));
  vAt = at;
  vKind = aKind.xy;
}`;

export const LANTERN_FRAGMENT = `#version 300 es
precision highp float;
uniform float uTime;
in vec2 vAt;
flat in vec2 vKind;
out vec4 colour;
void main() {
  float up = -vAt.y, seed = vKind.x;
  // Narrow at the open bottom, wide and round at the top.
  float wide = mix(0.52, 0.86, smoothstep(-1.05, 0.55, up)) * sqrt(clamp((1.12 - up) / 0.5, 0.0, 1.0));
  float soft = 0.09, solid = smoothstep(0.0, soft, wide - abs(vAt.x)) * smoothstep(-1.12, -1.0, up);
  float round = sqrt(max(0.0, 1.0 - pow(vAt.x / max(wide, 0.01), 2.0)));
  float flick = 0.92 + 0.08 * sin(uTime * (6.0 + seed * 5.0) + seed * 50.0);
  float warm = exp(-(up + 1.0) * 1.15) * 1.5 + 0.34;
  float ribs = 0.86 + 0.14 * smoothstep(0.0, 0.35, abs(fract(vAt.x / max(wide, 0.01) * 1.6 + 0.5) - 0.5));
  vec3 paper = mix(vec3(1.0, 0.3, 0.05), vec3(1.0, 0.62, 0.2), clamp(warm * 0.75, 0.0, 1.0)) * warm * (0.5 + 0.5 * round) * ribs;
  vec3 flame = vec3(2.1, 1.35, 0.55) * exp(-dot(vAt - vec2(0.0, 0.78), vAt - vec2(0.0, 0.78)) * 13.0);
  float ring = smoothstep(0.07, 0.0, abs(up + 1.03)) * step(abs(vAt.x), wide) * 0.5;
  vec3 light = (paper + flame) * flick * vKind.y * mix(vec3(1.0), vec3(1.12, 0.82, 0.72), step(0.72, seed));
  colour = vec4(light * solid * (1.0 - ring), solid);
}`;
