import { COVER, GRAIN, INK } from '../shared/glsl.js';

export const PARTY_FRAGMENT = `${COVER}${INK}${GRAIN}
uniform vec4 uPops[4]; // the letter that popped, seconds since then
/** The room, as it shows in the foil. */
vec3 room(vec3 d) {
  float up = d.y;
  vec3 light = mix(vec3(0.62, 0.42, 0.47), vec3(1.0, 0.86, 0.8), smoothstep(-0.8, 0.9, up));
  light = mix(light, vec3(0.2, 0.09, 0.14), smoothstep(-0.05, -0.5, up) * 0.75);
  // Two tall windows, a lamp, and people far away.
  float window = smoothstep(0.17, 0.13, abs(abs(d.x + 0.12) - 0.36)) * smoothstep(0.05, 0.14, up) * smoothstep(0.92, 0.8, up);
  window *= 0.35 + 0.65 * smoothstep(0.012, 0.03, abs(up - 0.46));
  light += vec3(1.9, 1.85, 1.8) * window;
  light += vec3(2.2, 1.7, 1.2) * near(length(vec2(d.x - 0.72, up - 0.42)), 0.12);
  float folk = smoothstep(0.03, -0.03, up + 0.12 - 0.13 * noise(vec2(d.x * 7.0, 1.0)));
  return light * (1.0 - 0.32 * folk);
}
vec3 foil(float letter) {
  float n = mod(letter, 6.0);
  return n < 0.5 ? vec3(1.0, 0.45, 0.55) : n < 1.5 ? vec3(1.0, 0.77, 0.36) : n < 2.5 ? vec3(0.42, 0.78, 0.93)
    : n < 3.5 ? vec3(0.76, 0.58, 0.98) : n < 4.5 ? vec3(0.52, 0.88, 0.66) : vec3(1.0, 0.6, 0.34);
}
/** How full of air a letter is: 0 is flat, 1 is tight. */
float airOf(float letter) {
  float air = smoothstep(0.0, 1.0, (uAge - 0.35 - letter * 0.26) / 1.1);
  for (int i = 0; i < 4; i++)
    if (abs(uPops[i].x - letter) < 0.5) air = min(air, uPops[i].y < 0.7 ? -1.0 : smoothstep(0.0, 1.0, (uPops[i].y - 0.7) / 1.2));
  return air;
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen;
  float ratio = uScreen.x / uScreen.y, px = 1.0 / uRatio;
  vec2 p = vec2((at.x - 0.5) * ratio, at.y);
  // A painted wall in soft light from the left, with paper confetti on it.
  vec3 wall = mix(vec3(0.99, 0.87, 0.83), vec3(0.93, 0.74, 0.76), smoothstep(-0.7, 0.9, p.x * 0.6 + at.y));
  wall *= 0.985 + 0.03 * fbm3(spot / 90.0);
  wall += 0.05 * smoothstep(0.02, 0.0, abs(fract(p.x * 0.55 - at.y * 0.5 + 0.1) - 0.3) - 0.2);
  for (int i = 0; i < 2; i++) {
    vec2 grid = p * (7.0 + 4.0 * float(i)) + float(i) * 5.3, id = floor(grid);
    vec2 dot1 = fract(grid) - 0.25 - 0.5 * chance2(id);
    float kind = chance(id + 9.0);
    vec3 paper = mix(vec3(1.0, 0.75, 0.3), kind < 0.5 ? vec3(0.95, 0.42, 0.5) : vec3(0.5, 0.78, 0.86), step(0.33, fract(kind * 7.0)));
    wall = mix(wall, paper, smoothstep(0.075, 0.066, length(dot1)) * step(0.62, chance(id)) * 0.5);
  }
  // Paper flags on a string.
  float x = p.x / ratio * 2.0, hang = 0.055 + 0.075 * (1.0 - x * x) + 0.004 * sin(uTime + x * 3.0);
  float flags = p.x * 8.2, id = floor(flags), in1 = fract(flags) - 0.5;
  float down = (at.y - hang) / 0.095;
  float flag = smoothstep(0.0, 0.03, 0.46 * (1.0 - down) - abs(in1)) * step(0.0, down);
  float flagShadow = smoothstep(0.0, 0.25, 0.5 * (1.05 - (down - 0.12)) - abs(in1 - 0.07)) * step(0.06, down);
  wall *= 1.0 - 0.13 * flagShadow * (1.0 - flag);
  wall = mix(wall, foil(mod(id + 60.0, 6.0)) * (0.93 + 0.12 * in1) * (0.86 + 0.2 * down), flag);
  wall = mix(wall, vec3(0.75, 0.55, 0.5), smoothstep(0.0018, 0.0008, abs(at.y - hang)));

  vec4 ink = inkAt(spot);
  float letter = floor(ink.g + 0.5), air = airOf(letter);
  // The balloon hangs in front of the wall, so its shadow falls to the right of it.
  vec2 off = vec2(0.055, 0.075) * uFont;
  vec4 shadeInk = inkAt(spot - off);
  float shadeAir = max(0.0, airOf(floor(shadeInk.g + 0.5)));
  float shade = smoothstep(-uFont * 0.05, uFont * 0.035, words(spot - off)) * shadeAir;
  wall *= 1.0 - vec3(0.26, 0.34, 0.31) * shade;
  if (air < 0.0) { colour = vec4(grain(wall), 1.0); return; }

  vec2 sway = vec2(0.0);
  float depth = words(spot) / uFont + 0.002, tight = air;
  float edgeNoise = (1.0 - tight) * 0.012 * (noise(spot / uFont * 22.0) - 0.7);
  depth += edgeNoise - 0.016 * (1.0 - tight);
  float solid = clamp(depth * uFont * uRatio + 0.5, 0.0, 1.0);
  if (solid <= 0.0) { colour = vec4(grain(wall), 1.0); return; }
  // Round like a tube, with a flat seam around it.
  float seam = 0.0085, body = max(0.0, depth - seam);
  float high = clamp(ink.a / uFont / 0.075, 0.0, 1.0);
  vec2 deeper = inward(spot, uFont * 0.012);
  float tube = clamp(body / 0.062, 0.0, 1.0);
  float slope = (1.0 - tube) / sqrt(max(0.06, 1.0 - (1.0 - tube) * (1.0 - tube)));
  vec2 lean = -deeper * min(slope, 2.6) * (0.35 + 0.65 * tight);
  // Creases run in from the seam, and more of them where there's less air.
  vec2 across = vec2(-deeper.y, deeper.x);
  float along = dot(spot / uFont, across) * 46.0 + 5.0 * noise(spot / uFont * 7.0);
  float crease = sin(along) * 0.6 + sin(along * 2.3 + 1.0) * 0.4;
  float deep = exp(-body * 48.0) * (0.55 + 0.45 * noise(spot / uFont * 13.0)) + (1.0 - tight) * 0.9;
  lean += across * crease * deep * 0.75;
  lean += (1.0 - tight) * 1.4 * (vec2(noise(spot / uFont * 17.0), noise(spot / uFont * 17.0 + 5.0)) - 0.5);
  vec3 facing = normalize(vec3(lean, 1.0));
  vec3 eye = normalize(vec3((at - 0.5) * vec2(0.5, 0.4), -1.0)), back = reflect(eye, facing);
  vec3 tint = foil(letter);
  vec3 mirror = room(vec3(back.x + 0.05 * sin(uTime * 0.5 + letter), -back.y, back.z));
  vec3 picture = tint * mirror * (0.6 + 0.4 * tint);
  float rim = pow(1.0 - facing.z, 2.0);
  picture = mix(picture, mirror, 0.16 + 0.35 * rim);
  picture += vec3(1.0, 0.97, 0.92) * (smoothstep(0.955, 0.995, dot(facing, normalize(vec3(-0.42, -0.5, 0.78)))) * 1.1);
  picture *= 0.72 + 0.28 * smoothstep(0.0, 0.03, body);
  if (depth < seam) picture = tint * (0.62 + 0.35 * step(0.5, fract(along * 0.9))) * mirror * 0.85;
  picture *= mix(vec3(1.0), vec3(0.8, 0.66, 0.72), smoothstep(-0.1, 0.8, facing.y) * 0.7);
  picture = mix(wall, film(picture * 1.3), solid);
  colour = vec4(grain(picture), 1.0);
}`;

