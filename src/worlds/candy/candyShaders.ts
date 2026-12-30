import { COVER_IN } from '../shared/liquidShaders.js';

export const CANDIES = {
  gumball: 0,
  mint: 1,
  jelly: 2,
  sprinkles: 3,
  striped: 4,
  wrapped: 5,
  lollipop: 6,
} as const;
export const CANDY_COLOURS = 8;

export const CANDY_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec4 aPlace; // x, y, radius, kind
layout(location=1) in vec4 aLook;  // how far it has rolled, colour, tilt, how solid it is
uniform vec2 uScreen;
uniform float uRatio, uShadow;
flat out vec4 vRoll;  // cosine and sine of the roll, then of the tilt
flat out vec3 vKind;  // kind, colour, how solid
out float vReach;
void main() {
  vRoll = vec4(cos(aLook.x), sin(aLook.x), cos(aLook.z), sin(aLook.z));
  vKind = vec3(aPlace.w, aLook.y, aLook.w);
  vReach = aPlace.w > 5.5 ? 4.3 : aPlace.w > 4.5 ? 2.1 : 1.08;
  if (uShadow > 0.5) vReach += 0.4;
  vec2 at = aPlace.xy + uShadow * vec2(0.3, 0.5) * aPlace.z;
  at = at / uScreen * 2.0 - 1.0;
  gl_Position = vec4(at.x, -at.y, 0.0, 1.0);
  gl_PointSize = max(1.0, aPlace.z * 2.0 * vReach * uRatio);
}`;

export const CANDY_FRAGMENT = `#version 300 es
precision highp float;
flat in vec4 vRoll;
flat in vec3 vKind;
in float vReach;
uniform float uShadow;
out vec4 colour;
const vec3 COLOURS[8] = vec3[8](
  vec3(1.0, 0.1, 0.34), vec3(1.0, 0.4, 0.05), vec3(1.0, 0.8, 0.08), vec3(0.45, 0.86, 0.12),
  vec3(0.08, 0.78, 0.86), vec3(0.2, 0.45, 1.0), vec3(0.64, 0.27, 0.98), vec3(1.0, 0.45, 0.72));
const vec3 CREAM = vec3(1.0, 0.95, 0.9);

// Twisted paper ends of a wrapped sweet, or a lollipop's stick, beside the round part.
float extras(vec2 at) {
  if (vKind.x > 5.5) return max(abs(at.x) - 0.1, max(-at.y, at.y - 4.1));
  if (vKind.x < 4.5) return 9.0;
  float out_ = abs(at.x);
  float fan = 0.12 + (out_ - 0.85) * 0.72 + 0.05 * sin(at.y * 24.0);
  return max(abs(at.y) - fan, max(0.8 - out_, out_ - 1.85 - 0.08 * cos(at.y * 11.0)));
}

vec3 painted(vec2 at, vec3 normal, vec3 tint) {
  // The candy's own directions, so the pattern rolls with it.
  vec3 own = vec3(at, normal.z);
  own.yz = mat2(vRoll.z, -vRoll.w, vRoll.w, vRoll.z) * own.yz;
  float far = length(at);
  if (vKind.x < 0.5) return tint;
  if (vKind.x < 1.5) {
    float turn = atan(at.y, at.x) * 4.0 + far * 3.2;
    return mix(CREAM, tint, smoothstep(-0.22, 0.22, sin(turn)));
  }
  if (vKind.x < 2.5) return tint;
  if (vKind.x < 3.5) {
    vec2 grid = at * 3.1 + vec2(0.5, 0.2);
    grid.x += 0.5 * mod(floor(grid.y), 2.0);
    float dot_ = smoothstep(0.38, 0.26, length(fract(grid) - 0.5)) * smoothstep(0.93, 0.8, far);
    return mix(vec3(0.27, 0.1, 0.055), CREAM, dot_);
  }
  if (vKind.x < 4.5) return mix(CREAM, tint, smoothstep(-0.18, 0.18, sin(atan(own.y, own.x) * 3.0)));
  if (vKind.x < 5.5) return mix(CREAM, tint, smoothstep(-0.2, 0.2, sin((at.x + at.y * 0.55) * 8.5)));
  float swirl = atan(at.y, at.x) + log(far + 0.08) * 3.4;
  return mix(CREAM, tint, smoothstep(-0.2, 0.2, sin(swirl * 2.0)));
}

