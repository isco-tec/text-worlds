import { CHANCE } from '../shared/glsl.js';
import { COVER_IN } from '../shared/liquidShaders.js';
import { BEES } from './beeShader.js';

/** The wall behind: honeycomb, lit from inside. It is drawn once and kept. */
export const WALL_FRAGMENT = `${COVER_IN}
uniform vec2 uScreen;
uniform float uCell;
${CHANCE}
const vec2 GRID = vec2(1.0, 1.7320508);
float toEdge(vec2 at) { at = abs(at); return max(at.x, dot(at, vec2(0.5, 0.8660254))); }
float soft(vec2 at) {
  vec2 whole = floor(at), part = fract(at);
  part = part * part * (3.0 - 2.0 * part);
  return mix(mix(chance(whole), chance(whole + vec2(1, 0)), part.x),
    mix(chance(whole + vec2(0, 1)), chance(whole + vec2(1, 1)), part.x), part.y);
}
void main() {
  vec2 screen = vec2(vAt.x, 1.0 - vAt.y) * uScreen;
  vec2 at = screen / uCell;
  at += (vec2(soft(at * 0.7), soft(at * 0.7 + 9.0)) - 0.5) * 0.16;
  vec4 centres = floor(vec4(at, at - vec2(0.5, 1.0)) / GRID.xyxy) + 0.5;
  vec4 offsets = vec4(at - centres.xy * GRID, at - (centres.zw + 0.5) * GRID);
  bool isFirst = dot(offsets.xy, offsets.xy) < dot(offsets.zw, offsets.zw);
  vec2 inCell = isFirst ? offsets.xy : offsets.zw;
  vec2 cell = isFirst ? centres.xy : centres.zw + 0.5;
  float luck = chance(cell);
  float edge = 0.5 - toEdge(inCell);          // 0 on the wax, 0.5 in the middle of a cell
  float rim = 1.0 - smoothstep(0.02, 0.075, edge);
  float isFull = smoothstep(0.35, 0.5, luck);

  // An open cell is a deep, dark tube. Its far side catches the light from above.
  float inwards = mix(edge, 0.5 - length(inCell) * 0.92, 0.65);
  float depth = smoothstep(0.04, 0.36, inwards);
  float side = clamp(dot(normalize(inCell + 1e-4), vec2(0.45, 0.89)), 0.0, 1.0);
  vec3 open = mix(vec3(0.34, 0.135, 0.018), vec3(0.055, 0.016, 0.004), depth);
  open += vec3(0.5, 0.22, 0.03) * side * (1.0 - depth) * 0.75;

  // A full one glows, thick in the middle, with a shine at the top.
  vec3 full = mix(vec3(0.62, 0.25, 0.022), vec3(0.36, 0.1, 0.006), depth) * (0.62 + 0.6 * luck);
  full += vec3(0.75, 0.36, 0.05) * side * (1.0 - depth) * 0.7;
  float shine = smoothstep(0.12, 0.02, length((inCell - vec2(-0.13, -0.2)) * vec2(0.7, 1.7)));
  full += vec3(1.0, 0.8, 0.45) * shine * 0.4;

  vec3 wax = vec3(0.66, 0.34, 0.07) * (0.72 + 0.4 * soft(at * 9.0));
  float lip = smoothstep(0.075, 0.045, edge) * smoothstep(0.0, 0.045, edge);
  vec3 wall = mix(mix(open, full, isFull), wax * (0.62 + 0.5 * lip), rim);
  colour = vec4(wall, 1.0);
}`;

