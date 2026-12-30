import { Neighbors } from './Neighbors.js';

export interface WebNode {
  x: number;
  y: number;
  /** Seconds from the start until it appears. */
  bornAt: number;
  /** From 0 to 1, by chance. */
  seed: number;
}

export interface WebLink {
  from: number;
  to: number;
  length: number;
  /** Seconds from the start until it begins to grow, from `from` to `to`. */
  bornAt: number;
  /** Seconds it takes to grow. */
  grows: number;
  /** From one letter to another. */
  isBridge: boolean;
}

export interface Web {
  nodes: WebNode[];
  links: WebLink[];
  /** Seconds until everything has grown. */
  formedAt: number;
}

interface WebOptions {
  xs: Float32Array;
  ys: Float32Array;
  /** Distance between the points above. */
  spacing: number;
  /** Least distance between two nodes. */
  apart: number;
  /** Pixels a link grows in a second. */
  speed: number;
  /** Seconds from the start of the first letter to the start of the last. */
  across: number;
  isRightToLeft: boolean;
  /** Links every letter to the rest of the words, over the gaps between them. */
  isJoined?: boolean;
}

type Point = Pick<WebNode, 'x' | 'y'>;
/** Links are no longer than this many times the least distance between nodes. */
const LONGEST = 2.1;
/** Where along a link there has to be ink. One may miss, because the ink has small holes. */
const CHECKS = [0.15, 0.28, 0.4, 0.5, 0.6, 0.72, 0.85];
const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Threads words like beads: nodes along the middle of the letters, linked where there is ink. */
export function buildWeb(options: WebOptions): Web {
  const nodes = pickNodes(options);
  const pairs = linkUp(nodes, options);
  const bridges = options.isJoined ? joinUp(nodes, pairs) : [];
  return grow(nodes, [...pairs, ...bridges], options, pairs.length);
}

/** The middle of a stroke has the most ink around it, so those places are taken first. */
function pickNodes({ xs, ys, apart }: WebOptions): Point[] {
  const count = xs.length;
  const width = xs.reduce((a, b) => Math.max(a, b), 1);
  const height = ys.reduce((a, b) => Math.max(a, b), 1);
  const near = new Neighbors();
  const reach = apart * 0.55;
  near.reset(width + 1, height + 1, reach, count);
  for (let i = 0; i < count; i++) near.add(i, xs[i], ys[i]);
  const ink = Float32Array.from(xs, (x, i) => {
    let sum = 0;
    near.around(x, ys[i], (other) => {
      if (Math.hypot(xs[other] - x, ys[other] - ys[i]) < reach) sum += 1;
    });
    return sum * (0.9 + Math.random() * 0.2);
  });
  const order = Array.from(ink.keys()).sort((a, b) => ink[b] - ink[a]);

  const taken = new Neighbors();
  taken.reset(width + 1, height + 1, apart, count);
  const nodes: Point[] = [];
  for (const i of order) {
    const place = { x: xs[i], y: ys[i] };
    let isFree = true;
    taken.around(place.x, place.y, (other) => {
      if (distance(nodes[other], place) < apart) isFree = false;
    });
    if (!isFree) continue;
    taken.add(nodes.length, place.x, place.y);
    nodes.push(place);
  }
  return nodes;
}

function linkUp(nodes: readonly Point[], { xs, ys, spacing, apart }: WebOptions): number[][] {
  const cell = spacing * 1.7;
  const key = (x: number, y: number): number =>
    Math.floor(y / cell) * 100_000 + Math.floor(x / cell);
  const inked = new Set(Array.from(xs, (x, i) => key(x, ys[i])));
  const isOnInk = (a: Point, b: Point): boolean =>
    CHECKS.filter((at) => inked.has(key(a.x + (b.x - a.x) * at, a.y + (b.y - a.y) * at))).length >=
    CHECKS.length - 1;

  const near = nodes.map((node) =>
    nodes.flatMap((other, i) => {
      const far = distance(node, other);
      return far > 0 && far < apart * LONGEST ? [{ i, far }] : [];
    })
  );
  return nodes.flatMap((node, a) =>
    near[a].flatMap(({ i: b, far }) => {
      if (b <= a || !isOnInk(node, nodes[b])) return [];
      // A detour through a third node that is close to both makes this link needless.
      const isNeedless = near[a].some(
        ({ i: c, far: toC }) => c !== b && toC < far && distance(nodes[c], nodes[b]) < far
      );
      return isNeedless ? [] : [[a, b]];
    })
  );
}

/** The shortest links that make one web out of many. */
function joinUp(nodes: readonly Point[], pairs: readonly number[][]): number[][] {
  const above = Array.from(nodes.keys());
  const rootOf = (i: number): number => {
    let root = i;
    while (above[root] !== root) root = above[root];
    above[i] = root;
    return root;
  };
  for (const [a, b] of pairs) above[rootOf(a)] = rootOf(b);
  const candidates = nodes.flatMap((node, a) =>
    nodes
      .slice(a + 1)
      .map((other, i) => ({ a, b: a + 1 + i, far: distance(node, other) }))
      .filter(({ b }) => rootOf(a) !== rootOf(b))
  );
  return candidates
    .sort((one, other) => one.far - other.far)
    .flatMap(({ a, b }) => {
      if (rootOf(a) === rootOf(b)) return [];
      above[rootOf(a)] = rootOf(b);
      return [[a, b]];
    });
}

/** Works out when everything appears: letters in reading order, each from one end to the other. */
function grow(
  points: readonly Point[],
  pairs: readonly number[][],
  { speed, across, isRightToLeft }: WebOptions,
  firstBridge: number
): Web {
  const linked = points.map((): number[] => []);
  for (const [a, b] of pairs) {
    linked[a].push(b);
    linked[b].push(a);
  }
  const left = points.reduce((low, { x }) => Math.min(low, x), Infinity);
  const width = Math.max(1, points.reduce((high, { x }) => Math.max(high, x), 0) - left);
  const place = ({ x }: Point): number =>
    isRightToLeft ? 1 - (x - left) / width : (x - left) / width;
  const born = points.map(() => Infinity);
  const inOrder = Array.from(points.keys()).sort((a, b) => place(points[a]) - place(points[b]));
  for (const first of inOrder) {
    if (born[first] !== Infinity) continue;
    born[first] = place(points[first]) * across;
    const queue = [first];
    for (let next = queue.shift(); next !== undefined; next = queue.shift())
      for (const other of linked[next]) {
        const arrives = born[next] + distance(points[next], points[other]) / speed;
        if (arrives >= born[other] - 0.001) continue;
        born[other] = arrives;
        queue.push(other);
      }
  }
  const nodes = points.map((point, i) => ({ ...point, bornAt: born[i], seed: Math.random() }));
  const links = pairs.map(([a, b], i) => {
    const [from, to] = born[a] <= born[b] ? [a, b] : [b, a];
    const length = distance(points[from], points[to]);
    return {
      from,
      to,
      length,
      bornAt: born[from],
      grows: length / speed,
      isBridge: i >= firstBridge,
    };
  });
  const formedAt = links.reduce(
    (last, { bornAt, grows }) => Math.max(last, bornAt + grows),
    nodes.reduce((last, { bornAt }) => Math.max(last, bornAt), 0)
  );
  return { nodes, links, formedAt };
}
