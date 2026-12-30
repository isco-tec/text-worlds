import { CHANCE } from '../shared/glsl.js';
import { COVER_IN } from '../shared/liquidShaders.js';

/** Deep space. Every jump ends somewhere else: other clouds, another planet. */
export const SPACE_BACKDROP = `${COVER_IN}
uniform vec2 uScreen, uCamera, uAhead;
uniform float uTime, uPlace, uWarp;
${CHANCE}
float soft(vec2 at) {
  vec2 whole = floor(at), part = fract(at);
  part = part * part * (3.0 - 2.0 * part);
  return mix(mix(chance(whole), chance(whole + vec2(1, 0)), part.x),
    mix(chance(whole + vec2(0, 1)), chance(whole + vec2(1, 1)), part.x), part.y);
}
float cloud(vec2 at) {
  return soft(at) * 0.5 + soft(at * 2.03 + 7.0) * 0.26 + soft(at * 4.1 + 3.0) * 0.15 + soft(at * 8.3) * 0.09;
}
// Two clouds, then the planet's land and sea, for each place we can jump to.
const vec3 CLOUDS[12] = vec3[12](
  vec3(0.28, 0.2, 1.0), vec3(0.95, 0.2, 0.55), vec3(0.05, 0.55, 0.85), vec3(0.45, 0.2, 0.95),
  vec3(1.0, 0.36, 0.14), vec3(0.4, 0.12, 0.7), vec3(0.05, 0.7, 0.6), vec3(0.12, 0.3, 1.0),
  vec3(0.85, 0.16, 0.75), vec3(0.1, 0.35, 0.95), vec3(0.95, 0.55, 0.16), vec3(0.8, 0.14, 0.35));
const vec3 GROUNDS[12] = vec3[12](
  vec3(1.0, 0.66, 0.42), vec3(0.62, 0.27, 0.2), vec3(0.92, 0.94, 1.0), vec3(0.16, 0.42, 0.78),
  vec3(0.5, 0.78, 0.86), vec3(0.14, 0.3, 0.52), vec3(0.96, 0.8, 0.6), vec3(0.7, 0.42, 0.3),
  vec3(0.55, 0.75, 0.42), vec3(0.06, 0.24, 0.5), vec3(0.8, 0.6, 0.95), vec3(0.34, 0.2, 0.6));

vec4 planet(vec2 at, float seed) {
  float side = chance(vec2(seed, 1.0)) < 0.5 ? -1.0 : 1.0;
  float size = 0.17 + 0.25 * chance(vec2(seed, 2.0));
  float wide = uScreen.x / uScreen.y;
  // High in a corner, or low in it, but never behind the words.
  float high = chance(vec2(seed, 3.0)) < 0.65 ? 1.0 : -1.0;
  vec2 middle = vec2(side * (wide * 0.5 - 0.05), high * (0.5 + size * 0.1));
  vec2 from = (at - middle + uCamera * 0.09) / size;
  int which = int(mod(seed, 6.0)) * 2;
  vec3 land = GROUNDS[which], sea = GROUNDS[which + 1];
  vec3 sun = normalize(vec3(-side * 0.75, -high * 0.35, 0.42));
  float far = length(from);
  vec4 seen = vec4(0.0);
  float edge = 1.5 / (size * uScreen.y);
  if (far < 1.0 + edge) {
    vec3 facing = vec3(from, sqrt(max(0.0, 1.0 - far * far)));
    vec2 ground = vec2(atan(facing.x, facing.z) + uTime * 0.02, facing.y * 1.6);
    float kind = chance(vec2(seed, 4.0));
    float bands = soft(vec2(ground.x * 0.7 + soft(ground * 5.0) * 0.5, ground.y * 9.0));
    float hills = cloud(ground * 3.2 + seed);
    float height = kind < 0.5 ? bands : smoothstep(0.42, 0.58, hills);
    vec3 paint = mix(sea, land, height) * (0.65 + 0.7 * hills);
    float day = smoothstep(-0.12, 0.75, dot(facing, sun));
    float air = pow(1.0 - facing.z, 3.0);
    seen = vec4(paint * (day * 1.05 + 0.012) + (land * 0.5 + vec3(0.1, 0.25, 0.5)) * air * day * 1.3, 1.0) * smoothstep(1.0 + edge, 1.0 - edge, far);
  }
  float halo = exp(-max(0.0, far - 1.0) * 13.0) * step(1.0, far);
  seen.rgb += (land * 0.4 + vec3(0.08, 0.2, 0.42)) * halo * 0.5 * smoothstep(-0.5, 0.9, dot(vec3(from, 0.0), sun));
  if (chance(vec2(seed, 5.0)) > 0.4) {
    float lean = 0.35 + 0.5 * chance(vec2(seed, 6.0));
    vec2 flat_ = mat2(cos(lean), -sin(lean), sin(lean), cos(lean)) * from;
    float out_ = length(flat_ * vec2(1.0, 4.2));
    float ring = smoothstep(1.35, 1.42, out_) * smoothstep(2.25, 2.12, out_);
    ring *= 0.35 + 0.65 * soft(vec2(out_ * 17.0, seed)) * smoothstep(0.02, 0.05, abs(out_ - 1.86));
    bool isBehind = flat_.y > 0.0 && far < 1.0;
    float shade = 0.3 + 0.7 * smoothstep(-0.6, 0.5, dot(normalize(from + 1e-4), sun.xy) + far * 0.3);
    if (!isBehind) {
      seen.rgb = mix(seen.rgb, mix(land, vec3(1.0, 0.93, 0.8), 0.6) * shade * 0.75, ring * 0.75);
      seen.a = max(seen.a, ring * 0.75);
    }
  }
  return seen;
}

void main() {
  float wide = uScreen.x / uScreen.y;
  vec2 at = vec2((vAt.x - 0.5) * wide, vAt.y - 0.5);
  vec2 ahead = vec2((uAhead.x / uScreen.x - 0.5) * wide, 0.5 - uAhead.y / uScreen.y);
  float still = 1.0 - smoothstep(0.02, 0.3, uWarp);
  vec2 look = at * (1.0 - 0.35 * uWarp) + uCamera * 0.03 + uPlace * 3.7;
  float mist = cloud(look * 2.1 + cloud(look * 1.6 + 5.0) * 1.5);
  float dark = cloud(look * 3.3 + 11.0);
  int which = int(mod(floor(uPlace + 0.5), 6.0)) * 2;
  vec3 one = CLOUDS[which], two = CLOUDS[which + 1];
  vec3 space = vec3(0.006, 0.008, 0.02);
  space += one * pow(max(1e-6, smoothstep(0.35, 0.95, mist)), 1.35) * 1.15 * (1.0 - 0.7 * smoothstep(0.4, 0.7, dark));
  space += two * pow(max(1e-6, smoothstep(0.45, 0.9, cloud(look * 1.3 + 31.0))), 1.6) * 0.75;
  // Quieter behind the words.
  space *= 0.42 + 0.58 * smoothstep(0.1, 0.5, abs(at.y));
  vec2 grid = (at + uCamera * 0.02) * 95.0;
  float luck = chance(floor(grid) + floor(uPlace * 7.0));
  space += vec3(0.8, 0.88, 1.0) * smoothstep(0.3, 0.0, length(fract(grid) - 0.5)) * step(0.965, luck)
    * (luck - 0.96) * 14.0 * still;
  vec4 world = planet(at, floor(uPlace + 0.5));
  space = mix(space, world.rgb, world.a * still) + world.rgb * (1.0 - world.a) * still;

  // The tunnel: light that rushes out from where the ship is headed.
  vec2 out_ = at - ahead;
  float far = length(out_);
  float turn = atan(out_.y, out_.x);
  float rush = soft(vec2(turn * 13.0, log(far + 0.02) * 2.2 - uTime * 9.0)) * soft(vec2(turn * 31.0, log(far + 0.02) * 1.4 - uTime * 6.0));
  vec3 blue = mix(vec3(0.12, 0.34, 1.0), vec3(0.65, 0.85, 1.0), rush);
  space += blue * (rush * 1.5 * smoothstep(0.03, 0.5, far) + exp(-far * 6.0) * 0.9) * uWarp * uWarp;
  space *= 1.0 - 0.45 * smoothstep(0.4, 1.15, length(at * vec2(0.85, 1.1)));
  colour = vec4(1.0 - exp(-space * 1.25), 1.0);
}`;
