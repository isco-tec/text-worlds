import type { Pointer } from '../../glow/ParticleField.js';
import type { Web, WebLink, WebNode } from '../shared/Web.js';

interface Star extends WebNode {
  /** How far it is from its place, and how fast it moves. */
  offX: number;
  offY: number;
  vx: number;
  vy: number;
}

/** A star that a visitor put in the sky. */
export interface NewStar {
  x: number;
  y: number;
  age: number;
  /** Stars of the words it is tied to. */
  ties: number[];
}

interface Ripple {
  x: number;
  y: number;
  age: number;
}

export interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
}

const PULL = { reach: 0.5, strength: 26 };
const HOME = { pull: 46, drag: 4.5 };
const MOST_NEW = 9;
/** Seconds a new star stays, and how long it takes to go. */
export const NEW_STAR = { life: 16, fade: 1.2, tieTime: 0.55 };
const RIPPLE = { speed: 620, width: 70, life: 2.6 };
export const METEOR_LIFE = 1.1;
const NOTHING: Web = { nodes: [], links: [], formedAt: 0 };

/** The stars of the words, the lines between them, and what visitors add. */
export class StarMap {
  stars: Star[] = [];
  links: WebLink[] = [];
  newStars: NewStar[] = [];
  meteors: Meteor[] = [];
  /** Seconds since the first star. */
  time = 0;
  private ripples: Ripple[] = [];
  private web = NOTHING;
  private untilMeteor = 3;
  private unit = 1;
  private fontSize = 1;

  get isFormed(): boolean {
    return this.time >= this.web.formedAt;
  }

  setWeb(web: Web, isSameText: boolean, fontSize: number, unit: number): void {
    this.web = web;
    this.stars = web.nodes.map((node) => ({ ...node, offX: 0, offY: 0, vx: 0, vy: 0 }));
    this.links = web.links;
    this.fontSize = fontSize;
    this.unit = unit;
    this.newStars = [];
    this.time = isSameText ? Math.max(this.time, web.formedAt) : 0;
  }

  /** A star is born, tied to its nearest neighbors, and its light spreads over the map. */
  light(x: number, y: number): void {
    this.ripples = [...this.ripples, { x, y, age: 0 }].slice(-4);
    const ties = this.nearest(x, y, 3, this.fontSize * 1.3).map(({ i }) => i);
    this.newStars = [...this.newStars, { x, y, age: 0, ties }].slice(-MOST_NEW);
  }

  nearest(x: number, y: number, count: number, reach: number): Array<{ i: number; far: number }> {
    return this.stars
      .map((star, i) => ({ i, far: Math.hypot(star.x + star.offX - x, star.y + star.offY - y) }))
      .filter(({ i, far }) => far < reach && this.time > this.stars[i].bornAt)
      .sort((a, b) => a.far - b.far)
      .slice(0, count);
  }

  step(seconds: number, pointer: Pointer | null, size: { width: number; height: number }): void {
    this.time += seconds;
    for (const ripple of this.ripples) ripple.age += seconds;
    this.ripples = this.ripples.filter(({ age }) => age < RIPPLE.life);
    for (const star of this.newStars) star.age += seconds;
    const gone = this.newStars.filter(({ age }) => age >= NEW_STAR.life);
    this.newStars = this.newStars.filter(({ age }) => age < NEW_STAR.life);
    // A star that goes leaves as a meteor.
    this.meteors = [...this.meteors, ...gone.map(({ x, y }) => this.makeMeteor(x, y))];
    this.moveMeteors(seconds, size);
    for (const star of this.stars) this.pull(star, seconds, pointer);
  }

  /** How much of a passing ripple is here, from 0 to 1. */
  energyAt(x: number, y: number): number {
    return this.ripples.reduce((sum, ripple) => {
      const front = ripple.age * RIPPLE.speed * this.unit;
      const off = (Math.hypot(x - ripple.x, y - ripple.y) - front) / (RIPPLE.width * this.unit);
      return sum + Math.exp(-off * off) * (1 - ripple.age / RIPPLE.life);
    }, 0);
  }

  /** Stars lean towards the finger, and swing back when it goes. */
  private pull(star: Star, seconds: number, pointer: Pointer | null): void {
    let ax = -star.offX * HOME.pull;
    let ay = -star.offY * HOME.pull;
    if (pointer) {
      const dx = pointer.x - star.x - star.offX;
      const dy = pointer.y - star.y - star.offY;
      const near = 1 - Math.hypot(dx, dy) / (this.fontSize * PULL.reach);
      if (near > 0) {
        ax += dx * near * PULL.strength;
        ay += dy * near * PULL.strength;
      }
    }
    const drag = Math.exp(-HOME.drag * seconds);
    star.vx = (star.vx + ax * seconds) * drag;
    star.vy = (star.vy + ay * seconds) * drag;
    star.offX += star.vx * seconds;
    star.offY += star.vy * seconds;
  }

  private moveMeteors(seconds: number, { width, height }: { width: number; height: number }): void {
    this.untilMeteor -= seconds;
    if (this.untilMeteor <= 0) {
      this.untilMeteor = 3 + Math.random() * 6;
      const meteor = this.makeMeteor(Math.random() * width, Math.random() * height * 0.35);
      this.meteors = [...this.meteors, meteor];
    }
    for (const meteor of this.meteors) {
      meteor.age += seconds;
      meteor.x += meteor.vx * seconds;
      meteor.y += meteor.vy * seconds;
    }
    this.meteors = this.meteors.filter(({ age }) => age < METEOR_LIFE);
  }

  private makeMeteor(x: number, y: number): Meteor {
    const turn = 0.35 + Math.random() * 0.5;
    const side = Math.random() < 0.5 ? -1 : 1;
    const speed = (620 + Math.random() * 420) * this.unit;
    return { x, y, vx: Math.cos(turn) * speed * side, vy: Math.sin(turn) * speed, age: 0 };
  }
}
