import { CHANCE } from '../shared/glsl.js';
import { COVER_IN } from '../shared/liquidShaders.js';

/** How many bubbles can float over the letters at once. */
export const MOST_FLOATING = 14;

const NOISE = `
${CHANCE}
float soft(vec2 at) {
  vec2 whole = floor(at), part = fract(at);
  part = part * part * (3.0 - 2.0 * part);
  return mix(mix(chance(whole), chance(whole + vec2(1, 0)), part.x),
    mix(chance(whole + vec2(0, 1)), chance(whole + vec2(1, 1)), part.x), part.y);
}
float cloud(vec2 at) {
  return soft(at) * 0.5 + soft(at * 2.1 + 7.0) * 0.3 + soft(at * 4.3 + 3.0) * 0.2;
}`;

/** The lab's wall: steel plates, a hazard stripe and a warning sign. Drawn once, without light. */
export const LAB_WALL = `${COVER_IN}
uniform vec2 uScreen;
${NOISE}
float slab(vec2 at, vec2 size) { vec2 off = abs(at) - size; return max(off.x, off.y); }

float trefoil(vec2 at) {
  float far = length(at);
  float turn = abs(mod(atan(at.x, -at.y) + 1.0472, 2.0944) - 1.0472);
  float blades = max(max(far - 1.0, 0.3 - far), (turn - 0.5236) * far);
  return min(blades, far - 0.19);
}

void main() {
  float wide = uScreen.x / uScreen.y;
  vec2 at = vec2((vAt.x - 0.5) * wide, vAt.y - 0.5);
  // Plates, with a dark gap and a bright upper lip, held by bolts.
  vec2 size = vec2(0.46, 0.34);
  vec2 grid = at / size + vec2(0.5, 0.18);
  vec2 plate = floor(grid);
  vec2 inside = (fract(grid) - 0.5) * size;
  vec2 toEdge = size * 0.5 - abs(inside);
  float edge = min(toEdge.x, toEdge.y);
  float grain = soft(vec2(at.x * 9.0, at.y * 260.0)) * 0.5 + cloud(at * 6.0 + plate * 3.0) * 0.5;
  vec3 wall = mix(vec3(0.2, 0.225, 0.23), vec3(0.36, 0.39, 0.38), grain) * (0.8 + 0.3 * chance(plate));
  wall *= 0.25 + 0.75 * smoothstep(0.0, 0.006, edge);
  wall += 0.11 * smoothstep(0.013, 0.007, edge) * step(0.0, inside.y) * smoothstep(0.004, 0.007, edge);
  float bolt = length(toEdge - 0.028);
  wall *= 1.0 - 0.55 * smoothstep(0.012, 0.009, bolt);
  wall += 0.2 * smoothstep(0.009, 0.004, length(toEdge - 0.028 + vec2(0.0, 0.002) * sign(inside.y)));
  // Rust that ran down from the seams.
  float rust = smoothstep(0.6, 0.85, cloud(vec2(at.x * 14.0, at.y * 1.6 + 4.0)));
  wall = mix(wall, vec3(0.24, 0.12, 0.055) * (0.6 + grain), rust * 0.55);

  float band = slab(at - vec2(0.0, -0.36), vec2(9.0, 0.032));
  float worn = smoothstep(0.35, 0.55, cloud(at * 17.0));
  vec3 hazard = mix(vec3(0.05), vec3(0.85, 0.62, 0.05), smoothstep(-0.12, 0.12, sin((at.x + at.y) * 52.0)));
  wall = mix(wall, hazard * (0.5 + 0.5 * grain), smoothstep(0.002, -0.002, band) * (0.35 + 0.6 * worn));

  vec2 sign_ = at - vec2(min(0.5 * wide - 0.17, 0.62), 0.31);
  float board = length(max(abs(sign_) - 0.083, 0.0)) - 0.014;
  wall *= 1.0 - 0.45 * smoothstep(0.03, 0.0, length(max(abs(sign_ + vec2(-0.008, 0.012)) - 0.083, 0.0)) - 0.014);
  vec3 paint = vec3(0.9, 0.68, 0.06) * (0.6 + 0.5 * grain);
  paint = mix(paint, vec3(0.04), smoothstep(0.03, -0.03, trefoil(sign_ / 0.066)));
  wall = mix(wall, paint, smoothstep(0.002, -0.002, board) * (0.55 + 0.45 * worn));
  colour = vec4(wall, 1.0);
}`;

