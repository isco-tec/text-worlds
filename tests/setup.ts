import { beforeEach, vi } from 'vitest';

/** What the tests can say about the person at the screen. */
export const media = { reduced: false, forced: false };
const watchers = new Set<{ query: string; listener: () => void }>();

export function setMedia(next: Partial<typeof media>): void {
  Object.assign(media, next);
  [...watchers].forEach(({ listener }) => listener());
}

export const observers: { seen: FakeSeen[]; sized: FakeSized[] } = { seen: [], sized: [] };

class FakeSeen {
  constructor(private readonly told: (entries: Array<{ isIntersecting: boolean }>) => void) {
    observers.seen.push(this);
  }
  observe = vi.fn();
  disconnect = vi.fn();
  tell = (isIntersecting: boolean): void => this.told([{ isIntersecting }]);
}

class FakeSized {
  constructor(readonly tell: () => void) {
    observers.sized.push(this);
  }
  observe = vi.fn();
  disconnect = vi.fn();
}

const isMatching = (query: string): boolean =>
  query.includes('reduced-motion') ? media.reduced : query.includes('forced') && media.forced;

beforeEach(() => {
  Object.assign(media, { reduced: false, forced: false });
  Object.assign(observers, { seen: [], sized: [] });
  watchers.clear();
  vi.stubGlobal('IntersectionObserver', FakeSeen);
  vi.stubGlobal('ResizeObserver', FakeSized);
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return isMatching(query);
    },
    addEventListener: (_: string, listener: () => void) => watchers.add({ query, listener }),
    removeEventListener: (_: string, listener: () => void) =>
      watchers.forEach((watcher) => watcher.listener === listener && watchers.delete(watcher)),
  }));
});

export const countWatchers = (): number => watchers.size;
