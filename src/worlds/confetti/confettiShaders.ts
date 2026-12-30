import { CHANCE } from '../shared/glsl.js';
import { COVER_IN } from '../shared/liquidShaders.js';

/** What a piece is cut into. */
export const SHAPES = { strip: 0, dot: 1, square: 2, star: 3, ribbon: 4 } as const;
export const PAPER_COLOURS = 8;
/** The colours after the paper ones, which shine like metal. */
export const FOILS = { gold: 8, silver: 9, rose: 10 } as const;
/** A piece's shape and colour travel as one number. */
export const kindOf = (shape: number, colour: number): number => shape * 16 + colour;

/** One piece of paper that turns in space. */
export const PAPER_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec4 aPlace; // x, y, half its length, kind
layout(location=1) in vec4 aTurn;  // around three axes, then how far out of focus
uniform vec2 uScreen;
uniform float uRatio, uShadow;
flat out mat2 vToPaper;
flat out vec3 vFacing, vAcross;
flat out vec3 vKind; // shape, colour, blur
out float vReach;
void main() {
  vec3 s = sin(aTurn.xyz), c = cos(aTurn.xyz);
  vec3 across = vec3(c.y * c.z, c.y * s.z, -s.y);
  vec3 along = vec3(s.x * s.y * c.z - c.x * s.z, s.x * s.y * s.z + c.x * c.z, s.x * c.y);
  vec3 facing = cross(across, along);
  float size = facing.z;
  size = (size < 0.0 ? -1.0 : 1.0) * max(abs(size), 0.09);
  vToPaper = mat2(along.y, -across.y, -along.x, across.x) / size;
  vFacing = facing;
  vAcross = across;
  float shape = floor(aPlace.w / 16.0);
  vKind = vec3(shape, aPlace.w - shape * 16.0, aTurn.w + uShadow * 0.3);
  vReach = 1.25 + vKind.z;
  vec2 at = aPlace.xy + uShadow * vec2(0.42, 0.62) * aPlace.z;
  at = at / uScreen * 2.0 - 1.0;
  gl_Position = vec4(at.x, -at.y, 0.0, 1.0);
  gl_PointSize = max(1.0, aPlace.z * 2.0 * vReach * uRatio);
}`;

export const PAPER_FRAGMENT = `#version 300 es
precision highp float;
flat in mat2 vToPaper;
flat in vec3 vFacing, vAcross, vKind;
in float vReach;
uniform float uShadow;
out vec4 colour;
const vec3 COLOURS[11] = vec3[11](
  vec3(1.0, 0.13, 0.42), vec3(1.0, 0.42, 0.06), vec3(1.0, 0.82, 0.08), vec3(0.35, 0.88, 0.22),
  vec3(0.06, 0.8, 0.92), vec3(0.18, 0.42, 1.0), vec3(0.62, 0.26, 1.0), vec3(1.0, 0.97, 0.92),
  vec3(1.0, 0.7, 0.2), vec3(0.8, 0.86, 1.0), vec3(1.0, 0.5, 0.55));

float outline(vec2 at, float shape) {
  if (shape < 0.5) return max(abs(at.x) - 1.0, abs(at.y) - 0.52);
  if (shape < 1.5) return length(at) - 0.74;
  if (shape < 2.5) return max(abs(at.x), abs(at.y)) - 0.7;
  if (shape < 3.5) {
    float turn = mod(atan(at.x, at.y) + 0.6283, 1.2566) - 0.6283;
    vec2 point = length(at) * vec2(cos(turn), abs(sin(turn)));
    return dot(point - vec2(1.0, 0.0), normalize(vec2(0.42, 0.62)));
  }
  return max(abs(at.x) - 1.15, abs(at.y) - 0.62);
}

