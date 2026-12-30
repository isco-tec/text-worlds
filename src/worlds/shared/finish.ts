import { COVER, GRAIN } from './glsl.js';

interface Finish {
  /** How strong each soft copy of the light is, from the narrowest. */
  glow: readonly number[];
  exposure?: number;
  /** How dark the corners get, from 0 to 1. */
  corners?: number;
  /** Changes `light` before it is turned into a picture. */
  extra?: string;
}

/** The last pass: the picture `scene`, with the light that spreads from its bright parts. */
export function finishShader({ glow, exposure = 1, corners = 0.35, extra = '' }: Finish): string {
  return `${COVER}${GRAIN}
uniform sampler2D uScene${glow.map((_, i) => `, uGlow${i}`).join('')};
void main() {
  vec2 spot = spotAt();
  vec3 light = texture(uScene, vAt).rgb;
  ${glow.map((strength, i) => `light += texture(uGlow${i}, vAt).rgb * ${strength.toFixed(3)};`).join('\n  ')}
  ${extra}
  vec2 from = vAt - 0.5;
  light *= ${exposure.toFixed(3)} * (1.0 - ${corners.toFixed(3)} * smoothstep(0.12, 0.62, dot(from, from) * 1.6));
  colour = vec4(grain(film(light)), 1.0);
}`;
}

/** What the last pass reads: the scene, and as many soft copies as the world has. */
export const finishFrom = (scene: string, glows: number): Record<string, string> => ({
  uScene: scene,
  ...Object.fromEntries(Array.from({ length: glows }, (_, i) => [`uGlow${i}`, `glow${i}`])),
});
