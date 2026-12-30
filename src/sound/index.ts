import { createSound, type Note, type Sound } from './sound.js';

export type { Note, Sound };
export { letterNote, playWord } from './tune.js';

const silent: Sound = {
  isOn: () => false,
  turnOn: () => undefined,
  turnOff: () => undefined,
  toggle: () => undefined,
  subscribe: () => () => undefined,
  note: () => undefined,
};

/**
 * The soft bells that answer a touch. Off until your code turns them on, for all worlds on the
 * page at once. Give people a button for it: nobody likes a page that plays by itself.
 *
 *     button.onclick = () => sound.toggle();
 */
export const sound: Sound =
  typeof document === 'undefined'
    ? silent // Built on a server, where there is no browser.
    : createSound({
        createContext: () => new AudioContext(),
        page: document,
        hasTouched: () => navigator.userActivation?.hasBeenActive ?? true,
      });
