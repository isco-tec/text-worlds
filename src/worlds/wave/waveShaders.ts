import { COVER, GRAIN, INK } from '../shared/glsl.js';

/** Inside of a big wave, with the way out far ahead and the words in the wall of water. */
export const WAVE_FRAGMENT = `${COVER}${INK}${GRAIN}
uniform float uBreak; // seconds since the wave broke
const vec2 EYE = vec2(0.63, 0.47);
/** The wall of water: long lines, fine ones, a slow swell, and threads of foam. */
vec4 water(float spin, float deep) {
  vec2 wall = vec2(spin * 2.6, deep * 1.5 - uTime * 0.46); float swell = fbm3(wall * 1.7);
  float lines = fbm(vec2(spin * 11.0 + 0.6 * fbm3(wall * 2.0), deep * 1.6 - uTime * 0.7)), fine = noise(vec2(spin * 64.0, deep * 4.0 - uTime * 1.9));
  return vec4(lines, fine, swell, abs(fbm3(vec2(spin * 7.0 + 0.8 * swell, deep * 2.1 - uTime * 0.62)) - 0.5));
}
/** How much white water covers this place. */
float crash(vec2 p, vec2 spot) {
  float t = uBreak; if (t > 6.0) return 0.0;
  float front = t * 1.75 - length((p - vec2(-0.2, -0.15)) * vec2(0.65, 1.0)), churn = fbm(p * 5.0 + vec2(-t * 2.4, -t * 1.5)) ; float comes = smoothstep(-0.1, 0.12, front + 0.35 * (churn - 0.5));
  float clears = smoothstep(0.85, 2.1, t + 0.9 * (churn - 0.5) - 0.35 * inkAt(spot).b); return comes * (1.0 - clears);
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen; float ratio = uScreen.x / uScreen.y; vec2 p = vec2((at.x - 0.5) * ratio, at.y);
  // It lifts slowly, as the sea does.
  float lift = 0.012 * sin(uTime * 0.7); vec2 eye = vec2(EYE.x * min(ratio / 1.78, 1.0), EYE.y + lift), q = (p - eye) * vec2(0.86, 1.12);
  float far = length(q), way = atan(q.y, q.x), hole = 0.155 + 0.018 * sin(way * 3.0 + uTime * 0.5) + 0.03 * sin(way + 0.6);
  float deep = log(max(far, 0.01) / 0.15), spin = way + deep * 0.62; // the wall turns as it comes closer
  vec4 flow = water(spin, deep); float around = smoothstep(PI - 1.1, PI, way); // so that it closes where the angle starts again
  if (around > 0.0) flow = mix(flow, water(spin - 2.0 * PI, deep), around);
  float lines = flow.x, fine = flow.y, swell = flow.z;
  float over = smoothstep(0.5, -0.9, sin(way)); // 1 above us
  float sun = exp(-abs(sin((way + 2.35) * 0.5)) * 2.1);
  vec3 thin = vec3(0.2, 0.96, 0.76), thick = vec3(0.0, 0.17, 0.27); float clear = clamp(0.62 * sun + 0.5 * exp(-deep * 1.5) + 0.34 * (lines - 0.42) + 0.14 * over, 0.0, 1.0);
  vec3 picture = mix(thick, mix(vec3(0.0, 0.52, 0.55), thin, clear), clear); picture += vec3(0.5, 0.62, 0.36) * pow(max(1e-6, lines - 0.38), 1.5) * (0.35 + 1.3 * sun); picture += vec3(0.75, 1.0, 0.9) * smoothstep(0.72, 0.95, fine) * 0.17 * (0.4 + sun);
  // Threads of foam that are pulled up the wall.
  float lace = flow.w, foam = smoothstep(0.045, 0.0, lace) * smoothstep(0.42, 0.7, swell) ; picture = mix(picture, vec3(0.93, 1.0, 0.99), foam * 0.55 * smoothstep(0.0, 0.6, deep));
  // The way out: sky, sun, and a far beach.
  if (far < hole + 0.04) {
    vec2 o = q / hole; vec3 sky = mix(vec3(1.0, 0.93, 0.72), vec3(0.42, 0.74, 0.96), smoothstep(0.35, -1.0, o.y)); sky += vec3(1.0, 0.85, 0.5) * near(length(o - vec2(-0.2, -0.05)), 0.24) * 0.8; float sea = o.y - 0.3 - 0.02 * sin(o.x * 9.0 + uTime);
    float hill = smoothstep(0.02, -0.02, 0.19 + 0.09 * fbm3(vec2(o.x * 2.6 + 3.0, 1.0)) * -1.0 - o.y + 0.08) * step(o.y, 0.31); sky = mix(sky, vec3(0.42, 0.55, 0.56), hill * 0.75); sky = mix(sky, mix(vec3(0.1, 0.55, 0.62), vec3(1.0, 0.95, 0.75), smoothstep(0.55, 0.9, noise(vec2(o.x * 9.0, o.y * 40.0 - uTime * 2.0))) * near(o.x + 0.2, 0.5)), smoothstep(-0.01, 0.01, sea));
    picture = mix(sky, picture, smoothstep(hole - 0.006, hole + 0.012, far + 0.014 * (noise(vec2(way * 14.0, uTime * 2.0)) - 0.5)));
  }
  picture += vec3(1.0, 0.95, 0.75) * exp(-max(0.0, far - hole) * 7.5) * 0.36;
  // The lip falls in front of us like a curtain of drops, on the right.
  float lip = smoothstep(0.1, 0.0, abs(far - hole * 1.24 - 0.02 * sin(way * 7.0 + uTime * 2.0)) - 0.012) * smoothstep(-0.2, 0.7, cos(way - 0.2)); float torn = fbm(vec2(way * 9.0 - uTime * 1.6, far * 30.0 - uTime * 2.8)); picture = mix(picture, vec3(0.97, 1.0, 1.0), smoothstep(0.35, 0.62, torn + 0.3 * lip) * lip * 0.9);
  // Water below that rushes to us.
  float down = at.y - 0.86 - 0.02 * sin(p.x * 5.0 + uTime * 0.8); if (down > 0.0) { vec2 g = vec2(p.x / (down + 0.12) * 0.5, 1.4 / (down + 0.12) + uTime * 1.4); float w = fbm(g), glint = smoothstep(0.62, 0.8, w); picture = mix(picture, mix(vec3(0.0, 0.3, 0.36), vec3(0.2, 0.72, 0.68), w), smoothstep(0.0, 0.05, down) * 0.8); picture += vec3(0.95, 1.0, 0.9) * glint * 0.5 * smoothstep(0.0, 0.04, down); picture = mix(picture, vec3(0.95, 1.0, 1.0), near(down - 0.02 - 0.02 * fbm3(p * 6.0 + uTime * vec2(-0.8, 0.0)), 0.022) * smoothstep(0.42, 0.75, fbm(p * vec2(11.0, 26.0) + uTime * vec2(-1.3, 0.0))) * 0.75); }
  // The words are in the water, and swim a little with it.
  vec2 swim = vec2(noise(spot / uFont * 7.0 + vec2(uTime * 0.5, -uTime * 0.4)), noise(spot / uFont * 7.0 + vec2(5.0 + uTime * 0.4, uTime * 0.45))) - 0.5; float born = smoothstep(0.0, 1.0, (uAge - 0.4 - inkAt(spot).b * 1.0) / 1.4); vec2 moved = spot + swim * uFont * (0.03 + 0.25 * (1.0 - born)) + vec2(0.0, 0.012 * uFont * sin(spot.x / uFont * 2.2 - uTime * 1.5));
  for (int i = 0; i < 4; i++) { vec2 d = spot - uTaps[i].xy; float r = length(d) / uFont, age = uTaps[i].z; moved += d / (r * uFont + 1.0) * sin((r - age * 0.8) * 34.0) * near(r - age * 0.8, 0.16) * exp(-age * 1.6) * uFont * 0.05; }
  float depth = words(moved) / uFont; vec2 deeper = inward(moved, uFont * 0.012); float solid = sharp(depth * uFont) * born;
  float shade = smoothstep(-0.05, 0.02, words(moved - vec2(-0.014, 0.024) * uFont) / uFont); picture *= 1.0 - 0.5 * shade * born * (1.0 - solid) - 0.2 * smoothstep(-0.16, 0.0, depth) * born * (1.0 - solid);
  if (solid > 0.0) {
    // Lit water with the net of light in it, and foam around the edge.
    float net = pow(1.0 - abs(2.0 * fbm3(moved / uFont * 8.0 + vec2(uTime * 0.3, -uTime * 0.45) + swim) - 1.0), 5.0), round = clamp(depth / 0.055, 0.0, 1.0); vec3 facing = normalize(vec3(-deeper * (1.0 - round) * 1.5 - swim * 0.5, 0.85)); float lamp = max(0.0, dot(facing, normalize(vec3(0.35, -0.7, 0.6))));
    vec3 water = mix(vec3(0.72, 0.98, 0.9), vec3(1.0, 1.0, 0.93), lamp) * (0.74 + 0.32 * lamp) + vec3(0.2, 0.2, 0.1) * net; water = mix(water, picture * 1.3 + 0.12, 0.13 + 0.1 * (1.0 - lines)); water += vec3(1.0) * pow(lamp, 26.0) * 0.4;
    float froth = smoothstep(0.022, 0.0, depth + 0.02 * (noise(moved / uFont * 46.0 - uTime * 0.6) - 0.5)); water = mix(water, vec3(1.0), froth * 0.9); picture = mix(picture, water, solid * 0.96);
  }
  // White water when it breaks.
  float white = crash(p, spot); if (white > 0.0) { float a = fbm(p * 6.0 + vec2(-uTime * 2.2, -uTime * 1.4)), b = fbm(p * 13.0 + vec2(-uTime * 3.0, -uTime * 1.0) + a * 2.0); vec3 froth = mix(vec3(0.42, 0.74, 0.76), vec3(1.0), smoothstep(0.2, 0.62, 0.55 * a + 0.55 * b)); picture = mix(picture, froth, smoothstep(0.05, 0.6, white)); }
  // Spray in the air.
  for (int i = 0; i < 3; i++) { float n = float(i), scale = 11.0 + 9.0 * n; vec2 g = (p - eye) / (1.0 + 0.0 * n) * scale; g -= normalize(p - eye + 1e-4) * uTime * (0.9 + 0.5 * n); g += vec2(0.0, uTime * 0.6) + n * 4.1; vec2 c = floor(g); float k = chance(c), r = length(fract(g) - 0.25 - 0.5 * chance2(c)); picture += vec3(0.9, 1.0, 0.96) * smoothstep(0.085, 0.03, r) * step(0.87 - 0.35 * min(1.0, exp(-uBreak * 0.8) * 1.3), k) * 0.42; }
  picture *= 1.0 - 0.36 * smoothstep(0.16, 0.75, dot(at - 0.5, at - 0.5) * 1.7);
  colour = vec4(grain(clamp(picture, 0.0, 1.0)), 1.0);
}`;