void main() {
  vec2 seen = (gl_PointCoord * 2.0 - 1.0) * vReach;
  vec2 at = mat2(vRoll.x, -vRoll.y, vRoll.y, vRoll.x) * seen;
  float far = length(at);
  float part = extras(at);
  if (uShadow > 0.5) {
    float dark = smoothstep(0.4, -0.45, min(far - 1.0, part)) * 0.6 * vKind.z;
    colour = vec4(vec3(0.16, 0.0, 0.1) * dark, dark);
    return;
  }
  float edge = min(far - 1.0, part);
  float soft = fwidth(edge) * 0.75;
  float cover = (1.0 - smoothstep(-soft, soft, edge)) * vKind.z;
  if (cover < 0.004) discard;

  vec3 tint = COLOURS[int(vKind.y + 0.5)];
  bool isBall = far < 1.0;
  float high = sqrt(max(0.0, 1.0 - min(far, 1.0) * min(far, 1.0)));
  // Mints and lollipops are flat, with a round rim.
  bool isFlat = vKind.x > 5.5 || (vKind.x > 0.5 && vKind.x < 1.5);
  vec3 normal = vec3(seen, high);
  if (isFlat) normal = vec3(seen * smoothstep(0.55, 1.0, far) * 0.9, 0.55 + high * 0.6);
  if (!isBall) normal = vec3(sin(at.y * 24.0) * 0.55, 0.0, 0.8);
  normal = normalize(normal);
  vec3 paint = isBall ? painted(at, normal, tint) : vKind.x > 5.5 ? CREAM : mix(tint, CREAM, 0.3);

  vec3 lamp = normalize(vec3(-0.5, -0.68, 0.6));
  float facing = dot(normal, lamp);
  float light = 0.42 + 0.72 * smoothstep(-0.35, 0.95, facing);
  vec3 lit = paint * light;
  // Deep shade turns towards the wall's pink instead of gray.
  lit += paint * vec3(0.55, 0.1, 0.28) * smoothstep(0.3, 0.95, normal.y) * 0.5;
  if (vKind.x > 1.5 && vKind.x < 2.5) {
    // Light goes through jelly and gathers on its far side.
    float through = smoothstep(-0.15, 1.0, dot(seen, vec2(0.55, 0.72)));
    lit = paint * paint * 0.5 + paint * (0.28 + 0.95 * through) + CREAM * through * through * 0.28;
  }
  // The shop's window, and a softer lamp.
  vec3 way = reflect(vec3(0.0, 0.0, -1.0), normal);
  vec2 pane = (way.xy - vec2(-0.62, -0.72)) * mat2(0.94, 0.34, -0.34, 0.94);
  float window = smoothstep(0.36, 0.22, abs(pane.x)) * smoothstep(0.3, 0.17, abs(pane.y));
  window *= 1.0 - 0.65 * smoothstep(0.05, 0.025, abs(pane.x));
  float glow = pow(max(0.0, dot(way, lamp)), 7.0);
  float rim = pow(1.0 - normal.z, 3.0);
  if (isBall) lit += window * 0.82 + glow * 0.16 + vec3(1.0, 0.6, 0.8) * rim * 0.3;
  else lit += glow * 0.35;
  colour = vec4(min(lit, vec3(1.0)) * cover, cover);
}`;

/** The sweet shop: a striped wall, and shelves of candy jars out of focus. */
export const SHOP_BACKDROP = `${COVER_IN}
uniform vec2 uScreen;
uniform float uTime;
float chance(vec2 at) { return fract(sin(dot(at, vec2(41.3, 289.1))) * 43758.5); }
vec3 sweet(float pick) { return 0.56 + 0.44 * cos(6.2832 * (pick + vec3(0.02, 0.36, 0.64))); }
float box(vec2 at, vec2 size, float round_, float soft) {
  vec2 off = abs(at) - size + round_;
  return smoothstep(soft, -soft, length(max(off, 0.0)) + min(max(off.x, off.y), 0.0) - round_);
}
void main() {
  float wide = uScreen.x / uScreen.y;
  vec2 at = vec2((vAt.x - 0.5) * wide, vAt.y - 0.5);
  float stripe = smoothstep(-0.3, 0.3, sin(at.x * 27.0));
  vec3 wall = mix(vec3(0.82, 0.13, 0.42), vec3(0.93, 0.24, 0.52), stripe);
  for (int i = 0; i < 2; i++) {
    float shelf = i == 0 ? 0.17 : -0.23;
    float step_ = 0.31;
    float moved = at.x + float(i) * 0.14;
    float place = floor(moved / step_);
    vec2 inJar = vec2((fract(moved / step_) - 0.5) * step_, at.y - shelf);
    float pick = chance(vec2(place, float(i)));
    float tall = 0.082 + 0.03 * pick;
    float body = box(inJar - vec2(0.0, tall), vec2(0.098, tall), 0.035, 0.014);
    float lid = box(inJar - vec2(0.0, tall * 2.0 + 0.014), vec2(0.066, 0.016), 0.008, 0.012);
    // Candies in the jar, as soft spots of a few colors that go together.
    vec2 grid = inJar * 31.0;
    grid.x += 0.5 * mod(floor(grid.y), 2.0);
    float luck = chance(floor(grid) + place * 7.0);
    vec3 fill = sweet(pick + 0.2 * floor(luck * 3.0));
    float round_ = smoothstep(0.62, 0.2, length(fract(grid) - 0.5));
    fill = mix(wall * 0.62, fill, round_ * 0.9);
    float full = smoothstep(0.014, -0.014, inJar.y - tall * (1.35 + 0.4 * luck * 0.3));
    vec3 glass = mix(wall * 1.18 + 0.06, fill, full * 0.85);
    glass += 0.22 * smoothstep(0.018, 0.0, abs(inJar.x + 0.062)) * smoothstep(0.0, 0.04, inJar.y);
    wall *= 1.0 - 0.3 * box(inJar - vec2(0.02, tall - 0.02), vec2(0.115, tall + 0.02), 0.04, 0.05);
    wall = mix(wall, glass, body * 0.55);
    wall = mix(wall, vec3(1.0, 0.82, 0.86), lid * 0.7);
    float under = at.y - shelf;
    wall *= 1.0 - 0.42 * smoothstep(-0.13, -0.02, under) * smoothstep(0.0, -0.012, under);
    wall = mix(wall, vec3(1.0, 0.78, 0.84), smoothstep(0.013, 0.004, abs(under + 0.011)) * 0.85);
  }
  // Darker behind the words and at the edges, so candy and writing stand out.
  wall = mix(wall, vec3(0.6, 0.04, 0.32), 0.5);
  wall *= 1.0 - 0.62 * smoothstep(0.25, 1.05, length(at * vec2(0.8, 1.25)));
  vec2 lamp = vec2(-0.32 * wide, 0.62 + 0.01 * sin(uTime * 0.5));
  wall += vec3(1.0, 0.5, 0.55) * exp(-length(at - lamp) * 2.4) * 0.34;
  colour = vec4(wall + (chance(vAt * 777.0) - 0.5) * 0.012, 1.0);
}`;
