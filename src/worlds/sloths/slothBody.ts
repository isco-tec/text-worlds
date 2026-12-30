import { CROWD } from '../shared/glsl.js';

/** Paints one sloth on its own sheet. It is slow, so a few pictures a second are enough. */
export const SHEET_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // middle of its square on the sheet, half its size, and how far it reaches
out vec2 vAt;
void main() { vAt = corner() * aSpot.w; gl_Position = place(aSpot.xy + vec2(corner().x, -corner().y) * aSpot.z); }`;

export const SHEET_FRAGMENT = `#version 300 es
precision highp float;
uniform vec4 uMiddle; // x, y, seed, how far its eyes are shut
uniform vec4 uBody, uBodySize, uHead, uFace[3], uLimbs[12], uClaws[4];
uniform float uSmile;
in vec2 vAt;
out vec4 colour;
float chance(vec2 n) { vec3 p = fract(vec3(n.xyx) * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec2 at) { vec2 c = floor(at), f = fract(at); f = f * f * (3.0 - 2.0 * f); return mix(mix(chance(c), chance(c + vec2(1, 0)), f.x), mix(chance(c + vec2(0, 1)), chance(c + vec2(1, 1)), f.x), f.y); }
float egg(vec3 p, vec3 size) { float k = length(p / size); return k * (k - 1.0) / max(length(p / (size * size)), 1e-3); }
float egg2(vec2 p, vec2 size) { float k = length(p / size); return (k - 1.0) * min(size.x, size.y); }
float bone(vec3 p, vec3 a, vec3 b, float wideA, float wideB) {
  vec3 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0);
  return length(p - a - d * t) - mix(wideA, wideB, t);
}
float melt(float a, float b, float soft) { float h = max(soft - abs(a - b), 0.0) / soft; return min(a, b) - h * h * soft * 0.25; }
vec3 onHead(vec3 p) { p -= uHead.xyz; return vec3(dot(uFace[0].xyz, p), dot(uFace[1].xyz, p), dot(uFace[2].xyz, p)); }
float limbAt(vec3 p, int i) {
  vec3 a = uLimbs[i * 3].xyz, b = uLimbs[i * 3 + 1].xyz, c = uLimbs[i * 3 + 2].xyz;
  return melt(bone(p, a, b, 0.17, 0.135), bone(p, b, c, 0.135, 0.105), 0.06);
}
float clawsAt(vec3 p) {
  float best = 9.0;
  for (int i = 0; i < 4; i++) {
    vec3 hand = uLimbs[i * 3 + 2].xyz, way = normalize(uClaws[i].xyz); float far = length(p - hand);
    if (far > 0.45) { best = min(best, far - 0.33); continue; }
    vec3 side = normalize(cross(way, vec3(0.0, 0.0, 1.0)));
    for (int k = -1; k <= 1; k++) {
      vec3 from = hand + side * float(k) * 0.066 + way * 0.05 + vec3(0.0, 0.0, 0.05), mid = from + way * 0.13 + vec3(0.0, 0.0, 0.035);
      best = min(best, min(bone(p, from, mid, 0.034, 0.027), bone(p, mid, mid + way * 0.09 - vec3(0.0, 0.0, 0.05), 0.027, 0.01)));
    }
  }
  return best;
}
float headAt(vec3 p) { vec3 h = onHead(p); return melt(egg(h, vec3(0.4, 0.345, 0.335)), egg(h - vec3(0.0, -0.075, 0.25), vec3(0.17, 0.115, 0.12)), 0.1); }
float furAt(vec3 p) {
  float best = egg(p - uBody.xyz, uBodySize.xyz);
  for (int i = 0; i < 4; i++) best = melt(best, limbAt(p, i), 0.13);
  return melt(best, headAt(p), 0.05);
}
float noseAt(vec3 p) { return egg(onHead(p) - vec3(0.0, -0.03, 0.365), vec3(0.068, 0.045, 0.035)); }
float wholeAt(vec3 p) { return min(min(furAt(p), clawsAt(p)), noseAt(p)); }
/** Which way the hair lies here. */
vec3 flowAt(vec3 p) {
  float best = egg(p - uBody.xyz, uBodySize.xyz); vec3 flow = uBodySize.x > uBodySize.y ? vec3(1.0, -0.35, 0.0) : vec3(0.25 * p.x, -1.0, 0.0);
  for (int i = 0; i < 4; i++) { float d = limbAt(p, i); if (d < best) { best = d; vec3 a = uLimbs[i * 3].xyz, b = uLimbs[i * 3 + 1].xyz, c = uLimbs[i * 3 + 2].xyz; flow = length(p - a) < length(p - c) ? b - a : c - b; } }
  if (headAt(p) < best) { vec3 h = onHead(p); flow = uFace[0].xyz * h.x + uFace[1].xyz * (h.y - 0.02); }
  return normalize(flow + 1e-3);
}
vec4 paintFace(vec3 h, vec3 coat, float hair, float far) {
  if (h.z < 0.02) return vec4(coat, 0.0);
  float fringe = 0.05 * noise(vec2(h.x * 40.0, 1.0)) + 0.02 * noise(vec2(h.x * 90.0, 5.0));
  float mask = max(egg2(h.xy - vec2(0.0, -0.045), vec2(0.335, 0.265)), h.y - 0.155 + fringe + 0.5 * h.x * h.x);
  vec3 tint = mix(coat, vec3(0.98, 0.87, 0.69) * (0.86 + 0.2 * hair), smoothstep(0.02, -0.02, mask));
  vec2 m = vec2(abs(h.x), h.y);
  vec2 stripe = mat2(0.86, 0.51, -0.51, 0.86) * (m - vec2(0.19, -0.035));
  float dark = egg2(stripe, vec2(0.15, 0.088)) + 0.02 * hair;
  tint = mix(tint, vec3(0.27, 0.16, 0.1) * (0.75 + 0.5 * hair), smoothstep(0.02, -0.02, dark));
  tint = mix(tint, vec3(1.0, 0.55, 0.47), 0.6 * smoothstep(0.035, -0.02, egg2(m - vec2(0.225, -0.15), vec2(0.05, 0.03))));
  float wet = 0.0, open = 1.0 - uMiddle.w; vec2 eye = m - vec2(0.145, 0.0);
  if (open > 0.2) {
    float ball = smoothstep(0.006, -0.006, egg2(eye, vec2(0.066, 0.07 * open)));
    vec3 iris = mix(vec3(0.03, 0.018, 0.018), vec3(0.42, 0.22, 0.09), smoothstep(0.0, -0.05, eye.y) * smoothstep(0.066, 0.03, length(eye)));
    vec2 glint = vec2(h.x - sign(h.x) * 0.145, h.y) - vec2(0.021, 0.024);
    iris = mix(iris, vec3(1.0), smoothstep(0.022, 0.015, length(glint)) + 0.6 * smoothstep(0.011, 0.006, length(glint + vec2(0.036, 0.045))));
    tint = mix(tint, iris, ball); wet = ball;
  } else {
    float lid = abs(length(eye - vec2(0.0, 0.035)) - 0.062) - 0.009;
    tint = mix(tint, vec3(0.05, 0.03, 0.03), smoothstep(0.007, -0.004, max(lid, eye.y + 0.002)));
  }
  float wide = 0.13 + 0.035 * uSmile, bend = 0.55 + 0.35 * uSmile;
  float mouth = abs(h.y + 0.145 - bend * h.x * h.x * 3.2) - 0.0085;
  tint = mix(tint, vec3(0.2, 0.09, 0.07), smoothstep(0.006, -0.003, max(mouth, m.x - wide)));
  tint = mix(tint, vec3(0.25, 0.13, 0.1), smoothstep(0.005, -0.002, max(abs(h.x) - 0.005, max(-0.14 - h.y, h.y + 0.05))));
  return vec4(tint, wet);
}
void main() {
  vec2 at = uMiddle.xy + vAt; float seed = uMiddle.z;
  // Loose hair makes every edge soft and uneven.
  vec2 loose = 0.022 * (vec2(noise(at * 34.0 + seed * 9.0), noise(at * 34.0 + 7.0)) - 0.5);
  vec3 p = vec3(at + loose, 1.05), best = p; float least = 9.0;
  for (int i = 0; i < 34; i++) {
    float d = wholeAt(p); if (d < least) { least = d; best = p; }
    if (d < 0.004 || p.z < -0.75) break;
    p.z -= d * 0.92;
  }
  float solid = smoothstep(0.024, 0.004, least); if (solid <= 0.0) { colour = vec4(0.0); return; }
  p = best; vec2 e = vec2(0.012, -0.012);
  vec3 n = normalize(e.xyy * wholeAt(p + e.xyy) + e.yyx * wholeAt(p + e.yyx) + e.yxy * wholeAt(p + e.yxy) + e.xxx * wholeAt(p + e.xxx));
  float fur = furAt(p), claw = clawsAt(p), nose = noseAt(p); vec3 flow = flowAt(p); vec2 along = normalize(flow.xy + 1e-3), across = vec2(-along.y, along.x);
  float curl = 0.05 * noise(p.xy * 9.0), hair = 0.62 * noise(vec2(dot(p.xy, across) + curl, 0.0) * 62.0 + vec2(p.z * 30.0, dot(p.xy, along) * 8.0)) + 0.38 * noise(vec2(dot(p.xy, across) * 130.0, dot(p.xy, along) * 15.0 + p.z * 20.0));
  float kind = fract(seed * 7.31);
  vec3 coat = kind < 0.34 ? vec3(0.64, 0.45, 0.29) : kind < 0.67 ? vec3(0.53, 0.42, 0.33) : vec3(0.72, 0.55, 0.38);
  coat = mix(coat, vec3(0.45, 0.52, 0.24), 0.32 * smoothstep(0.45, 0.8, noise(p.xy * 4.0 + seed * 40.0)));
  float belly = smoothstep(0.1, -0.12, egg(p - uBody.xyz - vec3(0.0, -0.04, uBodySize.z * 0.85), uBodySize.xyz * vec3(0.66, 0.72, 0.6)));
  coat = mix(coat, vec3(0.93, 0.79, 0.58), 0.75 * belly) * (0.62 + 0.62 * hair);
  float wet = 0.0;
  if (headAt(p) < 0.03) { vec4 face = paintFace(onHead(p), coat, hair, fur); coat = face.rgb; wet = face.a; }
  float rough = (hair - 0.5) * 0.55; n = normalize(n + vec3(across * rough, 0.0) * (1.0 - wet));
  if (claw < fur && claw < nose) { coat = mix(vec3(0.62, 0.5, 0.36), vec3(0.98, 0.92, 0.78), 0.5 + 0.5 * n.z); wet = 0.35; }
  else if (nose < fur) { coat = vec3(0.12, 0.07, 0.07); wet = 1.0; }
  vec3 sun = normalize(vec3(0.42, 0.72, 0.55)); float close = clamp(0.35 + wholeAt(p + n * 0.13) / 0.2, 0.0, 1.0) * clamp(0.5 + wholeAt(p + normalize(n + sun) * 0.28) / 0.45, 0.25, 1.0);
  // Hair lets some light around the corner.
  float day = clamp((dot(n, sun) + 0.32) / 1.32, 0.0, 1.0);
  vec3 light = vec3(1.18, 1.06, 0.84) * day * close * 1.15 + mix(vec3(0.16, 0.24, 0.1), vec3(0.42, 0.52, 0.42), 0.5 + 0.5 * n.y) * (0.45 + 0.55 * close);
  vec3 picture = coat * light + vec3(1.0, 0.95, 0.62) * pow(max(1e-6, 1.0 - max(n.z, 0.0)), 2.6) * max(0.0, 0.35 + dot(n, sun)) * 0.5 * (1.0 - wet);
  picture += vec3(1.0) * pow(max(0.0, dot(n, normalize(sun + vec3(0.0, 0.0, 1.0)))), 42.0) * wet * 0.55;
  colour = vec4(min(picture, 1.0) * solid, solid);
}`;

/** Takes a sloth from the sheet and hangs it in the picture, where it swings. */
export const SLOTH_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // where it holds on, half its size, swing
layout(location=1) in vec4 aSheet; // middle of its square on the sheet, and where its middle hangs, in halves of its size
uniform float uShadow, uHalf;
out vec2 vUv;
void main() {
  vec2 at = corner(), body = at + aSheet.zw; float c = cos(aSpot.w), s = sin(aSpot.w);
  gl_Position = place(aSpot.xy + mat2(c, s, -s, c) * (body * aSpot.z) + uShadow * aSpot.z * vec2(0.035, 0.085));
  vec2 spot = aSheet.xy + at * uHalf; vUv = vec2(spot.x / uScreen.x, 1.0 - spot.y / uScreen.y);
}`;

export const SLOTH_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uSheet;
uniform float uShadow;
in vec2 vUv;
out vec4 colour;
void main() { vec4 sloth = texture(uSheet, vUv); colour = uShadow > 0.5 ? vec4(0.0, 0.0, 0.0, sloth.a * 0.34) : sloth; }`;

/** The letter Z, for the ones that sleep. */
export const SNORE_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, strength
out vec2 vAt;
flat out float vStrength;
void main() { vAt = corner() * 1.3; gl_Position = place(aSpot.xy + turn(0.2) * vAt * aSpot.z); vStrength = aSpot.w; }`;

export const SNORE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in float vStrength;
out vec4 colour;
float line(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }
void main() {
  float far = min(line(vAt, vec2(-0.7, -0.8), vec2(0.7, -0.8)), min(line(vAt, vec2(0.7, -0.8), vec2(-0.7, 0.8)), line(vAt, vec2(-0.7, 0.8), vec2(0.7, 0.8))));
  float inside = smoothstep(0.24, 0.18, far), solid = smoothstep(0.42, 0.34, far);
  colour = vec4(mix(vec3(0.13, 0.25, 0.1), vec3(1.0, 1.0, 0.9), inside) * solid, solid) * vStrength;
}`;
