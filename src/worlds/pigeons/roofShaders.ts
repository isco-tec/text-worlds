import { COVER, CROWD, GRAIN } from '../shared/glsl.js';

/** The top of the roof that we stand on, in parts of the screen from the top. */
export const LEDGE = 0.905;

/** Roofs of a city in the last light, and the wires above them. */
export const ROOF_FRAGMENT = `${COVER}${GRAIN}
uniform float uSkyline; // where the city begins, in parts of the screen from the top
uniform vec4 uWires; // the first one, the gap between them, how many, how much they swing
float box(vec2 d, vec2 size) { return max(abs(d.x) - size.x, abs(d.y) - size.y); }
void main() {
  vec2 spot = spotAt(), at = spot / uScreen; float ratio = uScreen.x / uScreen.y; vec2 p = vec2((at.x - 0.5) * ratio, at.y);
  vec2 sun = vec2(0.34, 0.77);
  vec3 sky = mix(vec3(0.3, 0.36, 0.62), vec3(0.98, 0.6, 0.5), smoothstep(-0.05, 0.55, at.y)); sky = mix(sky, vec3(1.0, 0.79, 0.46), smoothstep(0.42, 0.85, at.y));
  float far = length(p - sun); sky += vec3(1.0, 0.62, 0.26) * exp(-far * 2.6) * 0.5; sky = mix(sky, vec3(1.0, 0.95, 0.78), smoothstep(0.066, 0.062, far));
  // Long clouds, lit from below.
  vec2 c = vec2(p.x * 1.1 + uTime * 0.008, at.y * 4.6); float cloud = fbm(c + vec2(0.0, 0.35 * fbm3(c * 1.6))), lit = fbm(c + vec2(0.05, 0.16));
  float there = smoothstep(0.47, 0.74, cloud) * smoothstep(0.8, 0.3, at.y); sky = mix(sky, mix(vec3(0.62, 0.42, 0.6), vec3(1.0, 0.77, 0.6), smoothstep(-0.06, 0.12, cloud - lit + 0.03)), there * 0.72);
  vec3 picture = sky;
  // Three rows of houses, with water towers on the nearest.
  for (int i = 0; i < 3; i++) {
    float n = float(i), scale = 10.0 - 3.0 * n, x = p.x * scale + n * 5.7, id = floor(x), k = chance(id + n * 17.0), f = fract(x);
    float roof = uSkyline + 0.05 * n - (0.03 + 0.085 * k * k) * (1.0 - 0.12 * n), step1 = step(0.55, f) * 0.018 * step(0.5, chance(id + 5.0)); roof += step1;
    float house = smoothstep(0.0012, -0.0012, roof - at.y);
    if (n > 1.5) {
      // Tank on legs with a pointed hat.
      vec2 t = vec2((f - 0.42) / scale, at.y - roof + 0.062); float tank = box(t, vec2(0.021, 0.024)), hat = max(abs(t.x) - 0.025 * clamp((t.y + 0.047) / 0.023, 0.0, 1.0), abs(t.y + 0.035) - 0.0115), leg = max(abs(abs(t.x) - 0.015) - 0.0016, abs(t.y - 0.043) - 0.021);
      leg = min(leg, max(abs(abs(t.x) - 0.36 * abs(t.y - 0.043) ) - 0.001, abs(t.y - 0.043) - 0.021)); float tower = min(tank, min(hat, leg)); if (k > 0.45) house = max(house, smoothstep(0.0012, -0.0012, tower));
      float pole = max(abs((f - 0.86) / scale) - 0.0011, abs(at.y - roof + 0.035) - 0.036), arm = max(abs(at.y - roof + 0.056) - 0.0011, abs((f - 0.86) / scale) - 0.013); if (k < 0.7) house = max(house, smoothstep(0.001, -0.001, min(pole, arm)));
    }
    vec3 wall = mix(vec3(0.66, 0.4, 0.45), vec3(0.085, 0.06, 0.115), n * 0.5); wall = mix(wall, vec3(0.98, 0.62, 0.42), 0.32 * exp(-length(p - sun) * 3.0) * (1.0 - 0.3 * n));
    vec2 w = vec2(fract(f * (5.0 + n)), fract((at.y - roof) * (40.0 - 8.0 * n))), wid = vec2(floor(f * (5.0 + n)) + id * 9.0, floor((at.y - roof) * (40.0 - 8.0 * n)));
    float glass = step(0.28, w.x) * step(w.x, 0.72) * step(0.3, w.y) * step(w.y, 0.8) * step(roof + 0.012, at.y), on = step(0.66 - 0.08 * n, chance(wid + n * 3.0));
    wall = mix(wall, mix(wall * 0.72, vec3(1.0, 0.75, 0.36), on * (0.45 + 0.27 * n)), glass); picture = mix(picture, wall, house);
  }
  // The roof that we stand on.
  float ledge = ${LEDGE}, slab = ledge + 0.062;
  if (at.y > ledge) {
    vec2 g = vec2(p.x * 13.0, (at.y - slab) * 34.0); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 f = fract(g);
    vec3 brick = mix(vec3(0.07, 0.045, 0.075), vec3(0.2, 0.1, 0.12), chance(floor(g))) * (0.55 + 0.45 * step(0.05, f.x) * step(0.1, f.y));
    // Stone on top, in the last sun.
    vec3 stone = mix(vec3(0.5, 0.31, 0.32), vec3(0.72, 0.46, 0.38), smoothstep(slab, ledge, at.y)) * (0.86 + 0.2 * fbm3(p * vec2(26.0, 60.0))) * (0.82 + 0.4 * near(p.x - sun.x, 0.5));
    stone *= 1.0 - 0.4 * near(fract(p.x * 2.6) - 0.5, 0.008);
    picture = mix(stone, brick * (1.0 - 0.5 * near(at.y - slab, 0.012)), smoothstep(-0.0012, 0.0012, at.y - slab));
    picture += vec3(0.7, 0.42, 0.26) * near(at.y - ledge, 0.003) + vec3(0.25, 0.13, 0.1) * near(at.y - slab, 0.0025);
  }
  // Wires between two poles.
  float hang = 0.0;
  for (int i = 0; i < 2; i++) { float x = (i == 0 ? -1.0 : 1.0) * (0.5 * ratio - 0.022), d = abs(p.x - x) - 0.0068; picture = mix(picture, vec3(0.06, 0.04, 0.07) + vec3(0.32, 0.17, 0.13) * smoothstep(0.004, -0.006, abs(p.x - x + 0.004)) * 0.6, smoothstep(0.0012, -0.0012, d)); }
  float n = floor((spot.y - uWires.x) / uWires.y + 0.5);
  if (n >= 0.0 && n < uWires.z) {
    float y = uWires.x + n * uWires.y + uWires.w * sin(at.x * PI) * sin(uTime * 9.0 + n * 1.3), d = abs(spot.y - y); picture = mix(picture, vec3(0.1, 0.07, 0.11), smoothstep(1.25, 0.45, d) * 0.5);
    float peg = max(abs(abs(p.x) - (0.5 * ratio - 0.034)) - 0.0042, d / uScreen.y - 0.004); picture = mix(picture, vec3(0.75, 0.82, 0.82), smoothstep(0.001, -0.001, peg));
  }
  picture *= 1.0 - 0.28 * smoothstep(0.2, 0.75, dot(at - 0.5, at - 0.5) * 1.6);
  colour = vec4(grain(clamp(picture, 0.0, 1.0)), 1.0);
}`;

