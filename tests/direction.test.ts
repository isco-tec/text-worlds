import { describe, expect, it } from 'vitest';
import { getTextDirection } from '../src/glow/hebrew.js';

describe('Hebrew words', () => {
  it.each([
    ['שלום!', 'rtl'],
    ['!שלום', 'rtl'],
    ['2031 שנה טובה', 'rtl'],
    ['יום הולדת שמח Dana', 'rtl'],
    ['Yo!', 'ltr'],
    ['Dana מזל טוב', 'ltr'],
    ['123 !', 'ltr'],
    ['', 'ltr'],
  ])('run the way their first letter does: %s', (text, direction) => {
    expect(getTextDirection(text)).toBe(direction);
  });
});
