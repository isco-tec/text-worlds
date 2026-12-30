import { COVER, CROWD, INK } from '../shared/glsl.js';

export const BUMPERS = 6;

/** The painted table under glass: a sun with rays, planets, bumpers, and rails around the letters. */
export const TABLE_FRAGMENT = `${COVER}${INK}
uniform vec4 uBumpers[${BUMPERS}]; // x, y, size, how bright
uniform float uFlash;
uniform vec2 uSpan; // half the width and height of the words
vec3 ringed(vec2 d, float size, vec3 a, vec3 b, vec3 under) {
  float r = length(d) / size, band = 0.5 + 0.5 * sin(d.y / size * 9.0 + 0.8 * sin(d.x / size * 3.0)); vec3 ball = mix(a, b, step(0.5, band)); ball = mix(ball, vec3(0.05, 0.02, 0.1), smoothstep(-0.2, 0.9, dot(d / size, vec2(0.6, 0.6)))* 0.55);
  vec2 q = turn(0.38) * d / size; float ring = length(q * vec2(1.0, 3.6)), on = smoothstep(0.03, 0.0, abs(ring - 1.62) - 0.17) * (q.y > 0.0 ? 1.0 : step(1.0, r)); under = mix(under, ball, smoothstep(1.0, 0.97, r)); under = mix(under, vec3(0.04, 0.02, 0.08), smoothstep(0.05, 0.02, abs(r - 1.0))); return mix(under, mix(vec3(1.0, 0.85, 0.4), vec3(1.0, 0.45, 0.35), step(1.6, ring)), on);
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen; float ratio = uScreen.x / uScreen.y; vec2 p = vec2((at.x - 0.5) * ratio, at.y);
  // Rays from a sun behind the words.
  // The sun is wide enough to hold the longest word.
  vec2 o = p - vec2(0.0, 0.56); float r = length(o) * 0.66 / max(0.66, uSpan.x * 1.1 / uScreen.y + 0.03), way = atan(o.y, o.x), ray = step(0.5, fract(way / 6.2832 * 18.0 + 0.02 * sin(r * 9.0)));
  vec3 paint = mix(vec3(0.115, 0.028, 0.2), vec3(0.055, 0.02, 0.16), ray); paint = mix(paint, mix(vec3(0.42, 0.035, 0.2), vec3(0.28, 0.02, 0.2), ray), smoothstep(0.85, 0.2, r)); paint = mix(paint, vec3(0.03, 0.015, 0.1), smoothstep(0.62, 1.15, r));
  paint = mix(paint, vec3(1.0, 0.62, 0.12) * 0.55, near(r - 0.66, 0.0032) + near(r - 0.68, 0.0018));
  vec2 s = p * 19.0, sid = floor(s); float star = length(fract(s) - 0.25 - 0.5 * chance2(sid)); paint = mix(paint, vec3(0.85, 0.8, 0.95) * 0.7, smoothstep(0.075, 0.04, star) * step(0.72, chance(sid)) * smoothstep(0.66, 0.75, r));
  paint = ringed(p - vec2(-0.41 * ratio, 0.82), 0.075, vec3(0.05, 0.42, 0.5), vec3(0.03, 0.3, 0.42), paint); paint = ringed(p - vec2(0.42 * ratio, 0.2), 0.055, vec3(0.6, 0.2, 0.42), vec3(0.5, 0.12, 0.36), paint);
  // Arrows on the table that light one after another.
  for (int i = 0; i < 2; i++) { float x = (i == 0 ? -1.0 : 1.0); vec2 q = vec2((p.x - x * 0.205 * ratio) , p.y - 0.9); float n = floor(-q.y / 0.034), f = fract(-q.y / 0.034) * 0.034; if (n >= 0.0 && n < 3.0) { float a = abs(q.x) * 0.55 + f; float arrow = step(0.012, a) * step(a, 0.026) * step(abs(q.x), 0.02); float on = step(0.6, fract(uTime * 1.3 - n * 0.25)); paint = mix(paint, vec3(1.0, 0.8, 0.2) * (0.3 + 1.7 * on), arrow); } }
  vec3 light = paint * (0.5 + 0.5 * exp(-length((at - vec2(0.3, 0.1)) * vec2(1.2, 1.0)) * 1.2) + 0.7 * uFlash);
  // The letters: a deep dark tray, with a steel rail around it.
  float depth = words(spot) / uFont; vec2 deeper = inward(spot, uFont * 0.008); float shade = smoothstep(-0.07, 0.0, words(spot - vec2(0.012, 0.024) * uFont) / uFont); light *= 1.0 - 0.75 * shade * step(depth, 0.0); light *= 1.0 - 0.5 * smoothstep(-0.24, -0.02, depth);
  float born = smoothstep(0.0, 0.5, uAge - 0.05 - inkAt(spot).b * 0.6); vec3 tray = vec3(0.045, 0.014, 0.055) + vec3(0.18, 0.035, 0.05) * smoothstep(0.0, 0.05, depth); light = mix(light, tray, sharp(depth * uFont) * born); light *= 1.0 - 0.5 * smoothstep(0.022, 0.0, depth) * step(0.0, depth);
  float tube = (depth + 0.0075) / 0.0125; if (abs(tube) < 1.0) { vec3 n = normalize(vec3(deeper * tube, sqrt(1.0 - tube * tube))); float l = dot(n, normalize(vec3(-0.45, -0.65, 0.6))); vec3 steel = vec3(0.17, 0.18, 0.23) + vec3(0.85, 0.88, 0.95) * pow(max(l, 0.0), 5.0) + vec3(1.0) * pow(max(l, 0.0), 40.0) * 1.6 + vec3(0.7, 0.2, 0.35) * pow(max(dot(n, normalize(vec3(0.5, 0.7, 0.4))), 0.0), 4.0) * 0.6; light = mix(light, steel, smoothstep(1.0, 0.8, abs(tube)) * born); }
  // Bumpers.
  for (int i = 0; i < ${BUMPERS}; i++) {
    vec4 b = uBumpers[i]; vec2 d = spot - b.xy; float q = length(d) / b.z; if (b.z < 1.0 || q > 1.9) continue; light *= 1.0 - 0.55 * smoothstep(1.5, 0.9, length(d - vec2(0.12, 0.26) * b.z) / b.z);
    vec3 tint = i % 3 == 0 ? vec3(1.0, 0.2, 0.25) : i % 3 == 1 ? vec3(0.1, 0.75, 1.0) : vec3(1.0, 0.75, 0.12); float a = atan(d.y, d.x); vec3 cap = tint * (0.32 + 1.5 * b.w); cap = mix(cap, vec3(1.0, 0.95, 0.85) * (0.45 + 1.7 * b.w), step(0.5, fract(a / 6.2832 * 10.0)) * step(0.5, q) * step(q, 0.86)); cap = mix(cap, vec3(1.0, 0.93, 0.8) * (0.4 + 1.6 * b.w), step(q, 0.26));
    cap += vec3(1.0) * near(length(d / b.z - vec2(-0.36, -0.42)), 0.2) * 0.38; float skirt = near(q - 1.04, 0.075); light = mix(light, cap, smoothstep(0.95, 0.92, q)); light += (vec3(0.75, 0.78, 0.85) * (0.4 + 0.6 * sin(a * 2.0 + 0.6))) * skirt * 0.6; light += tint * exp(-max(q - 1.0, 0.0) * 4.0) * step(1.0, q) * (0.1 + 1.1 * b.w);
  }
  // Two flippers at the bottom.
  for (int i = 0; i < 2; i++) { float x = i == 0 ? -1.0 : 1.0; vec2 d = vec2((p.x - x * 0.155) * -x, p.y - 0.935); d = turn(-0.32 + 0.85 * uFlash) * d; float t = clamp(d.x / 0.105, 0.0, 1.0), e = length(d - vec2(0.105 * t, 0.0)) - mix(0.0165, 0.009, t); light *= 1.0 - 0.4 * smoothstep(0.02, 0.0, length(d - vec2(0.105 * t, 0.013)) - 0.012); light = mix(light, vec3(1.0, 0.93, 0.82) * (0.75 + 0.3 * smoothstep(0.0, -0.012, d.y)), smoothstep(0.0012, -0.0012, e)); light = mix(light, vec3(0.92, 0.12, 0.2), smoothstep(0.0012, -0.0012, abs(e + 0.0015) - 0.0028)); }
  colour = vec4(light, 1.0);
}`;

