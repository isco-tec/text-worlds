/** How a sloth holds itself. Its hands or its seat are at 0, 0; y goes up, and z comes to the eye. */
export type PoseName = 'hang' | 'hammock' | 'nap' | 'sit';

type Spot = readonly [x: number, y: number, z: number];

export interface Mood {
  time: number;
  seed: number;
  /** From 0 to 1: it greets somebody. */
  wave: number;
  /** Where it looks, from -1 to 1. */
  lookX: number;
  lookY: number;
}

export interface Pose {
  body: Spot;
  bodySize: Spot;
  head: Spot;
  /** Turned to the side, up, and tipped over. */
  turn: Spot;
  /** Shoulder, elbow and hand, or hip, knee and foot. */
  limbs: ReadonlyArray<readonly [Spot, Spot, Spot]>;
  /** Which way the claws of each limb point. */
  claws: readonly Spot[];
  isAsleep: boolean;
}

/** The middle of what the picture of each pose has to show. */
export const POSE_MIDDLE: Record<PoseName, readonly [number, number]> = {
  hang: [0, -1.02],
  hammock: [0, -0.5],
  nap: [0.05, 0.2],
  sit: [0, 0.52],
};
export const POSE_REACH = 1.24;

const UP: Spot = [0, 1, 0];
const DOWN: Spot = [0, -1, 0.1];

const between = (a: Spot, b: Spot, part: number): Spot => [
  a[0] + (b[0] - a[0]) * part,
  a[1] + (b[1] - a[1]) * part,
  a[2] + (b[2] - a[2]) * part,
];

/** Some of the time, one arm gets tired and hangs down for a while. From 0 to 1. */
function lazy(time: number, seed: number): number {
  const part = (time * 0.055 + seed * 5.3) % 1;
  const ease = (x: number): number => Math.min(1, Math.max(0, x)) ** 2;
  return part < 0.62 ? 0 : ease((part - 0.62) / 0.12) * ease((1 - part) / 0.12);
}

function hang({ time, seed, wave, lookX, lookY }: Mood): Pose {
  const breath = 0.015 * Math.sin(time * 1.1 + seed * 9);
  const kick = 0.07 * Math.sin(time * 0.8 + seed * 20);
  const rest = lazy(time, seed) * (1 - wave);
  const greets = 0.2 * Math.sin(time * 4.6);
  const elbow = between([0.46, -0.52, 0.14], [0.66, -1.02, 0.2], wave);
  const hand = between([0.2, 0, 0.14], [0.92 + greets, -0.5, 0.34], wave);
  return {
    body: [0, -1.38, 0],
    bodySize: [0.45 + breath, 0.5, 0.38 + breath],
    head: [0, -0.86 + breath, 0.27],
    turn: [lookX * 0.75, lookY * 0.45, 0.14 * Math.sin(time * 0.4 + seed * 8) + 0.16 * wave],
    limbs: [
      [
        [-0.3, -1.05, 0],
        [-0.46, -0.52, 0.14],
        [-0.2, 0, 0.14],
      ],
      [
        [0.3, -1.05, 0],
        between(elbow, [0.58, -1.3, 0.22], rest),
        between(hand, [0.62, -1.78, 0.32], rest),
      ],
      [
        [-0.24, -1.68, 0.1],
        [-0.5, -1.66 + kick, 0.42],
        [-0.42, -2.04 + kick, 0.44],
      ],
      [
        [0.24, -1.68, 0.1],
        [0.5, -1.66 - kick, 0.42],
        [0.42, -2.04 - kick, 0.44],
      ],
    ],
    claws: [UP, rest > 0.5 ? DOWN : between(UP, [0.3, 1, 0.1], wave), DOWN, DOWN],
    isAsleep: false,
  };
}

function hammock({ time, seed, wave, lookX, lookY }: Mood): Pose {
  const breath = 0.02 * Math.sin(time * 0.9 + seed * 9);
  const greets = 0.16 * Math.sin(time * 4.6);
  const arm = between([-0.3, 0, 0.18], [-0.95, -0.02 + greets, 0.4], wave);
  return {
    body: [0.1, -0.86 + breath, 0],
    bodySize: [0.56, 0.38 - breath, 0.38],
    head: [-0.55, -0.8 + breath, 0.26],
    turn: [lookX * 0.7 + 0.12, lookY * 0.45, 0.32 + 0.08 * Math.sin(time * 0.5 + seed * 7)],
    limbs: [
      [[-0.2, -0.78, 0.2], between([-0.5, -0.36, 0.3], [-0.62, -0.42, 0.36], wave), arm],
      [
        [-0.26, -0.74, -0.2],
        [-0.62, -0.4, -0.14],
        [-0.56, 0, 0.06],
      ],
      [
        [0.48, -0.78, 0.2],
        [0.74, -0.4, 0.3],
        [0.42, 0, 0.18],
      ],
      [
        [0.5, -0.74, -0.2],
        [0.84, -0.42, -0.12],
        [0.68, 0, 0.06],
      ],
    ],
    claws: [between(UP, [-0.4, 1, 0.1], wave), UP, UP, UP],
    isAsleep: false,
  };
}