export const PIGEON_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y of its feet, size, way (-1 to the left, 1 to the right)
layout(location=1) in vec4 aKind; // flaps (below 0 when it sits), nod, seed, lean
out vec2 vAt;
flat out vec4 vKind;
void main() {
  vec2 at = corner() * vec2(1.6, 1.5) + vec2(0.0, -0.42); vec2 q = vec2(at.x * aSpot.w, at.y); float c = cos(aKind.w), s = sin(aKind.w);
  gl_Position = place(aSpot.xy + mat2(c, s, -s, c) * q * aSpot.z); vAt = vec2(at.x, -at.y); vKind = aKind;
}`;

export const PIGEON_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
float egg(vec2 d, vec2 size) { return (length(d / size) - 1.0) * min(size.x, size.y); }
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float melt(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
void main() {
  float seed = vKind.z, soft = fwidth(vAt.x) * 1.1; bool isFlying = vKind.x >= 0.0; vec2 p = vAt; vec4 sum = vec4(0.0);
  vec3 coat = seed < 0.66 ? vec3(0.17, 0.18, 0.27) : seed < 0.9 ? vec3(0.09, 0.08, 0.13) : seed < 0.985 ? vec3(0.27, 0.14, 0.13) : vec3(0.85, 0.82, 0.82);
  vec2 head = isFlying ? vec2(0.72, 0.52) : vec2(0.36 + vKind.y * 0.24, 0.98 - abs(vKind.y) * 0.5); vec2 chest = isFlying ? vec2(0.3, 0.42) : vec2(0.2, 0.52);
  float body = isFlying ? egg(turn(0.06) * (p - vec2(0.05, 0.4)), vec2(0.62, 0.23)) : egg(turn(-0.62) * (p - vec2(-0.03, 0.45)), vec2(0.6, 0.33));
  vec2 to = head - chest, q = p - chest; float t = clamp(dot(q, to) / dot(to, to), 0.0, 1.0), neck = length(q - to * t) - mix(0.25, 0.13, t), skull = length(p - head) - 0.155;
  float tail = isFlying ? max(abs(p.y - 0.36 + 0.1 * (p.x + 0.6)) - 0.05 - 0.13 * clamp(-p.x - 0.5, 0.0, 0.5), abs(p.x + 0.74) - 0.3) : max(abs((turn(-0.62) * (p - vec2(-0.45, 0.13))).y) - 0.085, abs((turn(-0.62) * (p - vec2(-0.45, 0.13))).x) - 0.34);
  float all = melt(melt(body, neck, 0.12), min(skull, tail), 0.06); vec2 beak = p - head - vec2(0.2, -0.03); float bill = max(abs(beak.y) - 0.045 * clamp((0.11 - beak.x) / 0.2, 0.0, 1.0), abs(beak.x) - 0.1);
  if (!isFlying) { float legs = max(min(abs(p.x - 0.03), abs(p.x + 0.11)) - 0.022, abs(p.y - 0.07) - 0.09); sum = mix(sum, vec4(0.85, 0.3, 0.26, 1.0), smoothstep(soft, -soft, legs)); }
  sum = mix(sum, vec4(0.22, 0.18, 0.2, 1.0), smoothstep(soft, -soft, bill));
  float lit = 0.62 + 0.5 * smoothstep(-0.25, 0.4, p.x * 0.75 - (p.y - 0.5) * 0.35); vec3 skin = coat * lit;
  // Green and purple shine on the neck.
  float shine = smoothstep(0.03, -0.1, neck) * smoothstep(0.95, 0.35, t + 0.1); skin = mix(skin, mix(vec3(0.16, 0.62, 0.42), vec3(0.62, 0.24, 0.62), smoothstep(0.2, 0.75, t + 0.6 * (p.x - 0.25))) * lit, shine * (seed > 0.985 ? 0.15 : 0.72));
  if (!isFlying) {
    vec2 w = turn(-0.62) * (p - vec2(-0.13, 0.42)); float wing = egg(w, vec2(0.5, 0.2)); skin = mix(skin, coat * 1.35 * lit, smoothstep(soft, -soft, wing)); float bars = smoothstep(0.035, 0.02, abs(abs(w.x + 0.17) - 0.07)) * smoothstep(0.0, -0.05, wing); skin = mix(skin, coat * 0.3, bars * step(seed, 0.8)); skin *= 1.0 - 0.3 * smoothstep(0.035, 0.0, abs(wing));
  }
  skin += vec3(1.0, 0.62, 0.3) * smoothstep(-0.07, 0.0, all) * smoothstep(0.0, 0.5, p.x) * 0.5;
  sum = mix(sum, vec4(skin, 1.0), smoothstep(soft, -soft, all));
  float eye = length(p - head - vec2(0.05, 0.03)); sum.rgb = mix(sum.rgb, vec3(1.0, 0.45, 0.1), smoothstep(0.05, 0.035, eye) * sum.a); sum.rgb = mix(sum.rgb, vec3(0.02), smoothstep(0.026, 0.016, eye) * sum.a);
  if (isFlying) {
    // Two wings that beat.
    float beat = sin(vKind.x * 6.283); vec2 root = vec2(0.12, 0.5);
    for (int i = 0; i < 2; i++) {
      float n = float(i); vec2 d = p - root - vec2(0.1 * n - 0.05, 0.0); float long1 = 0.98 * (0.35 + 0.65 * abs(beat)), up = sign(beat); d.y *= up; float along = d.y / long1, mid = -0.14 - 0.32 * along * along + 0.16 * n, wide = 0.31 * sqrt(max(0.0, 1.0 - along)) + 0.02;
      float w = max(abs(d.x - mid) - wide, max(-d.y, d.y - long1)); vec3 plume = coat * (n < 0.5 ? 0.95 : 1.45) * (0.8 + 0.35 * along); plume = mix(plume, coat * 0.35, smoothstep(0.72, 0.95, along)); sum = mix(sum, vec4(plume, 1.0), smoothstep(soft, -soft, w));
    }
  }
  if (sum.a < 0.01) discard;
  colour = vec4(sum.rgb * sum.a, sum.a);
}`;

export const CRUMB_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, seed
out vec2 vAt;
flat out float vSeed;
void main() { vAt = corner() * 1.3; vSeed = aSpot.w; gl_Position = place(aSpot.xy + vec2(0.0, -aSpot.z * 0.5) + vAt * aSpot.z); }`;

/** A crumb of bread, with a brown side. */
export const CRUMB_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in float vSeed;
out vec4 colour;
void main() {
  float way = atan(vAt.y, vAt.x), far = length(vAt), edge = 0.82 + 0.13 * sin(way * 3.0 + vSeed * 40.0) + 0.07 * sin(way * 7.0 + vSeed * 90.0), soft = fwidth(far) + 0.02;
  float solid = smoothstep(soft, -soft, far - edge);
  vec3 bread = mix(vec3(1.0, 0.87, 0.6), vec3(0.72, 0.4, 0.16), smoothstep(0.1, 0.8, vAt.y + 0.35 * sin(vSeed * 30.0))) * (0.9 + 0.2 * smoothstep(0.4, -0.6, vAt.y));
  colour = vec4(bread * solid, solid);
}`;