/** Acid that lights the room: it glows, swirls, bubbles and gives off fumes. */
export const TOXIC_FINISH = `${COVER_IN}
uniform sampler2D uSurface, uWall, uWide;
uniform vec2 uScreen;
uniform float uTime, uUnit;
uniform vec4 uFloating[${MOST_FLOATING}]; // x, y, radius, how solid
${NOISE}
const vec3 ACID = vec3(0.32, 1.0, 0.04);

/** Light from the letters, near and far. */
float glowAt(vec2 at) {
  vec2 reach = uUnit * 0.3 / uScreen;
  float light = texture(uWide, at).r * 0.4;
  for (int i = 0; i < 6; i++) {
    float turn = float(i) * 1.0472 + 0.4;
    vec2 way = vec2(cos(turn), sin(turn));
    light += texture(uWide, at + way * reach * 0.5).r * 0.065 + texture(uWide, at + way * reach).r * 0.055;
  }
  return light;
}

/** Bubbles inside the acid, on their way up. */
float rising(vec2 screen, float size, float seed) {
  vec2 at = screen / size + vec2(seed, uTime * (0.5 + seed * 0.21));
  at.x += sin(at.y * 1.7 + seed) * 0.16;
  vec2 cell = floor(at);
  if (chance(cell + seed) < 0.72) return 0.0;
  vec2 middle = 0.5 + (vec2(chance(cell + 3.1), chance(cell + 7.7)) - 0.5) * 0.4;
  vec2 from = (fract(at) - middle) / (0.12 + 0.2 * chance(cell + 1.3));
  float far = length(from);
  return smoothstep(1.0, 0.8, far) * smoothstep(0.3, 0.95, far) * 0.7
    + smoothstep(0.35, 0.1, length(from - vec2(-0.4, -0.4)));
}

vec3 floating(vec3 picture, vec2 screen) {
  for (int i = 0; i < ${MOST_FLOATING}; i++) {
    vec4 bubble = uFloating[i];
    if (bubble.w <= 0.0) continue;
    vec2 from = (screen - bubble.xy) / bubble.z;
    float far = length(from);
    if (far > 1.05) continue;
    float skin = smoothstep(1.0, 0.95, far);
    float rim = pow(far, 5.0) * skin;
    float shine = smoothstep(0.26, 0.1, length((from - vec2(-0.42, -0.46)) * vec2(1.0, 1.4)));
    float back = smoothstep(0.2, 0.05, abs(far - 0.72)) * smoothstep(0.4, 1.0, dot(from, vec2(0.6, 0.7)));
    picture = mix(picture, picture * 0.86 + ACID * 0.05, skin * bubble.w);
    picture += (ACID * rim * 0.85 + vec3(0.9, 1.0, 0.7) * shine + ACID * back * 0.35) * bubble.w;
  }
  return picture;
}

void main() {
  vec2 screen = vec2(vAt.x, 1.0 - vAt.y) * uScreen;
  vec4 surface = texture(uSurface, vAt);
  float soft_ = clamp(fwidth(surface.w), 0.02, 0.35);
  float isAcid = smoothstep(0.5 - soft_, 0.5 + soft_, surface.w);

  // A tube lamp that is about to give up, and the acid's own light, which never stands still.
  float pulse = 0.88 + 0.12 * sin(uTime * 2.1) * sin(uTime * 1.3 + 1.0);
  float tube = 0.8 + 0.2 * step(0.08, chance(vec2(floor(uTime * 11.0), 3.0)));
  float glow = glowAt(vAt) * pulse;
  vec3 wall = texture(uWall, vAt).rgb;
  wall *= wall;
  float lamp = exp(-dot((vAt - vec2(0.5, 1.08)) * vec2(1.1, 1.0), (vAt - vec2(0.5, 1.08)) * vec2(1.1, 1.0)) * 2.6);
  vec3 picture = wall * (vec3(0.13, 0.2, 0.24) + vec3(0.75, 1.0, 1.05) * lamp * tube * 0.75 + ACID * glow * 7.5);
  picture += ACID * glow * glow * 0.42 + ACID * texture(uWide, vAt).r * 0.1;

  if (isAcid > 0.0) {
    vec3 facing = normalize(vec3(-surface.xy, 1.0));
    float thick = clamp(surface.z, 0.0, 1.0);
    vec2 at = screen / uUnit * 7.0;
    float swirl = cloud(at + vec2(cloud(at * 0.8 + uTime * 0.2) * 3.0, uTime * 0.55));
    vec3 deep = mix(vec3(0.05, 0.4, 0.015), ACID, smoothstep(0.3, 0.68, swirl));
    vec3 acid = deep * (0.62 + 0.68 * thick) * pulse;
    // Hottest where it is thickest, and dark at the rim, like liquid in a glass.
    acid += vec3(0.75, 1.0, 0.12) * pow(thick, 5.0) * smoothstep(0.35, 0.8, swirl) * 0.75;
    acid *= 0.62 + 0.38 * smoothstep(0.25, 0.62, thick);
    float gathered = clamp(dot(facing.xy, normalize(vec2(0.45, -0.89))), 0.0, 1.0);
    acid += vec3(0.6, 1.0, 0.1) * pow(max(1e-6, gathered), 1.6) * 0.75;
    float air = rising(screen, 0.1 * uUnit, 1.0) + rising(screen + 31.0, 0.058 * uUnit, 2.0);
    acid += vec3(0.8, 1.0, 0.45) * air * smoothstep(0.45, 0.8, thick) * 0.6;
    vec3 way = reflect(vec3(0.0, 0.0, -1.0), facing);
    float strip = smoothstep(0.2, 0.1, abs(way.y - 0.72)) * smoothstep(0.75, 0.55, abs(way.x));
    float whole = smoothstep(0.35, 0.6, thick);
    acid += vec3(0.85, 1.0, 0.95) * strip * 0.75 * tube * whole;
    acid += vec3(1.0) * pow(max(0.0, dot(way, normalize(vec3(-0.5, 0.55, 0.65)))), 70.0) * 1.3;
    picture = mix(picture, acid, isAcid);
  }

  // Fumes climb from the letters, thinner the higher they get.
  vec2 up = vec2(0.0, uUnit / uScreen.y);
  float from = texture(uWide, vAt - up * 0.12).r * 0.5 + texture(uWide, vAt - up * 0.38).r * 0.6
    + texture(uWide, vAt - up * 0.7).r * 0.45 + texture(uWide, vAt - up * 1.05).r * 0.28;
  vec2 smoke = screen / uUnit * vec2(3.4, 2.3) + vec2(0.0, uTime * 0.75);
  smoke.x += (cloud(smoke * 0.7 + uTime * 0.1) - 0.5) * 2.4;
  float fumes = smoothstep(0.4, 0.82, cloud(smoke)) * from;
  picture = mix(picture, vec3(0.3, 0.78, 0.12), clamp(fumes * (0.55 - 0.3 * isAcid), 0.0, 0.7));

  picture = floating(picture, screen);
  picture = 1.0 - exp(-picture * 1.5);
  float corner = length((vAt - 0.5) * vec2(1.0, 0.92));
  picture *= 1.0 - 0.6 * smoothstep(0.3, 0.85, corner);
  colour = vec4(picture + (chance(vAt * 991.0 + fract(uTime)) - 0.5) * 0.016, 1.0);
}`;
