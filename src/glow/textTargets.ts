import { get2dContext } from '../lib/picture.js';
import { getTextDirection, HEBREW_FONT, type TextDirection } from './hebrew.js';
import { makeInkMap, type InkMap, type InkSource } from './inkMap.js';
import { sampleTargets, type TextTargets } from './sampleTargets.js';
import { layoutText } from './textLayout.js';

/** Room around the words, in screen pixels. */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** The parts of a text's settings that decide its shape. */
export interface TextShape {
  fontFamily: string;
  /** From one line to the next, in parts of the letters' size. */
  lineHeight: number;
}

interface SamplingOptions {
  width: number;
  height: number;
  /** Tells the inside of the letters from their outline. Never shown. */
  fill: string;
  outline: string;
  maxParticles: number;
  /** For fine particles: reads the text at twice the size, and hides the rows they stand in. */
  isFine: boolean;
  /** How far fine particles may stray from their rows, from 0 to 1. */
  jitter?: number;
}

export interface DrawnTextOptions extends SamplingOptions {
  /** Draws the text in screen pixels, in the two colours above. */
  draw: (ctx: CanvasRenderingContext2D) => void;
  /** Distance between particles. It grows where this would give more than `maxParticles`. */
  stride: number | (() => number);
}

export interface DrawingOptions extends Pick<
  SamplingOptions,
  'width' | 'height' | 'fill' | 'outline'
> {
  text: string;
  config: TextShape;
  insets: Insets;
  lineWidth: number;
  /** The largest size to use. */
  fontSize: number;
}

export interface TextTargetOptions extends SamplingOptions, DrawingOptions {
  /** Distance between particles, or a way to tell it from the size the letters came out at. */
  stride: number | ((fontSize: number) => number);
  /** Also works out a map of the letters, for worlds that draw a whole material. */
  isInked?: boolean;
}

export interface SampledText {
  targets: TextTargets;
  spacing: number;
  /** The drawn text itself. */
  drawn: Pick<InkSource, 'pixels' | 'width' | 'height' | 'detail'>;
}

export interface FoundTargets extends SampledText {
  /** The size the letters came out at. */
  fontSize: number;
  /** Which side the text starts from. */
  direction: TextDirection;
  ink?: InkMap;
}

const SIDE_MARGIN = 0.05;
const ROUGH_STRIDE = 4;
const FINE = { detail: 2, jitter: 0.9 };

/** Finds a place for each particle in a text that is drawn out of sight and read back. */
export function sampleDrawnText(options: DrawnTextOptions): SampledText {
  const { width, height, fill, outline, isFine, draw, jitter = FINE.jitter } = options;
  const detail = isFine ? FINE.detail : 1;
  const page = document.createElement('canvas');
  page.width = width * detail;
  page.height = height * detail;
  // Kept in ordinary memory because it is only ever read, never shown.
  const ctx = get2dContext(page, { willReadFrequently: true });
  if (detail !== 1) ctx.scale(detail, detail);
  draw(ctx);

  const pixels = ctx.getImageData(0, 0, width * detail, height * detail).data;
  const sample = (stride: number): TextTargets =>
    sampleTargets({
      pixels,
      width,
      height,
      stride,
      fill,
      outline,
      ...(isFine ? { detail, jitter } : {}),
    });
  const stride = typeof options.stride === 'number' ? options.stride : options.stride();
  return {
    ...sampleWithinLimit(sample, stride, options),
    drawn: { pixels, width, height, detail },
  };
}

/** Draws the text as large as fits inside its padding. Returns the size it came out at. */
export function drawLaidOut(ctx: CanvasRenderingContext2D, options: DrawingOptions): number {
  const { text, config, width, height, insets, fill, outline, lineWidth } = options;
  const setFont = (size: number): void => {
    ctx.font = `${size}px ${config.fontFamily}, "${HEBREW_FONT}"`;
  };
  ctx.direction = getTextDirection(text);
  const margin = width * SIDE_MARGIN + lineWidth;
  const area = {
    width: width - insets.left - insets.right - margin * 2,
    height: height - insets.top - insets.bottom - lineWidth,
  };
  const { lines, fontSize, lineHeight } = layoutText({
    text,
    maxWidth: Math.max(1, area.width),
    maxHeight: Math.max(1, area.height),
    fontSize: options.fontSize,
    lineHeightRatio: config.lineHeight,
    measure: (line, size) => {
      setFont(size);
      return ctx.measureText(line).width;
    },
  });

  const centreX = insets.left + (width - insets.left - insets.right) / 2;
  const centreY = insets.top + (height - insets.top - insets.bottom) / 2;
  setFont(fontSize);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.fillStyle = fill;
  ctx.strokeStyle = outline;
  ctx.lineWidth = lineWidth;
  lines.forEach((line, i) => {
    const y = centreY + (i - (lines.length - 1) / 2) * lineHeight;
    ctx.fillText(line, centreX, y);
    ctx.strokeText(line, centreX, y);
  });
  return fontSize;
}

/** Works out where each particle belongs, for a text laid out in the free part of the screen. */
export function findTextTargets(options: TextTargetOptions): FoundTargets {
  const { stride: wanted } = options;
  let { fontSize } = options;
  const draw = (ctx: CanvasRenderingContext2D): void => {
    fontSize = drawLaidOut(ctx, options);
  };
  const stride = (): number => (typeof wanted === 'number' ? wanted : wanted(fontSize));
  const sampled = sampleDrawnText({ ...options, draw, stride });
  const direction = getTextDirection(options.text);
  const ink = options.isInked ? makeInkMap({ ...sampled.drawn, direction, fontSize }) : undefined;
  return { ...sampled, fontSize, direction, ink };
}

/** Widens the step between particles until there are few enough to draw every frame. */
function sampleWithinLimit(
  sample: (stride: number) => TextTargets,
  wanted: number,
  { maxParticles, isFine }: SamplingOptions
): Pick<SampledText, 'targets' | 'spacing'> {
  // Fine steps over a whole screen are millions of points, so a rough count comes first.
  const inkArea = isFine ? sample(ROUGH_STRIDE).xs.length * ROUGH_STRIDE ** 2 : 0;
  let stride = Math.max(wanted, Math.sqrt(inkArea / maxParticles));
  let targets = sample(stride);
  while (targets.xs.length > maxParticles) {
    const enough = stride * Math.sqrt(targets.xs.length / maxParticles);
    stride = isFine ? enough * 1.02 : Math.max(stride + 1, Math.floor(enough));
    targets = sample(stride);
  }
  return { targets, spacing: stride };
}
