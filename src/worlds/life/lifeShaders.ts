import { COVER, INK } from '../shared/glsl.js';

/** Living cells under dark glass. Each spot of `uCells`: alive, age, trail, belongs to a letter. */
export const LIFE_FRAGMENT = `${COVER}${INK}
uniform sampler2D uCells;
uniform vec4 uGrid; // size of a cell, columns, rows, how far the next step is
vec3 shine(float age, float own, float n) {
  // Newborn cells are white, then they get the color of their letter, and cool down when they get old.
  vec3 young = vec3(0.86, 1.0, 0.94), wild = mix(vec3(0.1, 0.85, 1.0), vec3(0.32, 0.22, 0.95), smoothstep(3.0, 40.0, age));
  float k = mod(own - 1.0, 5.0); vec3 home = k < 0.5 ? vec3(0.5, 1.0, 0.04) : k < 1.5 ? vec3(0.0, 1.0, 0.5) : k < 2.5 ? vec3(1.0, 0.72, 0.02) : k < 3.5 ? vec3(0.0, 0.85, 1.0) : vec3(1.0, 0.26, 0.1);
  vec3 tint = own > 0.5 ? home * (0.72 + 0.4 * n) : wild; return own > 0.5 ? mix(young * 1.3, tint, smoothstep(0.0, 4.0, age)) : mix(vec3(0.3, 0.75, 0.95) * 0.62, tint * 0.5, smoothstep(0.0, 6.0, age));
}
void main() {
  vec2 spot = spotAt(), at = spot / uScreen, g = spot / uGrid.x; ivec2 id = ivec2(g); vec2 f = fract(g) - 0.5; float ratio = uScreen.x / uScreen.y;
  vec3 light = mix(vec3(0.006, 0.016, 0.026), vec3(0.002, 0.005, 0.011), length((at - 0.5) * vec2(1.2, 1.0)) * 1.4);
  // A fine net on the glass, with a stronger line every ten cells.
  vec2 e = 0.5 - abs(f), big = abs(fract(g * 0.1 + 0.5) - 0.5) * 10.0; float px = 1.0 / uGrid.x; light += vec3(0.05, 0.13, 0.17) * (smoothstep(px, 0.0, min(e.x, e.y)) * 0.2 + smoothstep(px, 0.0, min(big.x, big.y)) * 0.42);
  // The cell itself, and the soft light of those around it.
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 c = id + ivec2(x, y); if (c.x < 0 || c.y < 0 || c.x >= int(uGrid.y) || c.y >= int(uGrid.z)) continue;
    vec4 cell = texelFetch(uCells, c, 0); if (cell.x + cell.z < 0.01) continue;
    vec2 d = f - vec2(x, y); float n = chance(vec2(c)), pulse = 0.82 + 0.18 * sin(uTime * 2.2 + n * 6.28 + float(c.x) * 0.16);
    vec3 tint = shine(cell.y, cell.w, n); float grown = cell.x * (cell.y < 1.0 ? smoothstep(0.0, 0.6, uGrid.w) : 1.0);
    if (cell.x > 0.0) {
      float size = 0.41 * grown * (0.94 + 0.06 * pulse), box = length(max(abs(d) - size + 0.17, 0.0)) - 0.17, inside = smoothstep(px * 0.8, -px * 0.8, box);
      light = mix(light, tint * pulse * (0.38 + 0.85 * smoothstep(-0.32, 0.0, box)), inside); light += tint * near(length(d - vec2(0.02, 0.0)), 0.12) * 0.4 * grown; light += tint * exp(-dot(d, d) * 2.6) * 0.11 * grown;
    }
    // What is left where a cell has died.
    light += mix(vec3(0.02, 0.24, 0.42), vec3(0.24, 0.05, 0.4), smoothstep(0.6, 0.1, cell.z)) * cell.z * smoothstep(0.5, 0.36, max(abs(d.x), abs(d.y))) * 0.62;
  }
  for (int i = 0; i < 4; i++) { float r = length(spot - uTaps[i].xy) / uFont, age = uTaps[i].z; light += vec3(0.5, 1.0, 0.85) * near(r - age * 1.1, 0.02) * exp(-age * 3.0) * 0.8; }
  // Round glass of a dish, with a lamp above it.
  vec2 p = (at - 0.5) * vec2(ratio, 1.0); light += vec3(0.24, 0.34, 0.4) * 0.09 * smoothstep(0.34, 0.0, length((p - vec2(-0.42 * ratio, -0.42)) * vec2(0.6, 1.9)));
  colour = vec4(light, 1.0);
}`;
