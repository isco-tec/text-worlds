export type Colour = readonly [number, number, number];

export interface Touch {
  way: number;
  colour: Colour;
}

interface Star {
  /** From 0 to 1 over the screen. */
  x: number;
  y: number;
  size: number;
  /** Which way the sky turns around it. */
  spin: number;
}

const STARS: readonly Star[] = [
  { x: 0.9, y: 0.15, size: 0.135, spin: 1 },
  { x: 0.1, y: 0.17, size: 0.07, spin: -1 },
  { x: 0.31, y: 0.07, size: 0.045, spin: 1 },
  { x: 0.67, y: 0.09, size: 0.055, spin: -1 },
  { x: 0.05, y: 0.52, size: 0.05, spin: 1 },
  { x: 0.96, y: 0.55, size: 0.045, spin: -1 },
];
/** Large turns in the wind, without a star in the middle. */
const SWIRLS: readonly Star[] = [
  { x: 0.5, y: 0.1, size: 0.2, spin: 1 },
  { x: 0.28, y: 0.68, size: 0.17, spin: -1 },
  { x: 0.74, y: 0.7, size: 0.16, spin: 1 },
];
const HILLS = 0.83;

const mix = (a: Colour, b: Colour, share: number): Colour => {
  const part = Math.min(1, Math.max(0, share));
  return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part, a[2] + (b[2] - a[2]) * part];
};

const NIGHT: readonly Colour[] = [
  [0.05, 0.12, 0.38],
  [0.08, 0.24, 0.58],
  [0.16, 0.42, 0.72],
  [0.36, 0.62, 0.78],
  [0.06, 0.16, 0.46],
];
const GOLD: Colour = [1, 0.8, 0.22];
const PALE: Colour = [0.98, 0.95, 0.68];
const FIELD: readonly Colour[] = [
  [0.05, 0.13, 0.22],
  [0.08, 0.25, 0.27],
  [0.13, 0.34, 0.26],
  [0.04, 0.08, 0.2],
];

/** What the painter puts at a place: a night sky that turns around its stars, over dark hills. */
export function paintSky(x: number, y: number, wide: number, high: number, time: number): Touch {
  const [u, v] = [x / wide, y / high];
  const ratio = wide / high;
  const hill = HILLS + 0.035 * Math.sin(u * 7 + 1) + 0.02 * Math.sin(u * 17);
  if (v > hill) return paintHill(u, v - hill);
  let [flowX, flowY] = [0.55, 0.16 * Math.sin(u * 9 + v * 6 + time * 0.1)];
  let ring = 0;
  let shine = 0;
  for (const { x: sx, y: sy, size, spin } of [...STARS, ...SWIRLS]) {
    const [dx, dy] = [(u - sx) * ratio, v - sy];
    const far = Math.hypot(dx, dy) + 1e-4;
    const pull = Math.exp(-((far / (size * 1.7)) ** 2)) * 3.4;
    flowX += (-dy / far) * pull * spin;
    flowY += (dx / far) * pull * spin;
    ring += pull * Math.sin((far / size) * 9 - time * 0.5);
  }
  for (const { x: sx, y: sy, size } of STARS) {
    const far = Math.hypot((u - sx) * ratio, v - sy) / size;
    shine = Math.max(
      shine,
      Math.exp(-far * far * 1.1) * 1.25,
      far < 1.7 ? 0.42 + 0.3 * Math.sin(far * 9) : 0
    );
  }
  const wave = 0.5 + 0.5 * Math.sin(u * 13 + v * 19 + ring * 1.4 + Math.random() * 1.6);
  const blue = NIGHT[Math.min(NIGHT.length - 1, Math.floor(wave * NIGHT.length))];
  const sky = mix(blue, [0.4, 0.68, 0.72], (v - 0.55) * 1.1 * Math.random());
  const colour = mix(
    sky,
    shine > 0.85 ? PALE : GOLD,
    (shine - 0.22) * 1.5 * (0.6 + 0.6 * Math.random())
  );
  return { way: Math.atan2(flowY, flowX), colour };
}

/** Hills with a village: small windows with light in the dark. */
function paintHill(u: number, down: number): Touch {
  const isWindow = down > 0.02 && down < 0.1 && Math.random() < 0.045;
  const row = Math.floor((down * 26 + Math.sin(u * 11) + Math.random()) % FIELD.length);
  const colour = isWindow ? GOLD : FIELD[Math.max(0, row)];
  return { way: 0.35 * Math.cos(u * 7 + 1 + down * 20), colour };
}

/** The words: warm, like a lamp in the window, each letter a little different. */
const WARM: ReadonlyArray<readonly Colour[]> = [
  [
    [1, 0.77, 0.12],
    [1, 0.9, 0.42],
    [0.98, 0.58, 0.06],
  ],
  [
    [0.98, 0.42, 0.1],
    [1, 0.62, 0.24],
    [0.9, 0.24, 0.1],
  ],
  [
    [1, 0.86, 0.3],
    [1, 0.96, 0.66],
    [0.98, 0.7, 0.14],
  ],
  [
    [0.94, 0.27, 0.2],
    [1, 0.48, 0.32],
    [0.8, 0.13, 0.16],
  ],
  [
    [1, 0.67, 0.16],
    [1, 0.84, 0.44],
    [0.96, 0.46, 0.1],
  ],
];

export function warmColour(letter: number): Colour {
  const set = WARM[letter % WARM.length];
  const base = set[Math.floor(Math.random() * set.length)];
  return mix(base, [1, 1, 0.9], Math.random() * 0.14);
}