/** The glass on top mirrors the lamps of the hall. */
export const GLASS = `
  vec2 at = spot / uScreen; float bar = near((at.x - 0.55) * 1.6 + at.y - 0.22, 0.05) + 0.6 * near((at.x - 0.55) * 1.6 + at.y - 0.36, 0.02);
  light += vec3(0.55, 0.65, 0.85) * bar * 0.032;
`;

export const LAMP_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, light
layout(location=1) in vec4 aKind; // letter, 0, 0, 0
out vec2 vAt;
flat out vec2 vKind;
void main() { vAt = corner() * 2.4; gl_Position = place(aSpot.xy + vAt * aSpot.z); vKind = vec2(aSpot.w, aKind.x); }`;

export const LAMP_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec2 vKind;
out vec4 colour;
void main() {
  float r = length(vAt), on = vKind.x, k = mod(vKind.y, 5.0); vec3 tint = k < 0.5 ? vec3(1.0, 0.72, 0.18) : k < 1.5 ? vec3(1.0, 0.25, 0.3) : k < 2.5 ? vec3(0.25, 0.85, 1.0) : k < 3.5 ? vec3(0.5, 1.0, 0.35) : vec3(1.0, 0.4, 0.85);
  float soft = fwidth(r), bulb = smoothstep(1.0 + soft, 1.0 - soft, r), facet = 0.84 + 0.16 * cos(atan(vAt.y, vAt.x) * 10.0) * smoothstep(0.35, 0.8, r);
  vec3 light = mix(tint * 0.16, mix(tint * 1.6, vec3(1.0, 0.97, 0.88) * 2.4, exp(-r * r * 3.0)), on) * facet; light += vec3(1.0) * exp(-dot(vAt + 0.36, vAt + 0.36) * 16.0) * 0.4;
  colour = vec4(light * bulb + tint * exp(-r * r * 0.9) * 0.3 * on * (1.0 - bulb), bulb);
}`;

