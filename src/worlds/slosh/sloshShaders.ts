import { COVER, GRAIN, INK } from '../shared/glsl.js';

export const SLOSH_FRAGMENT = `${COVER}${INK}${GRAIN}
uniform sampler2D uGlasses; // a column for each letter
uniform vec4 uShelves; // where the glasses stand, from the lowest
const vec3 RED = vec3(0.98, 0.13, 0.25), ORANGE = vec3(1.0, 0.45, 0.06), YELLOW = vec3(1.0, 0.8, 0.12), GREEN = vec3(0.24, 0.8, 0.3);
const vec3 TEAL = vec3(0.02, 0.72, 0.76), BLUE = vec3(0.12, 0.36, 0.95), VIOLET = vec3(0.5, 0.2, 0.92), PINK = vec3(1.0, 0.36, 0.66);
void drinks(float letter, out vec3 low, out vec3 middle, out vec3 high) {
  float k = mod(letter, 5.0);
  if (k < 0.5) { low = RED; middle = ORANGE; high = YELLOW; }
  else if (k < 1.5) { low = VIOLET; middle = BLUE; high = TEAL; }
  else if (k < 2.5) { low = PINK; middle = YELLOW; high = GREEN; }
  else if (k < 3.5) { low = BLUE; middle = VIOLET; high = PINK; }
  else { low = TEAL; middle = GREEN; high = YELLOW; }
}
vec4 glassOf(float letter, int row) { return texelFetch(uGlasses, ivec2(int(letter), row), 0); }
/** The color of what is in the glass here, and how much of it there is. */
vec4 drink(vec2 spot, float letter, float depth, out float foamy, out float top) {
  vec4 swing = glassOf(letter, 0), box = glassOf(letter, 1), more = glassOf(letter, 2);
  float x = (spot.x - 0.5 * (box.x + box.y)) / uFont, tall = (box.w - box.z) / uFont, up = (box.w - spot.y) / uFont, shake = more.x;
  float ripple = shake * 0.02 * (sin(x * 26.0 - uTime * 11.0) + 0.6 * sin(x * 47.0 + uTime * 15.0)) + 0.0022 * sin(x * 19.0 + uTime * 2.0);
  top = swing.z * tall * 0.93 + swing.x * x + ripple - up;
  float mixed = swing.w, curl = (fbm3(vec2(x * 7.0 + uTime * 0.3, up * 7.0 - uTime * 0.2) + mixed * 2.0) - 0.45) * (0.02 + 0.5 * mixed), soft = 0.006 + 0.2 * mixed;
  float a = swing.z * tall * 0.33 + swing.y * x * 0.55 + curl - up, b = swing.z * tall * 0.64 + swing.y * x * 0.8 - curl * 0.8 - up;
  vec3 low, middle, high; drinks(letter, low, middle, high);
  vec3 tint = mix(high, middle, smoothstep(-soft, soft, b)); tint = mix(tint, low, smoothstep(-soft, soft, a));
  // Where two layers touch, light catches.
  tint += 0.22 * (near(b, 0.004) + near(a, 0.004)) * (1.0 - mixed);
  foamy = smoothstep(0.0, 0.006, top + more.y * 0.075 * (0.7 + 0.5 * noise(vec2(x * 20.0, uTime * 0.6)))) * (1.0 - smoothstep(-0.004, 0.004, top)) * step(0.02, more.y);
  return vec4(tint, smoothstep(-0.0025, 0.0025, top));
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen; float ratio = uScreen.x / uScreen.y; vec2 p = vec2((at.x - 0.5) * ratio, at.y);
  float shelf = uShelves.x / uScreen.y;
  // A kitchen in the morning, far out of focus.
  vec3 room = mix(vec3(0.93, 0.85, 0.72), vec3(0.7, 0.79, 0.8), smoothstep(-0.8, 0.9, p.x + 0.2 * at.y));
  float pane = smoothstep(0.05, -0.05, abs(p.x + 0.46) - 0.27) * smoothstep(0.05, -0.05, abs(at.y - 0.2) - 0.27) * smoothstep(0.0, 0.05, abs(p.x + 0.46)) ;
  room = mix(room, vec3(1.0, 0.99, 0.94), pane * 0.8); room += vec3(0.16, 0.12, 0.04) * exp(-length(p - vec2(-0.46, 0.15)) * 2.6);
  for (int i = 0; i < 7; i++) {
    float n = float(i), x = 0.25 + n * 0.105, high = 0.055 + 0.055 * chance(n + 3.0); vec3 pot = 0.5 + 0.5 * cos(6.28 * (chance(n + 1.0) + vec3(0.0, 0.33, 0.67)));
    float jar = smoothstep(0.022, -0.022, abs(p.x - x) - 0.034) * smoothstep(0.022, -0.022, abs(at.y - 0.27 + high) - high);
    room = mix(room, mix(vec3(0.9), pot, 0.42), jar * 0.75);
  }
  room = mix(room, vec3(0.72, 0.58, 0.44), smoothstep(0.018, 0.0, abs(at.y - 0.285) - 0.006) * smoothstep(0.12, 0.2, p.x) * 0.7);
  float leaf = fbm3(vec2(p.x * 7.0, at.y * 6.0) + 0.1 * sin(uTime * 0.4)); room = mix(room, vec3(0.5, 0.7, 0.42), smoothstep(0.55, 0.75, leaf + 0.9 * (-p.x - 0.72)) * 0.5);
  vec3 picture = room;
  vec4 ink = inkAt(spot); float letter = floor(ink.g + 0.5), depth = words(spot) / uFont, foamy, top;
  float full = smoothstep(0.0, 0.9, uAge);
  if (at.y > shelf) {
    // Marble, which mirrors the glasses and holds their colored light.
    float down = at.y - shelf, wave = 0.25 * fbm(p * 2.3 + 2.0), vein = smoothstep(0.045, 0.0, abs(fbm(p * vec2(2.4, 5.0) + wave * 3.0) - 0.5));
    picture = vec3(0.95, 0.94, 0.93) - 0.13 * vein - 0.05 * fbm3(p * 9.0);
    picture *= 0.93 + 0.1 * smoothstep(0.0, 0.3, down);
    vec2 mirror = vec2(spot.x, 2.0 * uShelves.x - spot.y - uFont * 0.01); float md = words(mirror) / uFont, ml = floor(inkAt(mirror).g + 0.5);
    vec4 seen = drink(mirror, ml, md, foamy, top);
    picture = mix(picture, mix(vec3(0.9, 0.95, 0.96), seen.rgb, seen.a), smoothstep(-0.02, 0.03, md) * 0.42 * exp(-down * 8.0));
    // The light goes through the glass and lies on the marble, long and bent to the right.
    vec2 cast1 = vec2(spot.x - down * uScreen.y * 0.75, uShelves.x - down * uScreen.y * 2.1); float cd = words(cast1) / uFont, cl = floor(inkAt(cast1).g + 0.5);
    vec4 thrown = drink(cast1, cl, cd, foamy, top); float inside = smoothstep(-0.03, 0.04, cd);
    float dance = pow(0.5 + 0.5 * sin(fbm3(cast1 / uFont * 11.0 + uTime * 0.4) * 21.0), 5.0);
    picture *= 1.0 - inside * (1.0 - mix(vec3(0.86), thrown.rgb, thrown.a * 0.8)) * 0.62 * exp(-down * 1.6);
    picture += mix(vec3(0.5), thrown.rgb, thrown.a) * dance * inside * 0.42 * exp(-down * 1.6);
    picture *= 1.0 - 0.32 * exp(-down * 46.0) * smoothstep(-0.12, 0.02, words(vec2(spot.x, uShelves.x - uFont * 0.02)) / uFont);
  }
  // Shelves of glass for the lines above.
  for (int i = 1; i < 4; i++) if (uShelves[i] > 0.0) {
    float d = (spot.y - uShelves[i]) / uFont; picture = mix(picture, vec3(0.72, 0.88, 0.88), smoothstep(0.0, 0.004, d) * smoothstep(0.034, 0.03, d) * 0.75);
    picture += vec3(0.4) * near(d - 0.004, 0.003);
  }
  picture *= 1.0 - 0.12 * exp(min(depth, 0.0) * 34.0) * step(depth, 0.0);
  // Paint poured from above.
  vec4 state = glassOf(letter, 0), box = glassOf(letter, 1), more = glassOf(letter, 2);
  if (more.w > 0.0 && depth < 0.0 && spot.y < box.w) {
    float x = (spot.x - more.z) / uFont + 0.004 * sin(spot.y * 0.05 - uTime * 20.0), wide = 0.014 * more.w; vec3 a, b, c; drinks(letter, a, b, c);
    float stream = smoothstep(wide, wide * 0.7, abs(x)) * step(spot.y, box.z + uFont * 0.2);
    vec3 falls = state.z < 0.33 ? a : state.z < 0.64 ? b : c;
    picture = mix(picture, falls * (0.75 + 0.4 * smoothstep(-wide, wide, -x)) + 0.4 * near(x + wide * 0.4, wide * 0.2), stream);
  }
  if (depth > -0.012) {
    vec2 deeper = inward(spot, uFont * 0.008); float round = clamp(depth / 0.055, 0.0, 1.0);
    vec3 facing = normalize(vec3(-deeper * (1.0 - round) * 1.7, 0.55 + round));
    // An empty glass bends the room, and is a little green.
    vec3 body = mix(room, vec3(0.82, 0.93, 0.93), 0.35) * (0.8 + 0.25 * round);
    vec4 full1 = drink(spot, letter, depth, foamy, top); float wall = smoothstep(0.009, 0.013, depth);
    vec3 wet = full1.rgb * (0.66 + 0.5 * round) + full1.rgb * 0.35 * smoothstep(0.2, 0.9, dot(facing.xy, vec2(0.7, 0.7)) + 0.5);
    // Bubbles go up in it.
    vec2 g = vec2(spot.x, spot.y + uTime * uFont * 0.11) / uFont * 27.0, id = floor(g); float n = chance(id), r = 0.09 + 0.16 * n; vec2 bd = fract(g) - 0.5 - 0.22 * vec2(sin(uTime * 2.0 + n * 40.0), 0.0);
    float bubble = step(0.72 - 0.35 * more.x, n) * smoothstep(0.05, 0.0, abs(length(bd) - r) - 0.02); wet += bubble * 0.38;
    wet = mix(wet, full1.rgb * 0.35 + 0.72, near(top, 0.005) * 0.65);
    body = mix(body, wet, full1.a * wall);
    vec2 fg = spot / uFont * 62.0; float foam = 0.86 + 0.14 * smoothstep(0.5, 0.2, length(fract(fg) - 0.3 - 0.4 * chance2(floor(fg))));
    body = mix(body, mix(full1.rgb, vec3(1.0), 0.8) * foam, foamy * wall);
    // Thick glass: a bright line, a dark line, and long highlights.
    body *= 1.0 - 0.3 * near(depth - 0.0105, 0.004);
    body += vec3(1.0) * near(depth - 0.004, 0.0035) * (0.22 + 0.5 * max(0.0, dot(facing.xy, normalize(vec2(-0.7, -0.7)))));
    float shine = smoothstep(0.35, 0.8, dot(normalize(deeper + 1e-4), normalize(vec2(0.8, 0.55)))) * near(depth - 0.028, 0.0065);
    body += vec3(1.0) * shine * 0.75;
    body += vec3(1.0, 0.97, 0.9) * smoothstep(0.5, 0.95, dot(normalize(deeper + 1e-4), normalize(vec2(-0.8, -0.5)))) * near(depth - 0.021, 0.004) * 0.42;
    picture = mix(picture, body, sharp((depth + 0.004) * uFont) * full);
  }
  picture *= 1.0 - 0.17 * smoothstep(0.2, 0.75, dot(at - 0.5, at - 0.5) * 1.6);
  colour = vec4(grain(clamp(picture, 0.0, 1.0)), 1.0);
}`;

export const SPLASH_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
void main() {
  float far = length(vAt), solid = smoothstep(1.0, 0.85, far) * vKind.z;
  vec3 tint = 0.52 + 0.48 * cos(6.283 * (floor(vKind.x * 6.0) / 6.0 + vec3(0.0, 0.33, 0.67)));
  vec3 light = tint * (0.75 + 0.45 * smoothstep(0.4, -0.8, vAt.x + vAt.y)) + smoothstep(0.35, 0.15, length(vAt + 0.35));
  colour = vec4(light * solid, solid * 0.94);
}`;
