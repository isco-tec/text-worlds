/** How the parts lie on top of each other. The custom element says the same in its own CSS. */
export const CANVAS_STYLE = {
  position: 'absolute',
  inset: '0',
  width: '100%',
  height: '100%',
  borderRadius: 'inherit',
  visibility: 'hidden',
  // A finger that moves up or down still scrolls the page.
  touchAction: 'pan-y',
} as const;

/** Tells anyone who looks at the code of a page where the drawing comes from. It sends nothing. */
export const MADE_WITH = 'text-worlds · pixels.iscovici.com';

export const WORDS_STYLE = { display: 'block' } as const;

/** An element with only a word in it is too low for a world. */
export const LEAST_HEIGHT = '20rem';
