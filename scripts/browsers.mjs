import { chromium, webkit } from '@playwright/test';

/** With the computer's own graphics chip. The one that is imitated only shows plain words. */
const LAUNCH = {
  chromium: () =>
    chromium.launch({
      channel: 'chromium',
      args: process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-gl=angle'],
    }),
  webkit: () => webkit.launch(),
};

export const browserNames = Object.keys(LAUNCH);
export const launch = (name) => LAUNCH[name]();
