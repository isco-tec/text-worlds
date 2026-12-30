import { COVER, CROWD, GRAIN } from '../shared/glsl.js';

/** A cold evening: the sun has just gone behind the fields. */
export const DUSK_FRAGMENT = `${COVER}${GRAIN}
void main() {
  vec2 at = spotAt() / uScreen;
  float ratio = uScreen.x / uScreen.y, ground = 0.875;
  float up = clamp((ground - at.y) / ground, 0.0, 1.0);
  vec2 sun = vec2(0.66, ground - 0.035);
  float toSun = length((at - sun) * vec2(ratio * 0.75, 1.25));
  vec3 sky = mix(vec3(1.0, 0.5, 0.2), vec3(0.98, 0.56, 0.42), smoothstep(0.0, 0.16, up));
  sky = mix(sky, vec3(0.78, 0.5, 0.6), smoothstep(0.12, 0.42, up));
  sky = mix(sky, vec3(0.4, 0.42, 0.62), smoothstep(0.38, 1.0, up));
  sky += vec3(1.0, 0.62, 0.22) * (0.75 * exp(-toSun * 5.5) + 0.32 * exp(-toSun * 1.9));
  // Thin clouds, lit from below by the sun.
  vec2 high = vec2(at.x * ratio * 1.5 + uTime * 0.006, up * 5.5 + 0.6 * noise(vec2(at.x * 4.0, 2.0)));
  float cloud = fbm(high * vec2(1.0, 1.9)), under = fbm(high * vec2(1.0, 1.9) + vec2(0.0, 0.16));
  float thick = smoothstep(0.46, 0.76, cloud) * smoothstep(0.02, 0.2, up);
  vec3 lit = mix(vec3(0.62, 0.42, 0.55), vec3(1.0, 0.62, 0.45), clamp((cloud - under) * 5.0 + 0.55, 0.0, 1.0));
  lit = mix(lit, vec3(1.0, 0.72, 0.42), exp(-toSun * 2.2));
  sky = mix(sky, lit, thick * 0.72);
  float disc = smoothstep(0.036, 0.033, length((at - sun) * vec2(ratio, 1.0)));
  sky = mix(sky, vec3(1.35, 1.0, 0.62), disc);
  // Hills in haze, and then the dark field.
  float far = ground - 0.03 - 0.035 * fbm3(vec2(at.x * ratio * 2.2, 3.0)), mid = ground - 0.006 - 0.028 * fbm3(vec2(at.x * ratio * 5.0, 8.0)) - 0.007 * noise(vec2(at.x * ratio * 90.0, 1.0));
  sky = mix(sky, mix(vec3(0.55, 0.34, 0.4), vec3(0.95, 0.52, 0.3), exp(-toSun * 3.0)), smoothstep(far, far + 0.002, at.y));
  sky = mix(sky, vec3(0.2, 0.125, 0.18), smoothstep(mid, mid + 0.002, at.y));
  float soil = (at.y - ground) / (1.0 - ground);
  if (soil > 0.0) {
    float rows = sin((at.x - 0.62) * ratio * 60.0 / (0.12 + soil) + 2.0 * noise(vec2(at.x * 20.0, soil * 9.0)));
    vec3 earth = mix(vec3(0.17, 0.095, 0.115), vec3(0.03, 0.022, 0.04), smoothstep(0.0, 0.7, soil));
    earth += vec3(0.36, 0.15, 0.07) * smoothstep(0.55, 1.0, rows) * exp(-abs(at.x - sun.x) * 3.2) * (1.0 - soil) * 0.6;
    sky = mix(sky, earth, smoothstep(0.0, 0.03, soil));
  }
  sky += vec3(1.0, 0.45, 0.16) * 0.1 * near(at.y - ground, 0.05);
  colour = vec4(grain(sky), 1.0);
}`;

export const TREE_FRAGMENT = `#version 300 es
precision highp float;
in float vAcross;
out vec4 colour;
void main() {
  float solid = smoothstep(1.0, 0.7, abs(vAcross));
  colour = vec4(vec3(0.055, 0.032, 0.05) * solid, solid);
}`;

/** One small bird, seen from the side it flies to. Its wings beat. */
export const BIRD_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, way
layout(location=1) in vec4 aKind; // wing beat, haze, 0, 0
out vec2 vAt;
flat out vec2 vKind;
void main() {
  vec2 at = corner();
  float c = cos(aSpot.w), s = sin(aSpot.w);
  gl_Position = place(aSpot.xy + mat2(c, s, -s, c) * (at * aSpot.z));
  vAt = at;
  vKind = aKind.xy;
}`;

export const BIRD_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec2 vKind;
out vec4 colour;
void main() {
  float beat = sin(vKind.x), out1 = abs(vAt.y);
  float body = length(vAt * vec2(1.0, 3.4)) - 0.62;
  // Wings swept back, that get narrower when they are up or down.
  float span = 0.45 + 0.5 * abs(beat);
  float lead = 0.28 - out1 * 0.62;
  float wing = max(abs(vAt.x - lead) - 0.34 * (1.0 - out1 / span), out1 - span);
  float tail = max(abs(vAt.x + 0.68) - 0.2, out1 - 0.17);
  float solid = smoothstep(0.1, -0.1, min(body, min(wing, tail)));
  vec3 dark = mix(vec3(0.045, 0.028, 0.055), vec3(0.34, 0.2, 0.26), vKind.y);
  colour = vec4(dark * solid, solid);
}`;