void main() {
  vec2 at = vToPaper * ((gl_PointCoord * 2.0 - 1.0) * vReach);
  float edge = outline(at, vKind.x);
  float soft = max(fwidth(edge), vKind.z);
  float cover = 1.0 - smoothstep(-soft * 0.6, soft * 0.6, edge);
  if (cover <= 0.004) discard;
  if (uShadow > 0.5) { colour = vec4(vec3(0.02, 0.0, 0.05) * cover * 0.55, cover * 0.55); return; }

  // Paper is never quite flat, so the light slides over it.
  bool isBack = vFacing.z < 0.0;
  vec3 facing = normalize((isBack ? -vFacing : vFacing) + vAcross * at.x * 0.42);
  vec3 lamp = normalize(vec3(-0.45, -0.7, 0.62));
  float light = max(0.0, dot(facing, lamp));
  vec3 paper = COLOURS[int(vKind.y + 0.5)];
  vec3 lit;
  if (vKind.y > 7.5) {
    // Foil shows the room: a bright window, a dark wall and a warm floor.
    vec3 way = reflect(vec3(0.0, 0.0, -1.0), facing);
    float room = 0.2 + 0.55 * smoothstep(0.25, -0.7, way.y) + 0.25 * smoothstep(0.2, 0.7, way.x);
    float flash = pow(max(0.0, dot(way, lamp)), 22.0);
    lit = paper * paper * room * 1.5 + mix(paper, vec3(1.0), 0.75) * flash * 2.6;
  } else {
    if (isBack) paper = mix(paper, vec3(1.0), 0.3);
    float flash = pow(max(0.0, dot(reflect(vec3(0.0, 0.0, -1.0), facing), lamp)), 14.0);
    lit = paper * (0.36 + 0.82 * light) + vec3(1.0, 0.95, 0.9) * flash * 0.3;
  }
  lit = min(lit, vec3(1.0));
  // Out of focus, a piece is wide and faint.
  float strength = cover / (1.0 + vKind.z * 1.4);
  colour = vec4(lit * strength, strength);
}`;

/** The party: a dark room, lamps that sweep it, a string of lights, and spots from a mirror ball. */
export const PARTY_BACKDROP = `${COVER_IN}
uniform vec2 uScreen;
uniform float uTime, uCheer;
${CHANCE}
vec3 festive(float pick) { return 0.55 + 0.45 * cos(6.2832 * (pick + vec3(0.0, 0.33, 0.62))); }

vec3 beam(vec2 at, vec2 from, float turn, vec3 tint) {
  vec2 way = at - from;
  float far = length(way);
  float off = abs(atan(way.x, -way.y) - turn);
  return tint * smoothstep(0.2, 0.0, off) * exp(-far * 1.5) * smoothstep(0.0, 0.25, far);
}

void main() {
  float wide = uScreen.x / uScreen.y;
  vec2 at = vec2((vAt.x - 0.5) * wide, vAt.y - 0.5); // y is up, and the height is 1
  vec3 room = mix(vec3(0.03, 0.008, 0.075), vec3(0.17, 0.022, 0.2), smoothstep(-0.75, 0.55, vAt.y - 0.5));
  room += vec3(0.4, 0.05, 0.3) * exp(-dot(at, at) * 3.4) * 0.42;

  room += beam(at, vec2(-0.42 * wide, 0.72), 0.5 + 0.42 * sin(uTime * 0.43), vec3(1.0, 0.2, 0.55)) * 0.62;
  room += beam(at, vec2(0.42 * wide, 0.72), -0.5 + 0.42 * sin(uTime * 0.37 + 2.0), vec3(0.2, 0.5, 1.0)) * 0.72;
  room += beam(at, vec2(0.0, 0.78), 0.6 * sin(uTime * 0.29 + 1.0), vec3(1.0, 0.65, 0.2)) * 0.4;

  // The mirror ball hangs above the picture, so its spots spread out from there.
  vec2 fromBall = at - vec2(0.0, 0.95);
  vec2 spots = vec2(atan(fromBall.x, -fromBall.y) * 6.5 + uTime * 0.22, log(length(fromBall)) * 6.0);
  vec2 cell = floor(spots);
  vec2 inSpot = fract(spots) - 0.5;
  float luck = chance(mod(cell, 97.0));
  float spot = smoothstep(0.24, 0.12, length(inSpot * vec2(1.0, 1.25))) * step(0.42, luck);
  room += mix(vec3(1.0, 0.85, 0.95), festive(luck * 3.0), 0.55) * spot * (0.07 + 0.09 * luck + 0.16 * uCheer);

  // Lights on two strings, out of focus.
  for (int i = 0; i < 2; i++) {
    float string = float(i);
    float step = 0.17 + 0.05 * string;
    float place = floor(at.x / step + 0.5);
    for (float side = -1.0; side <= 1.0; side++) {
      float bulb = place + side;
      float x = bulb * step;
      float swing = 0.006 * sin(uTime * 0.8 + bulb * 0.7 + string * 2.0);
      float y = 0.47 - string * 0.075 - 0.09 * cos(x * (3.6 - string)) + swing;
      float far = length(at - vec2(x + swing, y));
      float size = 0.036 - 0.01 * string;
      float disc = smoothstep(size, size * 0.82, far) * (0.55 + 0.45 * smoothstep(0.3, 1.0, far / size));
      float twinkle = 0.7 + 0.3 * sin(uTime * 1.7 + bulb * 2.4 + string);
      room += festive(bulb * 0.19 + string * 0.4) * (disc * 0.42 + exp(-far * 17.0) * 0.12) * twinkle;
    }
  }
  room = 1.0 - exp(-room * 1.5);
  room += (chance(vAt * 991.0 + fract(uTime)) - 0.5) * 0.014;
  colour = vec4(room, 1.0);
}`;
