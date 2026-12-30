import type { Look } from '../../looks.js';
import { ball, dot, line, mark, shape, shine, tool, type CursorArt } from './pen.js';

const hammer = (head: string, handle: string): CursorArt =>
  tool(
    line('M24 14V45', handle, 4) +
      shape('M10 5H32L40 10L32 16H10Z', head) +
      shine('M13 8H30') +
      mark('M10 5H15V16H10Z', '#0003')
  );

/** What the hand holds in each world, for the worlds where it is something with a handle. */
export const TOOLS: Partial<Record<Look, CursorArt>> = {
  sand: tool(
    line('M16 4V16Q16 24 24 24T32 16V4', '#d5dbe8', 4) +
      line('M24 25V40', '#d5dbe8', 4) +
      ball(24, 43, 3, '#8f9bb3')
  ),
  starlings: tool(
    shape('M24 2C34 12 33 28 24 37C15 28 14 12 24 2Z', '#c98d58') +
      mark('M16 19L24 24L32 19L31 24L24 29L17 24Z', '#7a4a2a') +
      mark('M17 11L24 16L31 11L30 7L24 11L19 7Z', '#7a4a2a') +
      line('M24 14V46', '#fbeedb', 1.4)
  ),
  lava: tool(
    line('M24 9V45', '#b77b43', 4.5) +
      shape('M3 17Q24 -5 45 17Q24 8 3 17Z', '#b9c2d2') +
      shine('M12 11Q24 3 36 11')
  ),
  candles: tool(
    line('M24 34V45', '#ffe07a', 4) +
      shape('M11 4H37L28 34H20Z', '#ff5d8f') +
      mark('M13 10H35L33.500 15H14.500Z', '#fff') +
      mark('M16 20H32L30.500 25H17.500Z', '#5ce1ff')
  ),
  neon: tool(
    line('M18 3V13M30 3V13', '#eef2fa', 3.4) +
      shape('M11 13H37V24Q37 33 24 33T11 24Z', '#ff3fa4') +
      shine('M16 17V24') +
      line('M24 35V46', '#5ce1ff', 3)
  ),
  hole: tool(
    shape('M18 35H30L24 47Z', '#ffb02e') +
      shape('M16 22L7 36L17 33Z', '#ff5a4e') +
      shape('M32 22L41 36L31 33Z', '#ff5a4e') +
      shape('M24 2C35 11 34 26 31 35H17C14 26 13 11 24 2Z', '#f7f8ff') +
      ball(24, 18, 5, '#59c3ff') +
      shine('M19 12Q21 8 23 6')
  ),
  ferro: tool(
    line('M12 14V24A12 12 0 0 0 36 24V14', '#e5383b', 8) +
      line('M12 5V11M36 5V11', '#f1f3f8', 8) +
      shine('M10.500 16V25'),
    5
  ),
  lanterns: tool(
    line('M24 20V46', '#f2d6a2', 3.6) +
      shape('M24 1C33 9 33 21 24 23C15 21 15 9 24 1Z', '#ff9d2e') +
      mark('M24 9C28 13 28 19 24 21C20 19 20 13 24 9Z', '#fff2ac')
  ),
  ice: hammer('#cfe4f7', '#3c6fd1'),
  balloons: tool(
    line('M24 2V30', '#eef2fa', 2) + ball(24, 37, 8.5, '#ff4d6d') + shine('M19 36Q20 32 24 32')
  ),
  beach: tool(
    shape('M13 4H35V18Q35 28 24 28T13 18Z', '#ff7a3d') +
      shine('M18 8V18') +
      line('M24 30V41', '#ffd23f', 4.5) +
      line('M16 44H32', '#ffd23f', 4.5)
  ),
  thread: tool(
    `<path d="M24 41Q38 44 38 32T46 18" fill="none" stroke="#e5383b" stroke-width="2.6"/>` +
      shape('M24 1L28 36Q28 46 24 46T20 36Z', '#e3e9f4') +
      mark('M24 36Q25.800 39 24 43Q22.200 39 24 36Z', '#1d1626')
  ),
  ink: tool(
    shape('M24 1L28 9V27H20V9Z', '#d7ecff') +
      mark('M24 5L27 11V26H21V11Z', '#3f51e0') +
      shape('M16 27H32V31H16Z', '#41394f') +
      shape('M18 31H30V39Q30 47 24 47T18 39Z', '#e63973') +
      shine('M21 35V40')
  ),
  city: tool(
    shape(
      'M24 1C28 5 28 13 28 17L46 29V34L28 28V38L34 42V46L24 43L14 46V42L20 38V28L2 34V29L20 17C20 13 20 5 24 1Z',
      '#f3f6ff'
    ) +
      dot(9, 30.5, 2, '#ff4d4d') +
      dot(39, 30.5, 2, '#4dff88') +
      shine('M24 6V12')
  ),
  gold: tool(
    shape('M17 26H31V45H17Z', '#3f7cf0') +
      shine('M20.500 30V41') +
      shape('M20 18H28L30 26H18Z', '#c6cfdd') +
      mark('M24 0C31 8 30 16 24 18C18 16 17 8 24 0Z', '#5fc4ff') +
      mark('M24 7C27 11 27 16 24 17C21 16 21 11 24 7Z', '#fff')
  ),
  gears: tool(
    shape(
      'M16 2V11L24 16L32 11V2Q42 8 37 18Q34 22 29 24V41Q29 46 24 46T19 41V24Q14 22 11 18Q6 8 16 2Z',
      '#c6cfdd'
    ) + shine('M22.500 24V40')
  ),
  bubbles: tool(
    line('M24 27V46', '#ff7ac8', 4.5) +
      `<circle cx="24" cy="15" r="10.500" fill="#bfeaff66" stroke="#1d1626" stroke-width="6.500"/>` +
      `<circle cx="24" cy="15" r="10.500" fill="none" stroke="#ff7ac8" stroke-width="3.500"/>` +
      shine('M18 13Q19 9 23 8.500'),
    15
  ),
  glass: tool(
    line('M24 46V28L10 9M24 28L38 9', '#b77b43', 5) +
      line('M10 8Q24 24 38 8', '#e5383b', 2.4) +
      ball(24, 14, 4, '#9aa3b5')
  ),
  slosh: tool(
    line('M24 4V46', '#fff', 6.5) +
      `<path d="M24 4V46" stroke="#ff4d6d" stroke-width="6.500" stroke-linecap="butt" stroke-dasharray="4 5"/>`
  ),
  oil: tool(
    shape('M19 27H29L26 47H22Z', '#2e66d8') +
      shape('M18 20H30V28H18Z', '#c6cfdd') +
      shape('M24 1C33 9 33 16 30 21H18C15 16 15 9 24 1Z', '#ffc02e') +
      shine('M21 17Q19 11 22 8')
  ),
  ferment: tool(
    line('M15 4V14Q15 21 24 21T33 14V4M24 4V21', '#dfe5f0', 3) + line('M24 24V44', '#dfe5f0', 4)
  ),
  studio: tool(
    shape('M19 22H29L27 46H21Z', '#41394f') +
      ball(24, 13, 11, '#c6cfdd') +
      `<path d="M15 9H33M14 14H34M16 19H32M19 4V22M24 3V23M29 4V22" stroke="#6d7690" stroke-width="1.200"/>` +
      shape('M16 22H32V26H16Z', '#ff5d8f')
  ),
  wave: tool(
    shape('M24 0C36 12 35 36 28 47H20C13 36 12 12 24 0Z', '#fff7e6') +
      mark('M22.500 6H25.500V46H22.500Z', '#ff7a3d') +
      mark('M15.200 28H32.800L32 34H16Z', '#1fb5c9')
  ),
};
