import { COVER, CROWD, GRAIN } from '../shared/glsl.js';

/** Linen stretched in a wooden hoop, on a table by a window. */
export const LINEN_FRAGMENT = `${COVER}${GRAIN}
uniform vec4 uHoop; // middle x and y, half its width and height
uniform float uSquare; // 2 for a round hoop, and more for a frame with round corners
float hoop(vec2 spot) {
  vec2 p = max(abs(spot - uHoop.xy) / uHoop.zw, 1e-3);
  float k = pow(max(1e-6, pow(max(1e-6, p.x), uSquare) + pow(max(1e-6, p.y), uSquare)), 1.0 / uSquare);
  vec2 slope = pow(max(vec2(1e-6), p / k), vec2(uSquare - 1.0)) / uHoop.zw;
  return (k - 1.0) / max(length(slope), 0.4 / max(uHoop.z, uHoop.w));
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen;
  float ratio = uScreen.x / uScreen.y;
  float wood = max(9.0, min(uScreen.x, uScreen.y) * 0.022);
  float d = hoop(spot);
  float light = 0.72 + 0.42 * exp(-length((at - vec2(0.3, 0.22)) * vec2(ratio * 0.6, 0.9)) * 1.3);
  // The weave: threads that go over and under each other.
  float size = 3.1;
  vec2 q = spot / size + 0.35 * vec2(noise(spot * vec2(0.012, 0.09)), noise(spot * vec2(0.09, 0.012)));
  vec2 id = floor(q), f = fract(q) - 0.5;
  float over = mod(id.x + id.y, 2.0);
  float warp = 0.5 + 0.5 * cos(f.x * 5.6), weft = 0.5 + 0.5 * cos(f.y * 5.6);
  float weave = mix(warp * (0.6 + 0.4 * cos(f.y * 3.1)), weft * (0.6 + 0.4 * cos(f.x * 3.1)), over);
  float slub = 0.93 + 0.1 * noise(vec2(id.x * 0.9, spot.y * 0.02)) + 0.08 * noise(vec2(spot.x * 0.02, id.y * 0.9));
  vec3 linen = mix(vec3(0.6, 0.54, 0.46), vec3(0.97, 0.93, 0.85), 0.3 + 0.7 * weave) * slub;
  linen *= 0.97 + 0.05 * fbm3(spot / 130.0);
  vec3 cloth = linen * light;
  if (d < 0.0) cloth *= 1.0 - 0.36 * smoothstep(-wood * 1.7, 0.0, d + wood * 0.5 * (at.x + at.y - 1.0));
  // The table under it, and loose cloth outside of the hoop.
  float folds = fbm3(spot / 95.0 + 3.0), drape = d - 34.0 - 70.0 * noise(vec2(atan(spot.y - uHoop.y, spot.x - uHoop.x) * 2.6, 1.0));
  vec3 loose = linen * light * (0.52 + 0.62 * folds) * 0.86;
  float planks = fbm3(vec2(spot.x / 260.0, spot.y / 14.0));
  vec3 table = mix(vec3(0.16, 0.2, 0.21), vec3(0.25, 0.31, 0.32), planks) * light;
  table *= 1.0 - 0.45 * exp(-max(0.0, drape) / 22.0);
  vec3 picture = d < 0.0 ? cloth : mix(loose * (1.0 - 0.4 * exp(-(d - wood) / 9.0) * step(wood, d)), table, smoothstep(-1.0, 1.0, drape));
  if (d > 0.0 && d < wood) {
    float across = d / wood, way = atan((spot.y - uHoop.y) / uHoop.w, (spot.x - uHoop.x) / uHoop.z);
    float ring = fbm3(vec2(way * 26.0, across * 3.0)), inner = smoothstep(0.42, 0.46, across);
    float round = sin(3.1416 * fract(across * (inner > 0.5 ? 1.0 / 0.56 : 1.0 / 0.44) + (inner > 0.5 ? -0.44 / 0.56 : 0.0)));
    vec3 birch = mix(vec3(0.68, 0.44, 0.24), vec3(0.93, 0.72, 0.47), ring) * (0.42 + 0.68 * round) * light;
    birch += vec3(0.5, 0.42, 0.3) * pow(max(0.0, round), 9.0) * smoothstep(0.3, -0.9, sin(way + 0.7)) * 0.5;
    picture = birch * (0.5 + 0.5 * smoothstep(0.0, 0.05, abs(across - 0.44)));
  }
  // The brass screw that holds the hoop.
  vec2 s = (spot - vec2(uHoop.x, uHoop.y - uHoop.w - wood * 0.5)) / wood;
  float plate = max(abs(s.x) - 1.05, abs(s.y) - 0.72), bolt = max(abs(s.x) - 1.75, abs(s.y + 0.05) - 0.24);
  float brass = min(plate, bolt);
  vec3 metal = mix(vec3(0.42, 0.27, 0.08), vec3(1.0, 0.84, 0.45), pow(0.5 + 0.5 * cos((s.y + 0.25) * 3.6), 3.0)) * (0.8 + 0.2 * step(0.0, sin(s.x * 34.0)) * step(1.05, abs(s.x)) + 0.1);
  picture = mix(picture, metal * light, smoothstep(0.06, -0.06, brass));
  colour = vec4(grain(clamp(picture, 0.0, 1.0)), 1.0);
}`;

