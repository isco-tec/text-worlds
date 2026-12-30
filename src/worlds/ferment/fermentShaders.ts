import { COVER, CROWD, GRAIN, INK } from '../shared/glsl.js';

/** A big jar at the window: cloudy brine, cabbage, chili and garlic, and words of dough. */
export const JAR_FRAGMENT = `${COVER}${INK}${GRAIN}
uniform float uTop, uFizz, uLid; // height of the brine, how wild it is, how far the lid jumped
vec2 aside(vec2 g, vec2 c, float n) { return g - c - 0.25 - 0.5 * chance2(c + n); }
/** Slices and strips that hang in the brine. The last number says how solid it is. */
vec4 pickles(vec2 p, float scale, float n) {
  vec2 g = p * scale + vec2(0.05 * sin(uTime * 0.3 + n * 2.0), 0.06 * sin(uTime * 0.4 + n) - uFizz * 0.12) + n * 5.3, id = floor(g); vec4 sum = vec4(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = id + vec2(x, y); float k = chance(c + n * 3.1), turned = k * 40.0 + 0.25 * sin(uTime * 0.5 + k * 30.0) + uFizz * 1.4 * sin(uTime * 5.0 + k * 50.0);
    vec2 d = turn(turned) * aside(g, c, n); vec4 one = vec4(0.0); float soft = 0.022;
    if (k < 0.42) {
      // A strip of cabbage, pale in the middle, green at the edge.
      d.y += 0.13 * sin(d.x * 6.0 + k * 30.0); float wide = 0.062 + 0.03 * sin(d.x * 17.0 + k * 9.0), e = max(abs(d.y) - wide, abs(d.x) - 0.44);
      float vein = near(d.y, 0.012) + 0.5 * near(fract(d.x * 5.0 + abs(d.y) * 6.0) - 0.5, 0.08);
      one = vec4(mix(vec3(0.93, 0.91, 0.62), vec3(0.62, 0.74, 0.3), smoothstep(0.3, 1.0, abs(d.y) / wide)) + 0.09 * vein, smoothstep(soft, -soft, e) * 0.9);
    } else if (k < 0.62) {
      // A ring of chili with its seeds.
      float r = length(d * vec2(1.0, 1.35)), e = abs(r - 0.165) - 0.038; one = vec4(vec3(0.9, 0.1, 0.05) + 0.35 * near(r - 0.185, 0.012), smoothstep(soft, -soft, e));
      float s = atan(d.y, d.x) / 6.283 * 5.0; vec2 sd = vec2((fract(s) - 0.5) * 0.5 * r * 2.4, r - 0.085); float seed = smoothstep(0.034, 0.02, length(sd)); one = mix(one, vec4(0.98, 0.88, 0.56, 1.0), seed);
    } else if (k < 0.74) {
      // Half a clove of garlic.
      float wide = 0.135 * sqrt(max(0.0, 1.0 - pow((d.x + 0.02) / 0.23, 2.0))) * (1.0 - 0.9 * d.x), e = abs(d.y) - wide;
      one = vec4(vec3(0.99, 0.96, 0.86) - 0.12 * near(e + 0.02, 0.016) - 0.08 * near(d.y, 0.012), smoothstep(soft, -soft, abs(d.x + 0.02) < 0.23 ? e : 1.0));
    } else if (k < 0.86) {
      float r = length(d) - 0.05; one = vec4(vec3(0.17, 0.11, 0.07) + 0.2 * smoothstep(0.0, -0.05, length(d + 0.018) - 0.02), smoothstep(soft, -soft, r));
    } else {
      // A sprig of dill.
      float stem = near(d.y, 0.013) * step(abs(d.x), 0.42), leaves = near(fract(d.x * 11.0 - abs(d.y) * 7.0) - 0.5, 0.17) * smoothstep(0.17, 0.12, abs(d.y) + 0.12 * abs(d.x)) * step(abs(d.x), 0.4);
      one = vec4(0.32, 0.5, 0.14, max(stem, leaves) * 0.9);
    }
    one.rgb *= 0.78 + 0.32 * smoothstep(0.25, -0.25, d.y); sum = mix(sum, vec4(one.rgb, 1.0), one.a);
  }
  return sum;
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen; float ratio = uScreen.x / uScreen.y, small = min(uScreen.x, uScreen.y); vec2 p = vec2((at.x - 0.5) * ratio, at.y);
  // The kitchen behind.
  vec3 room = mix(vec3(0.62, 0.47, 0.31), vec3(0.24, 0.17, 0.12), smoothstep(0.0, 1.1, length(p - vec2(-0.5, 0.15))));
  room = mix(room, vec3(1.0, 0.95, 0.8), smoothstep(0.06, -0.06, max(abs(p.x + 0.45) - 0.4, abs(at.y - 0.3) - 0.36)) * smoothstep(0.0, 0.05, abs(p.x + 0.45)) * 0.85);
  // The jar, a little narrower at its neck.
  float edge = 0.5 * ratio - 0.035, x = p.x / edge, wall = 1.0 - abs(x);
  float slosh = 0.004 * sin(p.x * 9.0 + uTime * 1.7) + uFizz * 0.016 * sin(p.x * 15.0 - uTime * 9.0), top = uTop + slosh, down = at.y - top;
  vec3 picture = room;
  if (wall > 0.0) {
    vec2 bent = vec2(p.x * (1.0 - 0.12 * pow(abs(x), 6.0)), at.y);
    vec3 glass = mix(room, vec3(0.86, 0.9, 0.82), 0.22);
    float sun = exp(-length((bent - vec2(-0.5, 0.25)) * vec2(0.75, 1.0)) * 1.25), cloud = fbm(bent * 3.2 + vec2(uTime * 0.03, uTime * 0.02));
    vec3 brine = mix(vec3(0.5, 0.34, 0.07), vec3(1.0, 0.86, 0.4), sun) * (0.68 + 0.5 * cloud);
    brine = mix(brine, vec3(0.36, 0.2, 0.05), smoothstep(0.1, 0.9, down) * 0.55);
    // Three layers of pickles, the further ones pale in the cloudy water.
    for (int i = 0; i < 3; i++) {
      float n = float(i); vec4 bits = pickles(bent, 8.5 - 2.1 * n, n + 1.0); float clear = 0.24 + 0.22 * n;
      float crowd1 = smoothstep(-0.02, 0.06, down) ;
      brine = mix(brine, bits.rgb * (0.55 + 0.75 * sun), bits.a * clear * crowd1);
    }
    // Light that falls through the water.
    float ray = fbm3(vec2((bent.x + at.y * 0.55) * 7.0, uTime * 0.08)); brine += vec3(0.42, 0.32, 0.1) * smoothstep(0.5, 0.8, ray) * sun * 0.7;
    float wet = smoothstep(0.0, 0.003, down);
    picture = mix(glass, brine, wet);
    // Foam on top, with bubbles of all sizes.
    float thick = 0.012 + 0.012 * noise(vec2(p.x * 9.0, uTime * 0.2)) + uFizz * 0.14 * (0.65 + 0.6 * noise(vec2(p.x * 5.0, uTime * 0.9))), foam = smoothstep(thick, thick - 0.004, -down) * smoothstep(0.014, 0.006, down);
    if (foam > 0.0) {
      vec3 froth = vec3(0.95, 0.88, 0.68) * 0.86;
      for (int i = 0; i < 2; i++) { vec2 g = vec2(p.x, at.y + uFizz * uTime * 0.02) * (46.0 + 44.0 * float(i)), c = floor(g); float r = length(fract(g) - 0.3 - 0.4 * chance2(c)); froth += 0.16 * near(r - 0.27, 0.06) - 0.1 * smoothstep(0.25, 0.1, r); }
      picture = mix(picture, froth, foam * 0.95);
    }
    picture += vec3(0.5, 0.42, 0.25) * near(down, 0.0022) * 0.5;
    // The words: dough that grows and breathes.
    vec4 ink = inkAt(spot); float born = smoothstep(0.0, 1.0, (uAge - 0.5 - ink.b * 1.5) / 1.4), breath = 0.006 * sin(uTime * 1.5 + ink.g * 1.7) + 0.02 * uFizz * sin(uTime * 7.0 + ink.g);
    float lump = (noise(spot / uFont * 13.0 + uTime * 0.12) - 0.5) * 0.022, depth = words(spot) / uFont + lump + breath - (1.0 - born) * 0.1;
    float shade = smoothstep(-0.09, 0.02, words(spot - vec2(0.02, 0.035) * uFont) / uFont); picture *= 1.0 - 0.42 * shade * born;
    vec2 deeper = inward(spot, uFont * 0.012); vec2 bump = vec2(noise(spot / uFont * 13.0 + uTime * 0.12 + vec2(0.35, 0.0)), noise(spot / uFont * 13.0 + uTime * 0.12 + vec2(0.0, 0.35))) - noise(spot / uFont * 13.0 + uTime * 0.12);
    float round = clamp(depth / 0.066, 0.0, 1.0); vec3 facing = normalize(vec3(-deeper * (1.0 - round) * 1.5 - bump * 0.75, 0.7 + 0.3 * round));
    // Holes where bubbles burst, and small ones under the skin.
    float holes = 0.0, rims = 0.0;
    for (int i = 0; i < 2; i++) {
      float scale = 15.0 + 13.0 * float(i); vec2 g = spot / uFont * scale + float(i) * 4.0, c = floor(g); float n = chance(c), life = fract(uTime * (0.1 + 0.1 * n) + n * 9.0), r = length(fract(g) - 0.3 - 0.4 * chance2(c)), size = 0.24 * smoothstep(0.0, 0.7, life) * step(0.4, n);
      holes += smoothstep(size, size * 0.7, r) * step(0.7, life) * smoothstep(1.0, 0.8, life); rims += near(r - size, 0.045) * step(0.02, size) * (life < 0.7 ? 0.6 : 1.0);
    }
    float lamp = max(0.0, dot(facing, normalize(vec3(-0.55, -0.55, 0.65))));
    vec3 dough = mix(vec3(0.74, 0.55, 0.3), vec3(1.0, 0.93, 0.76), smoothstep(0.1, 0.95, lamp)) * (0.95 + 0.1 * noise(spot / uFont * 60.0));
    dough = mix(dough, vec3(0.62, 0.42, 0.2), clamp(holes, 0.0, 1.0) * 0.7) + 0.13 * rims; dough += vec3(1.0, 0.95, 0.8) * pow(lamp, 22.0) * 0.32;
    dough += vec3(0.32, 0.16, 0.03) * (1.0 - round) * 0.6;
    picture = mix(picture, dough, sharp(depth * uFont) * step(0.001, born));
    // Thick glass at both sides, and the window in it.
    float side = pow(abs(x), 14.0); picture = mix(picture, mix(vec3(0.42, 0.46, 0.34), vec3(0.96, 0.97, 0.86), 0.5 + 0.5 * sin(x * 60.0)), side * 0.62);
    vec2 w = vec2((x + 0.74) / 0.055 , (at.y - 0.42) / 0.27); w.x += 0.35 * w.y * w.y; picture += vec3(1.0, 0.98, 0.9) * smoothstep(1.0, 0.6, max(abs(w.x), abs(w.y))) * smoothstep(0.04, 0.09, abs(w.y)) * 0.27;
    picture += vec3(1.0, 0.97, 0.88) * near(x - 0.87, 0.012) * smoothstep(0.1, 0.3, at.y) * smoothstep(0.95, 0.6, at.y) * 0.24;
  }
  // The lid jumps when the gas gets out.
  float lift = uLid * 0.075, tilt = uLid * 0.05 * sin(uTime * 21.0), ly = at.y - 0.05 + lift + tilt * p.x, lx = abs(p.x) / (edge * 0.985);
  if (lx < 1.0 && ly < 0.0) {
    float ridge = 0.5 + 0.5 * cos(asin(clamp(p.x / edge, -1.0, 1.0)) * 90.0), sheen = 0.45 + 0.55 * pow(0.5 + 0.5 * cos(x * 5.0 + 1.4), 2.0);
    vec3 tin = vec3(0.93, 0.68, 0.3) * sheen * (0.74 + 0.26 * ridge) * (1.0 - 0.45 * smoothstep(-0.012, 0.0, ly)); picture = mix(tin, tin * 0.5, near(ly + 0.036, 0.003));
  }
  picture *= 1.0 - 0.34 * smoothstep(0.2, 0.75, dot(at - 0.5, at - 0.5) * 1.6);
  colour = vec4(grain(clamp(picture, 0.0, 1.0)), 1.0);
}`;

export const FIZZ_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, strength
out vec2 vAt;
flat out float vStrength;
void main() { vAt = corner(); gl_Position = place(aSpot.xy + vAt * aSpot.z); vStrength = aSpot.w; }`;

export const FIZZ_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in float vStrength;
out vec4 colour;
void main() {
  float far = length(vAt), solid = smoothstep(1.0, 0.88, far); if (solid < 0.01) discard;
  float ring = smoothstep(0.55, 0.95, far), shine = smoothstep(0.3, 0.12, length(vAt - vec2(-0.36, -0.4))), below = smoothstep(0.5, 0.95, far) * smoothstep(0.2, 0.9, vAt.y);
  vec3 light = vec3(1.0, 0.96, 0.8) * (0.1 + ring * 0.36 + shine + below * 0.45);
  colour = vec4(light, 0.1 + 0.32 * ring + 0.6 * shine) * solid * vStrength;
}`;
