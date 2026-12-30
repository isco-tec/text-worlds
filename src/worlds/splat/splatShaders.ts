import { COVER, CROWD, GRAIN, INK } from '../shared/glsl.js';

/** Balls that can hit the wall in one frame. */
export const HITS = 6;

/** Wet paint: its color, and how thick it is. It runs down where it is thick. */
export const PAINT_FRAGMENT = `${COVER}${INK}
uniform sampler2D uPaint;
uniform vec4 uHits[${HITS}]; // x, y, size, seed (size below 0: a ball that paints outside of the words)
uniform vec4 uTints[${HITS}];
uniform float uStep, uMend, uCell;
uniform vec4 uColours[5];
/** Some places let more paint run than others, so it runs in drips. */
float slip(vec2 spot) { float n = noise(vec2(spot.x / uFont * 21.0, 3.0)), wide = noise(vec2(spot.x / uFont * 6.0, 8.0)); return smoothstep(0.52, 0.9, n) * smoothstep(0.3, 0.7, wide); }
float runs(float high, vec2 spot) { return clamp((high - 0.62) * (0.35 + 9.0 * slip(spot)) * uStep * 5.0, 0.0, 0.42) * max(high, 0.0); }
/** The shape of a splash: a blob with arms, and drops around it. */
float splash(vec2 d, float size, float seed) {
  float far = length(d) / size, way = atan(d.y, d.x);
  float arms = 0.72 + 0.16 * sin(way * 5.0 + seed * 40.0) + 0.13 * sin(way * 9.0 - seed * 70.0) + 0.1 * sin(way * 17.0 + seed * 23.0);
  float body = smoothstep(arms, arms - 0.16, far);
  float sector = floor((way / 6.2832 + 0.5) * 15.0), n = chance(vec2(sector, seed * 91.0)), mid = (sector + 0.5) / 15.0 * 6.2832 - 3.1416;
  float out1 = 0.95 + 0.75 * n; vec2 drop = vec2(cos(mid), sin(mid)) * out1;
  float r = 0.035 + 0.075 * chance(vec2(sector, seed * 17.0));
  vec2 q = d / size - drop; float along = dot(q, normalize(drop)); q -= normalize(drop) * clamp(along, -r * 1.6, 0.0);
  return max(body * (0.8 + 0.35 * (1.0 - far)), smoothstep(r, r * 0.55, length(q)) * 0.8 * step(0.25, n));
}
void main() {
  vec2 spot = spotAt(); vec4 ink = inkAt(spot);
  vec2 up = vec2(0.0, uCell / uScreen.y);
  vec4 here = texture(uPaint, vAt), above = texture(uPaint, vAt + up);
  float leaves = runs(here.a, spot), comes = runs(above.a, spot - vec2(0.0, uCell));
  float high = here.a - leaves + comes;
  vec3 tint = mix(here.rgb, above.rgb, clamp(comes / max(high, 0.001) * 1.6, 0.0, 1.0));
  // It smooths itself out while it is wet.
  float side = 0.5 * (texture(uPaint, vAt + up.yx).a + texture(uPaint, vAt - up.yx).a);
  if (high > 0.3 && side > 0.25) high = mix(high, side, 0.06);
  float wobble = (noise(spot / uFont * 19.0) - 0.5) * 0.028 + (noise(spot / uFont * 47.0) - 0.5) * 0.011;
  float depth = words(spot) / uFont + wobble, inside = smoothstep(-0.006, 0.008, depth);
  // Paint outside of the words dries and fades into the wall.
  high -= uStep * (1.0 - inside) * (0.05 + 0.1 * smoothstep(0.02, 0.12, -depth));
  vec3 own = uColours[int(mod(floor(ink.g + 0.5), 5.0))].rgb;
  if (uMend > 0.0) {
    float goal = 0.66 * inside;
    high += max(0.0, goal - high) * min(1.0, uStep * 3.5) * uMend;
    tint = mix(tint, own, inside * min(1.0, uStep * 2.2 * uMend));
  }
  for (int i = 0; i < ${HITS}; i++) {
    vec4 h = uHits[i]; if (h.z == 0.0) continue;
    float size = abs(h.z), hit = splash(spot - h.xy, size, h.w), far = length(spot - h.xy) / size;
    if (h.z > 0.0) {
      // A ball for the words fills the letter, and only a few drops land beside it.
      float in1 = inside * smoothstep(1.25, 0.95, far + wobble * 6.0);
      hit = max(in1 * 0.95, hit * step(0.58, chance(floor(atan(spot.y - h.y, spot.x - h.x) * 2.4 + h.w * 60.0) + h.w)) * smoothstep(0.0, -0.05, depth) * step(0.85, far));
    }
    if (hit > 0.02) { tint = mix(tint, uTints[i].rgb, smoothstep(0.02, 0.3, hit)); high = max(high, hit * (h.z > 0.0 ? 0.92 : 1.05)); }
  }
  colour = vec4(tint, clamp(high, 0.0, 1.6));
}`;

