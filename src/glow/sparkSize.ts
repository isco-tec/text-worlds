/** Finer than this can't be seen, and takes long to work out on a large screen. */
const FINEST_SPACING = 1;
const SPACING_PER_GAP = 0.4;
/** Huge sparks only cover each other, and a link asking for them could freeze a phone. */
const LARGEST_SPARK = 16;

/** Distance between sparks for a setting of the gap, in screen pixels. */
export const sparkSpacing = (gap: number): number =>
  Math.max(FINEST_SPACING, gap * SPACING_PER_GAP);

/** Width of a spark. Sparks that had to move apart grow, so the letters stay filled. */
export const sparkSize = (size: number, gap: number, spacing: number): number =>
  Math.min(LARGEST_SPARK, (size * spacing) / sparkSpacing(gap));
