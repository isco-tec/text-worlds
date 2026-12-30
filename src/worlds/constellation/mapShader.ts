import { CHANCE } from '../shared/glsl.js';
import { COVER_IN } from '../shared/liquidShaders.js';

/** An old map of the sky: deep blue paper, and rings and rays engraved in gold that slowly turn. */
export const MAP_BACKDROP = `${COVER_IN}
uniform vec2 uScreen, uLamp;
uniform float uTime;
${CHANCE}
float soft(vec2 at) {
  vec2 whole = floor(at), part = fract(at);
  part = part * part * (3.0 - 2.0 * part);
  return mix(mix(chance(whole), chance(whole + vec2(1, 0)), part.x),
    mix(chance(whole + vec2(0, 1)), chance(whole + vec2(1, 1)), part.x), part.y);
}
float cloud(vec2 at) { return soft(at) * 0.5 + soft(at * 2.1 + 7.0) * 0.3 + soft(at * 4.3 + 3.0) * 0.2; }
const float ROUND = 6.2831853;
float px;
float ring(float far, float radius, float width) { return smoothstep(width + px, width, abs(far - radius)); }
/** Rays from the middle, that many to a full turn. */
float rays(float turn, float far, float count, float width) {
  float off = abs(fract(turn / ROUND * count + 0.5) - 0.5) / count * ROUND * far;
  return smoothstep(width + px, width, off);
}
float within(float far, float from, float to) { return step(from, far) * step(far, to); }

/** A star with that many points, drawn as lines. */
float rose(vec2 at, float points, float outer, float inner) {
  float slice = ROUND / points;
  float turn = abs(mod(atan(at.y, at.x), slice) - slice * 0.5);
  vec2 here = length(at) * vec2(cos(turn), sin(turn));
  vec2 a = vec2(inner, 0.0), b = outer * vec2(cos(slice * 0.5), sin(slice * 0.5));
  vec2 way = b - a;
  float along = clamp(dot(here - a, way) / dot(way, way), 0.0, 1.0);
  return smoothstep(0.0008 + px, 0.0008, length(here - a - way * along));
}

void main() {
  px = 1.4 / uScreen.y;
  float wide = uScreen.x / uScreen.y;
  vec2 at = vec2((vAt.x - 0.5) * wide, vAt.y - 0.5);
  float paper = cloud(at * 5.0);
  float fiber = soft(at * vec2(420.0, 90.0)) * 0.5 + soft(at * vec2(80.0, 380.0)) * 0.5;
  vec3 map = mix(vec3(0.014, 0.034, 0.09), vec3(0.036, 0.095, 0.185), paper);
  map *= 0.86 + 0.28 * fiber;
  // The Milky Way, in thousands of engraved dots.
  vec2 way = mat2(0.86, 0.5, -0.5, 0.86) * at;
  float milk = exp(-pow((way.y + 0.05 * sin(way.x * 4.0)) * 4.2, 2.0)) * cloud(way * 6.0 + 3.0);
  map += vec3(0.07, 0.12, 0.23) * milk;
  vec2 grain = at * 170.0;
  float dot_ = chance(floor(grain));
  map += vec3(0.6, 0.66, 0.8) * smoothstep(0.24, 0.06, length(fract(grain) - 0.24 - 0.52 * vec2(chance(floor(grain) + 3.0), chance(floor(grain) + 8.0))))
    * step(0.985 - milk * 0.3, dot_) * (0.14 + 0.3 * milk);

  float far = length(at);
  float turn = atan(at.y, at.x);
  float slow = turn + uTime * 0.013;
  float back = turn - uTime * 0.009;
  float gold = 0.0;
  gold += ring(far, 0.3, 0.0007) + ring(far, 0.312, 0.0004);
  gold += rays(back, far, 48.0, 0.0004) * within(far, 0.3, 0.312);
  gold += (ring(far, 0.475, 0.0011) + ring(far, 0.452, 0.0005)) * 1.1;
  gold += rays(slow, far, 180.0, 0.0004) * within(far, 0.4655, 0.475);
  gold += rays(slow, far, 36.0, 0.0007) * within(far, 0.452, 0.475);
  gold += rays(slow, far, 12.0, 0.0004) * within(far, 0.312, 0.452) * 0.45;
  gold += ring(far, 0.7, 0.0012) + ring(far, 0.735, 0.0006) + ring(far, 0.744, 0.0006);
  gold += rays(back, far, 24.0, 0.0006) * within(far, 0.7, 0.735);
  // A scale of dark and gold blocks, like on the edge of a map.
  gold += step(0.5, fract(back / ROUND * 72.0)) * within(far, 0.735, 0.744) * 0.75;
  gold += rays(slow, far, 12.0, 0.0004) * within(far, 0.475, 1.4) * 0.3;
  gold += ring(far, 0.98, 0.0008) * 0.7;
  // The sun's path is off center, and dashed.
  vec2 sun = at - 0.11 * vec2(cos(uTime * 0.013 + 1.0), sin(uTime * 0.013 + 1.0));
  gold += ring(length(sun), 0.58, 0.0008) * step(0.42, fract(atan(sun.y, sun.x) / ROUND * 110.0));
  vec2 turned = mat2(cos(uTime * 0.009), sin(uTime * 0.009), -sin(uTime * 0.009), cos(uTime * 0.009)) * at;
  gold += rose(turned, 16.0, 0.3, 0.15) * 0.45 + rose(turned, 8.0, 0.3, 0.085) * 0.55;

  // Gold leaf is brighter where the lamp is, and worn in places.
  vec2 lamp = vec2((uLamp.x / uScreen.x - 0.5) * wide, 0.5 - uLamp.y / uScreen.y);
  float lit = 0.36 + 0.7 * exp(-dot(at - lamp, at - lamp) * 7.0);
  float worn = smoothstep(0.2, 0.62, cloud(at * 13.0 + 5.0));
  // Fainter behind the words.
  float clear = 0.42 + 0.58 * smoothstep(0.16, 0.44, abs(at.y));
  map += vec3(1.0, 0.71, 0.3) * min(gold, 1.2) * lit * (0.45 + 0.55 * worn) * clear;
  map += vec3(0.05, 0.05, 0.04) * exp(-dot(at - lamp, at - lamp) * 5.0);
  map *= 1.0 - 0.62 * smoothstep(0.35, 1.15, length(at * vec2(0.85, 1.25)));
  colour = vec4(map, 1.0);
}`;