export const WALL_FRAGMENT = `${COVER}${GRAIN}
uniform sampler2D uPaint;
uniform float uCell;
uniform vec4 uColours[5];
/** Old paint on the floor and low on the wall. */
vec4 stains(vec2 at, float scale, float many) {
  vec2 g = at * scale, id = floor(g); vec4 sum = vec4(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = id + vec2(x, y); float n = chance(c + scale), size = 0.06 + 0.32 * n * n * n;
    if (n < 1.0 - many) continue;
    vec2 d = g - c - chance2(c + 5.0); float way = atan(d.y, d.x), r = length(d) * (1.0 + 0.1 * sin(way * 3.0 + n * 40.0) + 0.07 * sin(way * 7.0 + n * 90.0) + 0.35 * (noise(vec2(way * 3.0, n * 50.0)) - 0.5));
    float dot1 = smoothstep(size, size * 0.86, r);
    sum = mix(sum, vec4(uColours[int(fract(n * 37.0) * 5.0)].rgb, 1.0), dot1);
  }
  return sum;
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen; float ratio = uScreen.x / uScreen.y; vec2 p = vec2((at.x - 0.5) * ratio, at.y);
  float ground = 0.87;
  // A white wall in the light of a big window on the left.
  float plaster = fbm(p * 9.0) * 0.5 + noise(p * 130.0) * 0.18;
  vec3 wall = vec3(0.985, 0.975, 0.955) * (0.93 + 0.1 * plaster) * (1.0 - 0.17 * smoothstep(-0.5, 1.1, p.x + 0.35 * at.y));
  vec2 w = turn(0.13) * (p - vec2(-0.32, 0.3)); w.x += w.y * 0.35;
  float window = smoothstep(0.012, -0.012, abs(w.x) - 0.42) * smoothstep(0.012, -0.012, abs(w.y) - 0.4) * smoothstep(0.006, 0.014, abs(fract(w.x * 2.4 + 0.5) - 0.5) * 0.42) * smoothstep(0.006, 0.014, abs(fract(w.y * 2.5 + 0.5) - 0.5) * 0.4);
  wall += vec3(0.09, 0.075, 0.045) * window;
  vec4 old = stains(p + 3.0, 7.0, 0.3);
  wall = mix(wall, old.rgb * 0.9, old.a * 0.4 * smoothstep(0.5, 0.95, at.y));
  vec3 picture = wall;
  if (at.y > ground) {
    float away = 0.2 / (at.y - ground + 0.06); vec2 g = vec2(p.x * away * 2.0, away * 2.4);
    picture = vec3(0.56, 0.55, 0.54) * (0.72 + 0.35 * fbm(g * 3.0));
    vec4 a = stains(g + 1.0, 2.4, 0.62), b = stains(g + 9.0, 5.5, 0.5);
    picture = mix(picture, a.rgb * 0.8, a.a * 0.88); picture = mix(picture, b.rgb * 0.85, b.a * 0.9);
    picture *= 0.74 + 0.26 * smoothstep(0.0, 0.05, at.y - ground);
  }
  vec4 paint = texture(uPaint, vAt); vec2 e = vec2(uCell * 0.9, 0.0) / uScreen.xy, f = vec2(0.0, uCell * 0.9) / uScreen.xy;
  vec2 slope = vec2(texture(uPaint, vAt + e).a - texture(uPaint, vAt - e).a, texture(uPaint, vAt - f).a - texture(uPaint, vAt + f).a);
  // Its shadow on the wall.
  vec2 off = vec2(-0.017, 0.026) * uFont / uScreen;
  float shade = smoothstep(0.1, 0.55, texture(uPaint, vAt + off).a) * 0.6 + smoothstep(0.1, 0.55, texture(uPaint, vAt + off * 0.45).a) * 0.4;
  picture *= 1.0 - 0.36 * shade;
  float solid = smoothstep(0.16, 0.24, paint.a);
  vec3 facing = normalize(vec3(-slope * 2.1 - (noise(spot / uFont * 9.0) - 0.5) * 0.12, 1.0));
  float sun = max(0.0, dot(facing, normalize(vec3(-0.55, -0.6, 0.62))));
  vec3 wet = pow(max(paint.rgb, 1e-6), vec3(1.35)) * (0.5 + 0.95 * sun);
  // Shiny: it mirrors the window.
  vec3 back = reflect(vec3(0.0, 0.0, -1.0), facing); vec2 m = back.xy - vec2(-0.62, -0.56);
  float shine = smoothstep(0.3, 0.2, abs(m.x)) * smoothstep(0.27, 0.17, abs(m.y)) * smoothstep(0.015, 0.05, abs(m.x)) * step(0.03, length(slope));
  wet += vec3(1.0, 0.98, 0.94) * shine * 0.8 + vec3(0.7, 0.8, 1.0) * pow(1.0 - facing.z, 2.0) * 0.35;
  picture = mix(picture, wet, solid);
  picture *= 1.0 - 0.22 * smoothstep(0.2, 0.75, dot(at - 0.5, at - 0.5) * 1.6);
  colour = vec4(grain(picture), 1.0);
}`;

export const BALL_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, turn
layout(location=1) in vec4 aKind; // red, green, blue, strength (below 0: its shadow)
out vec2 vAt;
flat out vec4 vKind;
void main() { vAt = corner(); gl_Position = place(aSpot.xy + vAt * aSpot.z); vKind = aKind; }`;

export const BALL_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
void main() {
  float far = length(vAt);
  if (vKind.w < 0.0) { colour = vec4(0.0, 0.0, 0.0, smoothstep(1.0, 0.2, far) * -vKind.w); return; }
  float solid = smoothstep(1.0, 0.95, far) * vKind.w; vec3 n = vec3(vAt, sqrt(max(0.0, 1.0 - far * far)));
  float sun = max(0.0, dot(n, normalize(vec3(-0.5, -0.6, 0.6))));
  vec3 light = vKind.rgb * (0.3 + 0.8 * sun) + vec3(1.0) * pow(sun, 24.0) * 0.85;
  colour = vec4(light * solid, solid);
}`;