/** Lays the honey over the wall: light bends in it, turns amber in it and shines off it. */
export const FINISH_FRAGMENT = `${COVER_IN}
uniform sampler2D uSurface, uWall, uWide;
uniform vec2 uScreen, uLamp;
uniform float uTime, uUnit;
${CHANCE}
${BEES}
vec3 wallAt(vec2 at) {
  vec2 drift = vec2(sin(uTime * 0.11), cos(uTime * 0.13)) * 0.004;
  vec3 wall = texture(uWall, (at - 0.5) * 0.98 + 0.5 + drift).rgb;
  vec2 far = (at - uLamp) * vec2(uScreen.x / uScreen.y, 1.0);
  float light = 0.1 + 0.62 * exp(-dot(far, far) * 3.2);
  return wall * light * vec3(1.0, 0.84, 0.72);
}

/** The room that shines back off the honey: a tall window, a long lamp and a warm floor. */
vec3 roomAt(vec3 way) {
  vec2 pane = way.xy / max(0.18, way.z) - vec2(-0.62, 0.78);
  vec2 frame = abs(pane);
  float window = smoothstep(0.36, 0.3, frame.x) * smoothstep(0.46, 0.4, frame.y);
  window *= smoothstep(0.018, 0.045, frame.x) * smoothstep(0.018, 0.045, frame.y);
  float lamp = smoothstep(0.1, 0.04, abs(way.x - 0.72)) * smoothstep(0.75, 0.2, abs(way.y + 0.05));
  vec3 room = mix(vec3(0.1, 0.03, 0.0), vec3(0.34, 0.2, 0.08), smoothstep(-0.7, 0.9, way.y));
  return room + vec3(1.0, 0.95, 0.84) * window * 5.0 + vec3(1.0, 0.72, 0.36) * lamp * 0.9;
}

/** Air caught in the honey, rising too slowly to notice at first. */
float bubbles(vec2 screen, float size, float seed) {
  vec2 at = screen / size + vec2(seed, uTime * (0.05 + seed * 0.012));
  vec2 cell = floor(at);
  if (chance(cell + seed) < 0.86) return 0.0;
  vec2 middle = 0.5 + (vec2(chance(cell + 3.1), chance(cell + 7.7)) - 0.5) * 0.5;
  vec2 from = (fract(at) - middle) / (0.1 + 0.16 * chance(cell + 1.3));
  float far = length(from);
  float ring = smoothstep(1.0, 0.86, far) * smoothstep(0.45, 0.95, far);
  float spark = smoothstep(0.4, 0.1, length(from - vec2(-0.4, -0.42)));
  return ring * 0.35 + spark;
}

void main() {
  vec2 screen = vec2(vAt.x, 1.0 - vAt.y) * uScreen;
  vec4 surface = texture(uSurface, vAt);
  float amount = surface.w;
  float soft = clamp(fwidth(amount), 0.02, 0.35);
  float isHoney = smoothstep(0.5 - soft, 0.5 + soft, amount);

  // The letters stand off the wall, so they shade it, and light that went through them warms it.
  vec2 thrown = vec2(0.055, -0.085) * uUnit / uScreen;
  float shade = texture(uWide, vAt - thrown).r;
  float near = texture(uWide, vAt - thrown * 0.3).r;
  vec3 wall = wallAt(vAt) * (1.0 - 0.78 * smoothstep(0.0, 0.85, shade)) * (1.0 - 0.45 * near);
  float through = smoothstep(0.12, 0.42, shade) * smoothstep(0.85, 0.42, shade);
  wall += vec3(0.85, 0.3, 0.02) * through * 0.2;
  vec3 picture = wall;

  if (isHoney > 0.0) {
    vec3 facing = normalize(vec3(-surface.xy, 1.0));
    float thick = clamp(surface.z, 0.0, 1.0);
    vec3 bent = refract(vec3(0.0, 0.0, -1.0), facing, 1.0 / 1.49);
    vec3 behind = wallAt(vAt + bent.xy * thick * 0.34 * uUnit / uScreen);

    float path = 0.18 + thick * thick * 1.25;
    vec3 amber = exp(-path * vec3(0.04, 0.78, 4.6));
    // Honey gathers the light that enters at the top left, and gives it back at the bottom right.
    float gathered = clamp(dot(facing.xy, normalize(vec2(0.5, -0.86))), 0.0, 1.0);
    float body = 0.95 - 0.35 * facing.y * (1.0 - thick * 0.4);
    vec3 honey = amber * (vec3(1.0, 0.84, 0.5) * body + behind * 1.5);
    honey += vec3(1.0, 0.6, 0.06) * pow(max(1e-6, gathered), 1.5) * 1.25;
    // A dark line where the surface turns away, which is what makes it look like glass.
    honey *= 0.42 + 0.58 * smoothstep(0.34, 0.72, thick + gathered * 0.4);

    float air = bubbles(screen, 0.085 * uUnit, 1.0) + bubbles(screen + 31.0, 0.05 * uUnit, 2.0);
    honey += vec3(1.0, 0.86, 0.5) * air * smoothstep(0.55, 0.85, thick) * 0.42;

    vec3 way = reflect(vec3(0.0, 0.0, -1.0), facing);
    float grazing = 0.05 + 0.95 * pow(1.0 - facing.z, 5.0);
    honey += roomAt(way) * min(1.0, grazing + 0.14);
    vec3 towardsSun = normalize(vec3(-0.42, 0.62, 0.72));
    honey += vec3(1.0, 0.97, 0.88) * pow(max(0.0, dot(way, towardsSun)), 130.0) * 2.4;
    picture = mix(wall, honey, isHoney);
  }
  picture = 1.0 - exp(-picture * 1.55);
  picture = mix(picture, picture * picture * (3.0 - 2.0 * picture), 0.45);
  picture = withBees(picture, screen);
  float corner = length((vAt - 0.5) * vec2(1.0, 0.92));
  picture *= 1.0 - 0.5 * smoothstep(0.3, 0.85, corner);
  colour = vec4(picture + (chance(vAt * 991.0 + fract(uTime)) - 0.5) * 0.012, 1.0);
}`;