export const BALL_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, strength
layout(location=1) in vec4 aKind; // rolled x, rolled y, 1 for its trail, 0
out vec2 vAt;
out vec2 vUv;
flat out vec4 vKind;
void main() { vAt = corner() * 1.9; vec2 spot = aSpot.xy + vAt * aSpot.z; gl_Position = place(spot); vUv = vec2(spot.x / uScreen.x, 1.0 - spot.y / uScreen.y); vKind = vec4(aKind.xy, aSpot.w, aKind.z); }`;

export const BALL_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uGlow1, uGlow2;
in vec2 vAt, vUv;
flat in vec4 vKind;
out vec4 colour;
void main() {
  float r = length(vAt); if (vKind.w > 0.5) { colour = vec4(vec3(0.7, 0.85, 1.0) * exp(-r * r * 2.4) * vKind.z, 0.0); return; }
  float solid = smoothstep(1.0, 0.95, r), shade = smoothstep(1.7, 0.6, length(vAt - vec2(0.35, 0.6))) * (1.0 - solid) * 0.62; vec3 n = vec3(vAt, sqrt(max(0.0, 1.0 - r * r)));
  // A steel ball that mirrors the lamps around it.
  vec2 back = n.xy * 0.085; vec3 around = texture(uGlow1, clamp(vUv + vec2(back.x, -back.y), 0.0, 1.0)).rgb * 1.7 + texture(uGlow2, vUv).rgb * 0.7; float horizon = smoothstep(-0.25, 0.35, -n.y + 0.2 * n.x);
  vec3 steel = mix(vec3(0.05, 0.05, 0.07), vec3(0.62, 0.66, 0.74), horizon * (0.5 + 0.5 * n.z)) + around; steel += vec3(1.0) * pow(max(0.0, dot(n, normalize(vec3(-0.42, -0.6, 0.68)))), 60.0) * 3.0; steel += vec3(0.4, 0.45, 0.55) * pow(1.0 - n.z, 3.0) * 0.8;
  colour = vec4(steel * solid, max(solid, shade));
}`;
