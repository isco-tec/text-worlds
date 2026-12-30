const VERSION = '#version 300 es\nprecision highp float;\n';
export const COVER_IN = `${VERSION}in vec2 vAt;\nout vec4 colour;\n`;

/** Bits of liquid, as soft round spots that add up. Where they reach a half, there is liquid. */
export const BLOBS_VERTEX = `${VERSION}
layout(location=0) in vec4 aBlob; // x, y, radius, weight
uniform vec2 uScreen;
uniform float uRatio;
out float vWeight;
void main() {
  vec2 at = aBlob.xy / uScreen * 2.0 - 1.0;
  gl_Position = vec4(at.x, -at.y, 0.0, 1.0);
  gl_PointSize = max(1.0, aBlob.z * 2.0 * uRatio);
  vWeight = aBlob.w;
}`;

export const BLOBS_FRAGMENT = `${VERSION}
in float vWeight;
out vec4 colour;
void main() {
  vec2 at = gl_PointCoord * 2.0 - 1.0;
  float inside = max(0.0, 1.0 - dot(at, at));
  colour = vec4(inside * inside * vWeight, 0.0, 0.0, 1.0);
}`;

/** Liquid or none, without how much. */
export const SHAPE_FRAGMENT = `${COVER_IN}
uniform sampler2D uAmount;
void main() { colour = vec4(smoothstep(0.3, 0.7, texture(uAmount, vAt).r), 0.0, 0.0, 1.0); }`;

/** Rounds the shape into a surface: which way it faces, how thick it is, and where it ends. */
export const SURFACE_FRAGMENT = `${COVER_IN}
uniform sampler2D uAmount, uFine, uRound;
uniform vec2 uStep;
uniform float uSteep;
float height(vec2 at) {
  float thick = max(0.0, texture(uRound, at).r - 0.28) * 1.39;
  return sqrt(thick) * 0.7 + texture(uFine, at).r * 0.3;
}
void main() {
  vec2 slope = vec2(
    height(vAt + vec2(uStep.x, 0.0)) - height(vAt - vec2(uStep.x, 0.0)),
    height(vAt + vec2(0.0, uStep.y)) - height(vAt - vec2(0.0, uStep.y)));
  colour = vec4(slope * uSteep, height(vAt), texture(uAmount, vAt).r);
}`;
