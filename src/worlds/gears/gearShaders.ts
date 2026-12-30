import { COVER, CROWD, GRAIN, INK } from '../shared/glsl.js';

/** The wall of an old machine: riveted plates, pipes, a warm lamp, and letters cut into it. */
export const MACHINE_FRAGMENT = `${COVER}${INK}${GRAIN}
uniform float uTurned, uSpeed;
float gearAt(vec2 p, float size, float teeth, float a, out float high) {
  float far = length(p), way = atan(p.y, p.x) - a;
  float edge = size + size * 3.0 / teeth * clamp(cos(way * teeth) * 1.7, -0.5, 0.5) * 1.3;
  float hole = max(size * 0.62 - far, far - size * 0.2) , spoke = abs(sin(way * 2.5)) * far - size * 0.085;
  float cut = min(min(size * 0.76 - far, far - size * 0.27), spoke);
  high = min(edge - far, -cut);
  return min(edge - far, -cut);
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen;
  float ratio = uScreen.x / uScreen.y, small = min(uScreen.x, uScreen.y);
  float lamp = exp(-length((at - vec2(0.3, 0.12)) * vec2(ratio * 0.62, 0.95)) * 1.45);
  vec2 p = spot / small;
  // Iron plates with rivets and rust.
  vec2 plate = p * vec2(2.1, 2.6) + vec2(0.13, 0.32); plate.x += 0.5 * mod(floor(plate.y), 2.0);
  vec2 id = floor(plate), f = fract(plate);
  float seam = min(min(f.x, 1.0 - f.x) / 2.1, min(f.y, 1.0 - f.y) / 2.6), rust = fbm(p * 7.0 + id);
  vec3 iron = mix(vec3(0.075, 0.07, 0.07), vec3(0.13, 0.115, 0.105), chance(id)) * (0.75 + 0.5 * noise(p * vec2(160.0, 14.0)));
  iron = mix(iron, vec3(0.13, 0.06, 0.03), smoothstep(0.5, 0.75, rust) * 0.6);
  iron *= 0.45 + 0.55 * smoothstep(0.0, 0.006, seam);
  vec2 r = vec2(min(f.x, 1.0 - f.x) / 2.1, min(f.y, 1.0 - f.y) / 2.6);
  vec2 along = vec2(fract(f.x * 5.0) - 0.5, fract(f.y * 4.0) - 0.5) / vec2(5.0 * 2.1, 4.0 * 2.6);
  float rivet = min(length(vec2(r.x - 0.018, along.y)), length(vec2(along.x, r.y - 0.018)));
  iron = mix(iron, vec3(0.15, 0.13, 0.115) * (1.0 + 1.6 * smoothstep(0.002, -0.004, along.y + along.x)), smoothstep(0.0072, 0.0058, rivet));
  iron *= 1.0 - 0.5 * smoothstep(0.011, 0.007, rivet) * smoothstep(0.0058, 0.0072, rivet);
  vec3 picture = iron * (0.16 + 1.15 * lamp) * vec3(1.12, 0.98, 0.8);
  // Big slow wheels behind it, seen through round holes.
  for (int i = 0; i < 4; i++) {
    float n = float(i);
    vec2 middle = i == 0 ? vec2(0.07, 0.9) : i == 1 ? vec2(0.94, 0.14) : i == 2 ? vec2(0.86, 0.94) : vec2(0.12, 0.07);
    float size = small * (i < 2 ? 0.25 : 0.18); vec2 d = spot - middle * uScreen;
    float far = length(d) / size, high;
    if (far > 1.35) continue;
    float g = gearAt(d, size * 0.92, 26.0 - 6.0 * step(1.5, n), uTurned * (i == 0 || i == 3 ? 0.16 : -0.16), high) / size;
    vec3 back = vec3(0.012, 0.01, 0.01);
    vec3 brass = mix(vec3(0.22, 0.12, 0.035), vec3(0.5, 0.31, 0.11), 0.5 + 0.5 * sin(atan(d.y, d.x) * 2.0 + 0.9)) * (0.5 + 0.5 * smoothstep(0.0, 0.025, g)) * (0.85 + 0.2 * noise(vec2(far * 90.0, 1.0)));
    back = mix(back, brass * (0.25 + 1.25 * lamp + 0.16), smoothstep(0.0, 0.01, g));
    float rim = smoothstep(1.13, 1.15, far) * smoothstep(1.27, 1.25, far), bolt = length(vec2((fract(atan(d.y, d.x) / 6.283 * 12.0) - 0.5) * 6.283 / 12.0 * 1.2, far - 1.2));
    picture = mix(picture, back * (0.55 + 0.45 * smoothstep(1.14, 0.95, far)), smoothstep(1.14, 1.13, far));
    vec3 ring = vec3(0.42, 0.25, 0.09) * (0.45 + 1.3 * lamp) * (0.7 + 0.5 * sin(atan(d.y, d.x) + 2.4)) * (0.75 + 0.6 * smoothstep(0.03, 0.02, bolt));
    picture = mix(picture, ring, rim);
  }
  // Copper pipes above and below.
  for (int i = 0; i < 2; i++) {
    float y = i == 0 ? 0.045 : 0.965, wide = 0.021, d = (at.y - y) / wide;
    if (abs(d) > 1.35) continue;
    float joint = step(abs(fract(p.x * 1.3 + 0.3 * float(i)) - 0.5), 0.022), round = sqrt(max(0.0, 1.0 - d * d / (1.0 + 0.75 * joint)));
    vec3 pipe = vec3(0.55, 0.24, 0.11) * (0.2 + 0.7 * round) + vec3(1.0, 0.72, 0.5) * near(d + 0.42, 0.17) * 0.5;
    picture = mix(picture, pipe * (0.35 + 1.4 * lamp), step(abs(d), 1.0 + 0.32 * joint));
  }
  // The letters: a deep box with a brass frame.
  float depth = words(spot) / uFont; vec2 deeper = inward(spot, uFont * 0.008);
  picture *= 1.0 - 0.6 * smoothstep(-0.12, -0.012, words(spot - vec2(0.02, 0.035) * uFont) / uFont);
  float frame = smoothstep(-0.028, -0.026, depth) * smoothstep(0.004, 0.002, depth), tube = (depth + 0.012) / 0.016;
  vec3 facing = normalize(vec3(-deeper * clamp(-tube, -1.0, 1.0) * -1.4, 0.8));
  float light = 0.35 + 0.85 * max(0.0, dot(facing, normalize(vec3(-0.5, -0.65, 0.55))));
  vec3 brass = vec3(0.86, 0.56, 0.2) * light + vec3(1.0, 0.85, 0.55) * pow(max(0.0, dot(facing, normalize(vec3(-0.4, -0.55, 0.73)))), 18.0) * 0.75;
  // A furnace burns behind the wheels, so the letters stand out.
  float fire = 0.75 + 0.35 * noise(vec2(spot.x / uFont * 5.0, spot.y / uFont * 5.0 + uTime * 1.4));
  vec3 pit = vec3(0.05, 0.02, 0.012) + vec3(0.95, 0.3, 0.05) * (0.42 + 0.9 * uSpeed) * fire * smoothstep(-0.01, 0.06, depth);
  picture += vec3(1.0, 0.36, 0.08) * smoothstep(-0.16, -0.02, depth) * (0.05 + 0.16 * uSpeed) * fire;
  pit *= 0.55 + 0.45 * smoothstep(0.0, 0.035, words(spot - vec2(0.012, 0.02) * uFont) / uFont);
  picture = mix(picture, pit, sharp(depth * uFont));
  picture = mix(picture, brass, frame);
  // Steam.
  float steam = fbm(vec2(p.x * 2.6 - uTime * 0.05, p.y * 2.0 + uTime * 0.16)) * fbm3(vec2(p.x * 1.3 + 4.0, p.y * 1.2 + uTime * 0.07));
  picture += vec3(0.62, 0.5, 0.4) * smoothstep(0.24, 0.52, steam) * (0.05 + 0.24 * lamp) * smoothstep(0.0, -0.05, depth);
  picture *= 1.0 - 0.4 * smoothstep(0.2, 0.75, dot(at - 0.5, at - 0.5) * 1.7);
  colour = vec4(grain(film(picture * 1.5)), 1.0);
}`;

