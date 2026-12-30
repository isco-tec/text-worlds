import { describe, expect, it } from 'vitest';
import { layoutText, MIN_WHOLE_WORD_SIZE } from '../src/glow/textLayout.js';

/** Every letter is half as wide as the font is tall. */
const measure = (text: string, fontSize: number): number => (text.length * fontSize) / 2;
const layout = (text: string, box: { maxWidth?: number; maxHeight?: number } = {}) =>
  layoutText({
    text,
    maxWidth: 1000,
    maxHeight: 600,
    fontSize: 180,
    lineHeightRatio: 1.1,
    measure,
    ...box,
  });

describe('text layout', () => {
  it('keeps the chosen size when the text fits', () => {
    const { lines, fontSize, lineHeight } = layout('Yo!');

    expect([lines, fontSize]).toEqual([['Yo!'], 180]);
    expect(lineHeight).toBeCloseTo(198);
  });

  it('wraps between words', () => {
    expect(layout('hello there you').lines).toEqual(['hello there', 'you']);
  });

  it('shrinks a long sentence until every word is on screen', () => {
    const words = 'one two three four five six seven eight nine ten eleven twelve thirteen';
    const { lines, fontSize, lineHeight } = layout(words);

    expect(lines.join(' ')).toBe(words);
    expect(fontSize).toBeLessThan(180);
    expect(lines.length * lineHeight).toBeLessThanOrEqual(600);
    lines.forEach((line) => expect(measure(line, fontSize)).toBeLessThanOrEqual(1000));
  });

  it('shrinks a long word instead of cutting it', () => {
    const { lines, fontSize } = layout('Congratulationsandhappybirthday');

    expect(lines).toEqual(['Congratulationsandhappybirthday']);
    expect(measure(lines[0], fontSize)).toBeLessThanOrEqual(1000);
  });

  it('splits a word only when it would be too small to read whole', () => {
    const word = 'a'.repeat(120);
    const { lines, fontSize } = layout(word, { maxWidth: 300 });

    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('')).toBe(word);
    expect(fontSize).toBeGreaterThanOrEqual(MIN_WHOLE_WORD_SIZE);
    lines.forEach((line) => expect(measure(line, fontSize)).toBeLessThanOrEqual(300));
  });

  it('never splits an emoji in half', () => {
    const { lines } = layout('🦥'.repeat(60), { maxWidth: 200 });

    expect(lines.length).toBeGreaterThan(1);
    lines.forEach((line) => expect(line).toMatch(/^(🦥)+$/u));
  });

  it('starts a new line where the text breaks', () => {
    expect(layout('hi\nyou').lines).toEqual(['hi', 'you']);
  });

  it('returns no lines for blank text', () => {
    expect(layout('   ').lines).toEqual([]);
  });

  it('keeps the blank lines that several breaks in a row make', () => {
    expect(layout('a\n\nb').lines).toEqual(['a', '', 'b']);
  });
});