function nap({ time, seed, wave, lookX }: Mood): Pose {
  const breath = 0.025 * Math.sin(time * 0.8 + seed * 9);
  const swing = 0.06 * Math.sin(time * 0.7 + seed * 5);
  return {
    body: [0.3, 0.3, 0],
    bodySize: [0.52, 0.34 + breath, 0.38],
    head: [-0.36, 0.3 + breath * 0.6 + 0.12 * wave, 0.3],
    turn: [lookX * 0.4 * wave, -0.1 + 0.2 * wave, 0.34 - 0.26 * wave],
    limbs: [
      [
        [-0.02, 0.28, 0.24],
        [-0.02, -0.02, 0.44],
        [0.02 + swing, -0.46, 0.4],
      ],
      [
        [-0.2, 0.22, 0.05],
        [-0.74, 0.02, 0.24],
        [-0.74 - swing, -0.42, 0.26],
      ],
      [
        [0.6, 0.22, 0.2],
        [0.68, -0.04, 0.42],
        [0.62 + swing * 0.7, -0.46, 0.38],
      ],
      [
        [0.66, 0.24, -0.1],
        [0.86, 0.1, 0.02],
        [0.94, -0.26, 0.06],
      ],
    ],
    claws: [DOWN, DOWN, DOWN, DOWN],
    isAsleep: wave < 0.35,
  };
}

function sit({ time, seed, wave, lookX, lookY }: Mood): Pose {
  const breath = 0.015 * Math.sin(time * 1.1 + seed * 9);
  const kick = 0.09 * Math.sin(time * 1.2 + seed * 20);
  const greets = 0.22 * Math.sin(time * 4.6);
  return {
    body: [0, 0.42, 0],
    bodySize: [0.45 + breath, 0.48, 0.38 + breath],
    head: [0, 0.99 + breath, 0.16],
    turn: [lookX * 0.75, lookY * 0.45, 0.12 * Math.sin(time * 0.45 + seed * 8) - 0.12 * wave],
    limbs: [
      [
        [-0.32, 0.68, 0.05],
        [-0.54, 0.34, 0.22],
        [-0.24, 0.16, 0.46],
      ],
      [
        [0.32, 0.68, 0.05],
        between([0.54, 0.34, 0.22], [0.66, 0.62, 0.2], wave),
        between([0.24, 0.16, 0.46], [0.86 + greets, 1.12, 0.36], wave),
      ],
      [
        [-0.24, 0.14, 0.14],
        [-0.36, 0.05, 0.5],
        [-0.33, -0.38 + kick * 0.5, 0.5 + kick],
      ],
      [
        [0.24, 0.14, 0.14],
        [0.36, 0.05, 0.5],
        [0.33, -0.38 - kick * 0.5, 0.5 - kick],
      ],
    ],
    claws: [[0.8, -0.5, 0.2], between([-0.8, -0.5, 0.2], [0.2, 1, 0.1], wave), DOWN, DOWN],
    isAsleep: false,
  };
}

export const POSES: Record<PoseName, (mood: Mood) => Pose> = { hang, hammock, nap, sit };

/** Rows that turn a place around the head into a place on it. */
export function headRows([yaw, pitch, roll]: Spot): Float32Array {
  const [cy, sy, cp, sp, cr, sr] = [
    Math.cos(yaw),
    Math.sin(yaw),
    Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(roll),
    Math.sin(roll),
  ];
  const right: Spot = [cy * cr + sy * sp * sr, cp * sr, -sy * cr + cy * sp * sr];
  const up: Spot = [-cy * sr + sy * sp * cr, cp * cr, sy * sr + cy * sp * cr];
  const ahead: Spot = [sy * cp, -sp, cy * cp];
  return new Float32Array([...right, 0, ...up, 0, ...ahead, 0]);
}