/** One stitch: from a hole in the cloth, over it, and into another hole. */
export const STITCH_VERTEX = `${CROWD}
layout(location=0) in vec4 aEnds;
layout(location=1) in vec4 aKind; // colour, seed, half its thickness, how loose it is
uniform float uShadow;
out vec2 vAt;
flat out vec4 vKind;
flat out vec2 vWay;
void main() {
  vec2 at = corner(), along = aEnds.zw - aEnds.xy;
  float far = max(0.01, length(along)), wide = aKind.z;
  along /= far;
  vec2 spot = mix(aEnds.xy, aEnds.zw, at.x * 0.5 + 0.5) + along * at.x * wide * 0.6 + vec2(-along.y, along.x) * at.y * wide * 1.15;
  spot += uShadow * wide * vec2(0.9, 1.4);
  gl_Position = place(spot);
  vAt = vec2(at.x * (1.0 + 0.6 * wide / far), at.y * 1.15);
  vKind = vec4(aKind.xy, far / wide, aKind.w);
  vWay = along;
}`;

export const STITCH_FRAGMENT = `#version 300 es
precision highp float;
uniform float uShadow;
in vec2 vAt;
flat in vec4 vKind;
flat in vec2 vWay;
out vec4 colour;
vec3 dye(float n) {
  n = mod(n, 6.0);
  return n < 0.5 ? vec3(0.82, 0.1, 0.17) : n < 1.5 ? vec3(0.05, 0.36, 0.55) : n < 2.5 ? vec3(0.95, 0.58, 0.07)
    : n < 3.5 ? vec3(0.12, 0.48, 0.3) : n < 4.5 ? vec3(0.75, 0.2, 0.48) : vec3(0.3, 0.22, 0.6);
}
void main() {
  float ends = 1.0 - pow(max(1e-6, abs(vAt.x)), 14.0 + vKind.z);
  float solid = smoothstep(1.0, 0.8, abs(vAt.y) / max(0.15, ends)) * smoothstep(0.0, 0.1, ends);
  if (solid < 0.01) discard;
  if (uShadow > 0.5) { colour = vec4(0.0, 0.0, 0.0, 0.3 * solid); return; }
  float round = sqrt(max(0.0, 1.0 - vAt.y * vAt.y));
  // Two strands, twisted around each other.
  float twist = sin((vAt.x * vKind.z * 0.5 + vAt.y * 1.1) * 1.9);
  // It shines where it runs across the light, and it dips into the cloth at both ends.
  float across = abs(vWay.x * 0.55 - vWay.y * 0.83), arch = 1.0 - vAt.x * vAt.x;
  float shine = pow(max(1e-6, 1.0 - abs(vAt.x * 0.9 + 0.12 + (vKind.y - 0.5) * 0.35)), 2.2) * (0.25 + 0.95 * across);
  vec3 tint = dye(vKind.x) * (0.9 + 0.22 * vKind.y);
  vec3 thread = tint * (0.32 + 0.6 * round) * (0.8 + 0.2 * twist) * (0.55 + 0.5 * arch);
  thread += (tint * 0.7 + 0.32) * shine * (0.55 + 0.45 * twist) * round * 0.8;
  colour = vec4(thread * solid, solid);
}`;

/** The needle, with its eye. */
export const NEEDLE_FRAGMENT = `#version 300 es
precision highp float;
uniform float uShadow;
in vec2 vAt;
flat in vec4 vKind;
flat in vec2 vWay;
out vec4 colour;
void main() {
  float x = vAt.x * 0.5 + 0.5, wide = 0.95 * smoothstep(1.0, 0.72, x) * smoothstep(-0.02, 0.03, x);
  float eye = length(vec2((x - 0.075) * 20.0, vAt.y * 2.3));
  float solid = smoothstep(0.0, 0.2, wide - abs(vAt.y)) * smoothstep(0.85, 1.05, eye);
  if (uShadow > 0.5) { colour = vec4(0.0, 0.0, 0.0, 0.3 * solid); return; }
  vec3 steel = mix(vec3(0.4, 0.43, 0.48), vec3(1.0), smoothstep(0.6, 0.0, abs(vAt.y + 0.25)));
  colour = vec4(steel * solid, solid);
}`;
