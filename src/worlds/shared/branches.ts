import { CROWD } from './glsl.js';

/** A piece of a branch, thick at one end and thinner at the other. */
export interface Stroke {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  w0: number;
  w1: number;
  /** How many forks it is away from the trunk. */
  depth: number;
  seed: number;
}

/** The same numbers every time, for things that must not change between two frames. */
export function makeRandom(seed: number): () => number {
  let state = Math.floor(seed * 2 ** 31) || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

interface TreePlan {
  x: number;
  y: number;
  /** Which way it grows. Up is -PI / 2. */
  way: number;
  length: number;
  width: number;
  forks: number;
  random: () => number;
  /** How far apart branches spread. */
  spread?: number;
}

/** A bare tree, or a single branch with its twigs. */
export function growTree(plan: TreePlan): Stroke[] {
  const { x, y, way, length, width, forks, random, spread = 0.55 } = plan;
  const strokes: Stroke[] = [];
  const grow = (from: Omit<TreePlan, 'random' | 'spread' | 'forks'>, depth: number): void => {
    let { x: x0, y: y0, way: turn, width: w0 } = from;
    const pieces = 3;
    for (let i = 0; i < pieces; i++) {
      turn += (random() - 0.5) * 0.34;
      const step = from.length / pieces;
      const x1 = x0 + Math.cos(turn) * step;
      const y1 = y0 + Math.sin(turn) * step;
      const w1 = w0 * 0.86;
      strokes.push({ x0, y0, x1, y1, w0, w1, depth, seed: random() });
      [x0, y0, w0] = [x1, y1, w1];
      if (i === pieces - 2 && depth < forks && random() < 0.6)
        grow(
          side({ x: x0, y: y0, way: turn, length: from.length * 0.6, width: w0 * 0.55 }),
          depth + 1
        );
    }
    if (depth >= forks) return;
    [-1, 1].forEach((hand) =>
      grow(
        {
          x: x0,
          y: y0,
          way: turn + hand * spread * (0.55 + random() * 0.7),
          length: from.length * (0.66 + random() * 0.2),
          width: w0 * 0.72,
        },
        depth + 1
      )
    );
  };
  const side = <Limb extends { way: number }>(limb: Limb): Limb => ({
    ...limb,
    way: limb.way + (random() < 0.5 ? -1 : 1) * spread * 1.4,
  });
  grow({ x, y, way, length, width }, 0);
  return strokes;
}

/** Strokes as rectangles. `vAcross` runs from -1 to 1 over the branch, and `vAlong` along it. */
export const STROKE_VERTEX = `${CROWD}
layout(location=0) in vec4 aEnds;
layout(location=1) in vec4 aKind; // width at both ends, two numbers for the shader
out float vAcross, vAlong;
flat out vec2 vKind;
out vec2 vSpot;
void main() {
  vec2 at = corner(), along = aEnds.zw - aEnds.xy;
  float far = max(0.001, length(along)), wide = at.x < 0.0 ? aKind.x : aKind.y;
  along /= far;
  vec2 spot = (at.x < 0.0 ? aEnds.xy : aEnds.zw) + along * at.x * wide * 0.45 + vec2(-along.y, along.x) * at.y * max(wide, 0.7 / uRatio);
  gl_Position = place(spot);
  vAcross = at.y;
  vAlong = at.x * 0.5 + 0.5;
  vKind = aKind.zw;
  vSpot = spot;
}`;
