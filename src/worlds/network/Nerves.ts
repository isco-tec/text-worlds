import type { Pointer } from '../../glow/ParticleField.js';
import type { Web, WebLink, WebNode } from '../shared/Web.js';

interface Nerve extends WebNode {
  /** How brightly it fires, from 1 down to 0. */
  charge: number;
  /** Seconds until it can fire again. */
  rest: number;
  /** The last wave that passed through it. */
  wave: number;
  /** Links that touch it. */
  links: number[];
}

interface Strand extends WebLink {
  /** Which way it bends, and how far. */
  bend: number;
  /** What is left of a signal that passed, from 1 down to 0. */
  glow: number;
}

/** A signal on its way along a link. */
export interface Signal {
  link: number;
  isForward: boolean;
  /** From 0 to 1. */
  at: number;
  /** How likely it is to go on. */
  power: number;
  /** Which wave it belongs to. A wave always goes on. 0 for a passing thought. */
  wave: number;
}

const REST = 0.75;
const SPEED = { wave: 760, thought: 430 };
const FADES = { charge: 2.4, glow: 1.9 };
const MOST_SIGNALS = 420;
/** Seconds between two thoughts, when nobody touches it. */
const PAUSE = 0.38;
const THOUGHT = { power: 0.74, weaker: 0.86 };
const TOUCH_PAUSE = 0.3;
const NOTHING: Web = { nodes: [], links: [], formedAt: 0 };

/** Cells that pass signals to each other. One can wake them all. */
export class Nerves {
  cells: Nerve[] = [];
  strands: Strand[] = [];
  signals: Signal[] = [];
  /** Seconds since the first cell. */
  time = 0;
  /** How awake the whole web is, from 0 to 1. */
  surge = 0;
  private web = NOTHING;
  private unit = 1;
  private untilThought = 0;
  private untilTouch = 0;
  private waves = 0;

  get isFormed(): boolean {
    return this.time >= this.web.formedAt;
  }

  setWeb(web: Web, isSameText: boolean, unit: number): void {
    this.web = web;
    this.unit = unit;
    this.strands = web.links.map((link) => ({
      ...link,
      bend: (Math.random() - 0.5) * (link.isBridge ? 0.75 : 0.4),
      glow: 0,
    }));
    this.cells = web.nodes.map((node, i) => ({
      ...node,
      charge: 0,
      rest: 0,
      wave: 0,
      links: web.links.flatMap(({ from, to }, link) => (from === i || to === i ? [link] : [])),
    }));
    this.signals = [];
    this.time = isSameText ? Math.max(this.time, web.formedAt) : 0;
  }

  /** Wakes the cell nearest to here, and through it the whole web. */
  wake(x: number, y: number): void {
    const [first] = this.nearest(x, y, 1, Infinity);
    if (first === undefined) return;
    this.surge = 1;
    this.waves += 1;
    this.fire(first, 1, this.waves);
  }

  /** The closest grown cells, nearest first. */
  nearest(x: number, y: number, count: number, reach: number): number[] {
    return this.cells
      .map((cell, i) => ({ i, far: Math.hypot(cell.x - x, cell.y - y) }))
      .filter(({ i, far }) => far < reach && this.time > this.cells[i].bornAt)
      .sort((a, b) => a.far - b.far)
      .slice(0, count)
      .map(({ i }) => i);
  }

  step(seconds: number, pointer: Pointer | null, reach: number): void {
    this.time += seconds;
    this.surge *= Math.exp(-0.9 * seconds);
    for (const cell of this.cells) {
      cell.charge *= Math.exp(-FADES.charge * seconds);
      cell.rest = Math.max(0, cell.rest - seconds);
    }
    for (const strand of this.strands) strand.glow *= Math.exp(-FADES.glow * seconds);
    this.carry(seconds);
    this.think(seconds);
    this.untilTouch -= seconds;
    if (!pointer || this.untilTouch > 0) return;
    this.untilTouch = TOUCH_PAUSE;
    for (const i of this.nearest(pointer.x, pointer.y, 3, reach)) this.fire(i, THOUGHT.power);
  }

  private think(seconds: number): void {
    this.untilThought -= seconds;
    if (this.untilThought > 0 || this.cells.length === 0) return;
    this.untilThought = PAUSE * (0.4 + Math.random() * 1.2);
    const i = Math.floor(Math.random() * this.cells.length);
    if (this.time > this.cells[i].bornAt) this.fire(i, THOUGHT.power);
  }

  private carry(seconds: number): void {
    const arrived: Signal[] = [];
    for (const signal of this.signals) {
      const strand = this.strands[signal.link];
      const speed = (signal.wave > 0 ? SPEED.wave : SPEED.thought) * this.unit;
      signal.at += (speed * seconds) / Math.max(1, strand.length);
      strand.glow = Math.max(strand.glow, 0.25 + 0.75 * signal.power * Math.min(1, signal.at));
      if (signal.at >= 1) arrived.push(signal);
    }
    this.signals = this.signals.filter(({ at }) => at < 1);
    for (const { link, isForward, power, wave } of arrived) {
      const { from, to } = this.strands[link];
      this.fire(isForward ? to : from, wave > 0 ? 1 : power * THOUGHT.weaker, wave, link);
    }
  }

  /** Lights a cell and sends its signal on, but never back where it came from. */
  private fire(i: number, power: number, wave = 0, cameBy = -1): void {
    const cell = this.cells[i];
    // Thoughts wait for a cell to rest. A wave passes through every cell once.
    if (wave > 0 ? cell.wave >= wave : cell.rest > 0) return;
    cell.wave = Math.max(cell.wave, wave);
    cell.rest = REST;
    cell.charge = wave > 0 ? 1 : 0.35 + 0.5 * power;
    for (const link of cell.links) {
      const strand = this.strands[link];
      const isGrown = this.time >= strand.bornAt + strand.grows;
      if (link === cameBy || !isGrown) continue;
      if (wave === 0 && (Math.random() > power || this.signals.length >= MOST_SIGNALS)) continue;
      this.signals.push({ link, isForward: strand.from === i, at: 0, power, wave });
    }
  }
}
