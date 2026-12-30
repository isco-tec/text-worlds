/** Red, green and blue as amounts of light. They add up where sparks overlap. */
export type Light = readonly [number, number, number];

/** Pink, orange, yellow and green, and a violet, tuned to glow rather than turn white. */
export const PINK: Light = [1, 0.05, 0.28];
export const ORANGE: Light = [1, 0.36, 0.06];
export const YELLOW: Light = [1, 0.82, 0.08];
export const GREEN: Light = [0.12, 0.95, 0.3];
export const VIOLET: Light = [0.5, 0.12, 1];

export const FIREWORK_COLOURS: readonly Light[] = [PINK, YELLOW, GREEN, VIOLET, ORANGE];

/** Across the words, from the first letter to the last. Pink is there twice, to hold it longer. */
export const WORD_COLOURS: readonly Light[] = [PINK, PINK, ORANGE, YELLOW];