/** Curled ribbon that hangs from a balloon. */
export const RIBBON_FRAGMENT = `#version 300 es
precision highp float;
in float vAcross, vAlong;
in vec2 vSpot;
flat in vec2 vKind; // which letter, how much we see its front
out vec4 colour;
void main() {
  float n = mod(vKind.x, 6.0);
  vec3 tint = n < 0.5 ? vec3(0.95, 0.36, 0.48) : n < 1.5 ? vec3(0.95, 0.68, 0.24) : n < 2.5 ? vec3(0.3, 0.68, 0.86)
    : n < 3.5 ? vec3(0.66, 0.46, 0.93) : n < 4.5 ? vec3(0.38, 0.78, 0.55) : vec3(0.96, 0.5, 0.24);
  float solid = smoothstep(1.0, 0.7, abs(vAcross));
  float shine = 0.62 + 0.45 * vKind.y + 0.5 * pow(max(0.0, vKind.y), 6.0);
  colour = vec4(tint * shine * solid, solid);
}`;

export const SCRAP_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
void main() {
  float n = floor(vKind.x * 6.0);
  vec3 tint = n < 0.5 ? vec3(1.0, 0.45, 0.55) : n < 1.5 ? vec3(1.0, 0.77, 0.36) : n < 2.5 ? vec3(0.42, 0.78, 0.93)
    : n < 3.5 ? vec3(0.76, 0.58, 0.98) : n < 4.5 ? vec3(0.52, 0.88, 0.66) : vec3(1.0, 0.6, 0.34);
  float solid = smoothstep(1.0, 0.85, abs(vAt.x) + 0.35 * abs(vAt.y * vAt.x)) * smoothstep(1.0, 0.8, abs(vAt.y));
  float shine = 0.45 + 0.55 * abs(sin(vKind.y)) + 0.9 * pow(abs(sin(vKind.y + 0.6)), 14.0);
  colour = vec4(tint * shine * solid, solid) * vKind.z;
}`;
