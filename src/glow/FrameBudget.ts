export interface Quality {
  /** Most sparks in the words. */
  sparks: number;
  /** Most canvas pixels per screen pixel. */
  pixelRatio: number;
}

/** Best first. A device that can't keep up moves on to the next. */
export const QUALITIES: readonly Quality[] = [
  { sparks: 24_000, pixelRatio: 2 },
  { sparks: 14_000, pixelRatio: 1.5 },
  { sparks: 7_000, pixelRatio: 1 },
];

/** Slower than about 45 frames a second looks rough. */
const SLOW_FRAME_MS = 22;
/** Phones saving power show 30 frames a second, whatever is drawn. */
const POWER_SAVING_FRAME_MS = 36;
/** Slower than this, a small step down won't help. */
const HOPELESS_FRAME_MS = 80;
const TIME_TO_JUDGE_MS = 1000;
/** Pages are busy while they load, so one slow second doesn't count. */
const SLOW_SECONDS_ALLOWED = 1;
/** Longer than this is a hidden tab, not slow drawing. */
const PAUSE_MS = 1500;

/**
 * Watches how long frames take, and lowers the quality where a device is too slow. Where that
 * doesn't help, the device is only holding frames back, and it gets full quality again.
 */
export class FrameBudget {
  private level = 0;
  private frames = 0;
  private total = 0;
  private slowSeconds = 0;
  private slowFrameMs = SLOW_FRAME_MS;
  /** Average frame at full quality, once that was found to be too slow. */
  private averageAtBest = 0;

  get quality(): Quality {
    return QUALITIES[this.level];
  }

  /** True when the quality has just changed, so the words need building again. */
  update(frameMs: number): boolean {
    const lowest = QUALITIES.length - 1;
    if (frameMs <= 0 || frameMs > PAUSE_MS) return false;
    this.frames += 1;
    this.total += frameMs;
    if (this.total < TIME_TO_JUDGE_MS) return false;

    const average = this.total / this.frames;
    this.frames = 0;
    this.total = 0;
    this.slowSeconds = average > this.slowFrameMs ? this.slowSeconds + 1 : 0;
    if (average <= HOPELESS_FRAME_MS && this.slowSeconds <= SLOW_SECONDS_ALLOWED) return false;

    this.slowSeconds = 0;
    if (this.level === lowest) return this.isHeldBack(average) && this.returnToBest();
    if (this.level === 0) this.averageAtBest = average;
    this.level = average > HOPELESS_FRAME_MS ? lowest : this.level + 1;
    return true;
  }

  /** Whether drawing far less made no difference, so drawing was never the slow part. */
  private isHeldBack(average: number): boolean {
    const isSteady = average > this.averageAtBest * 0.9 && average < POWER_SAVING_FRAME_MS;
    return isSteady && this.averageAtBest < POWER_SAVING_FRAME_MS;
  }

  private returnToBest(): boolean {
    this.level = 0;
    this.slowFrameMs = POWER_SAVING_FRAME_MS;
    return true;
  }
}