export const GEAR_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, turned
layout(location=1) in vec4 aKind; // teeth, seed, how far it has dropped in, 0
uniform float uShadow;
out vec2 vAt;
flat out vec4 vKind;
void main() {
  vec2 at = corner() * (1.0 + 4.0 / aKind.x);
  float high = (1.0 - aKind.z) * 0.9;
  gl_Position = place(aSpot.xy + at * aSpot.z * (1.0 + high) + uShadow * (vec2(2.0, 3.6) + high * 40.0) * uFont / 330.0);
  vAt = at;
  vKind = vec4(aKind.xy, aSpot.w, aKind.z);
}`;

export const GEAR_FRAGMENT = `#version 300 es
precision highp float;
uniform float uShadow;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
float noise1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void main() {
  float teeth = vKind.x, seed = vKind.y, far = length(vAt), way = atan(vAt.y, vAt.x), a = way - vKind.z;
  float soft = fwidth(far) * 0.9 + 1e-4;
  float edge = 1.0 + 2.1 / teeth * clamp(cos(a * teeth) * 2.1, -1.0, 1.0) - far;
  float spokes = 3.0 + floor(noise1(seed) * 3.0), arm = abs(sin(a * spokes * 0.5)) * far - 0.115;
  float cut = min(min(0.73 - far, far - 0.33), arm);
  if (seed > 0.72) { float s = 6.283 / 6.0, q = mod(a + s * 0.5, s) - s * 0.5; cut = 0.145 - length(far * vec2(cos(q), sin(q)) - vec2(0.52, 0.0)); }
  float d = min(edge, -cut), hub = 0.1 - far, solid = smoothstep(-soft, soft, d);
  if (solid < 0.01) discard;
  if (uShadow > 0.5) { colour = vec4(0.0, 0.0, 0.0, 0.6 * solid * vKind.w); return; }
  vec3 metal = seed < 0.55 ? vec3(0.95, 0.63, 0.23) : seed < 0.82 ? vec3(0.9, 0.44, 0.24) : vec3(0.78, 0.76, 0.72);
  // Turned on a lathe: light runs around it in two fans.
  float fan = pow(0.5 + 0.5 * cos((way + 2.2) * 2.0 + 0.5 * sin(far * 20.0)), 3.0), ring = 0.9 + 0.12 * sin(far * 130.0);
  vec3 picture = metal * (0.3 + 0.62 * fan) * ring + metal * vec3(1.0, 0.95, 0.85) * pow(fan, 5.0) * 0.42;
  // Edges catch the light from the upper left.
  float side = dot(normalize(vAt + 1e-4), vec2(-0.62, -0.78));
  float rim = smoothstep(0.075, 0.0, edge), in1 = smoothstep(0.045, 0.0, -cut) * step(0.0, -cut);
  picture *= 1.0 + rim * side * 0.75 - in1 * side * 0.6;
  picture *= 1.0 - 0.45 * smoothstep(0.02, 0.0, abs(far - 0.84)) * 0.8;
  float cap = smoothstep(0.215, 0.2, far);
  picture = mix(picture, metal * (0.55 + 0.6 * smoothstep(0.17, -0.17, vAt.x + vAt.y)), cap);
  // A screw in the middle.
  float slot = smoothstep(0.03, 0.02, abs(sin(a) * far)) * step(far, 0.1);
  picture = mix(picture, vec3(0.85, 0.8, 0.72) * (0.45 + 0.6 * smoothstep(0.1, -0.1, vAt.x + vAt.y)) * (1.0 - 0.8 * slot), smoothstep(-soft, soft, hub));
  colour = vec4(picture * solid, solid) * vKind.w;
}`;

export const SPARK_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
void main() { float far = length(vAt); colour = vec4(vec3(1.0, 0.72, 0.3) * (exp(-far * far * 9.0) * 1.6 + exp(-far * far * 3.0) * 0.3) * vKind.z, 0.0); }`;
