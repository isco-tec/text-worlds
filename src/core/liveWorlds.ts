/** Browsers stop the oldest one at about 16, and phones run out of memory before that. */
export const MOST_LIVE = 8;

export interface LiveWorld {
  readonly isOnScreen: boolean;
  /** Gives the graphics chip back until it is seen again. */
  sleep: () => void;
}

/** Oldest first. */
let live: readonly LiveWorld[] = [];

export function leaveLive(world: LiveWorld): void {
  live = live.filter((other) => other !== world);
}

/** Call it before a world starts. Worlds that nobody sees make room, the longest awake first. */
export function joinLive(world: LiveWorld): void {
  leaveLive(world);
  const tooMany = live.length + 1 - MOST_LIVE;
  const leaving = live.filter((other) => !other.isOnScreen).slice(0, Math.max(0, tooMany));
  live = [...live.filter((other) => !leaving.includes(other)), world];
  leaving.forEach((other) => other.sleep());
}
