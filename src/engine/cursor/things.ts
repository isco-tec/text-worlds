import type { Look } from '../../looks.js';
import { around, ball, dot, line, mark, shape, shine, still, tool, type CursorArt } from './pen.js';

const PIXELS = 'M20 2H28V14H20ZM20 34H28V46H20ZM2 20H14V28H2ZM34 20H46V28H34Z';

/** What the hand is, in the worlds where it is a thing and not a tool. */
export const THINGS: Partial<Record<Look, CursorArt>> = {
  mandala: still(
    line('M27 9L15 43M27 9L39 40', '#f1d27a', 3) +
      ball(27, 8, 5, '#fff1c0') +
      line('M20 28H34', '#f1d27a', 2),
    14,
    45
  ),
  sloths: tool(
    line('M24 34V47', '#5a9b33', 2.4) +
      shape('M24 1C42 12 40 32 24 39C8 32 6 12 24 1Z', '#86d64f') +
      `<path d="M24 8V36M24 16L32 12M24 16L16 12M24 24L34 19M24 24L14 19" fill="none" stroke="#4d8f2b" stroke-width="1.800"/>`
  ),
  sea: still(
    shape('M24 5L40 27H8Z', '#fff') +
      mark('M24 5V27H8Z', '#dbe6f5') +
      shape('M3 27H45L36 42H12Z', '#ff6b5e') +
      shine('M10 31H34'),
    24,
    40
  ),
  popcorn: still(
    [
      [14, 13],
      [24, 9],
      [34, 13],
      [19, 17],
      [29, 17],
    ]
      .map(([x, y]) => ball(x, y, 6, '#fff4d2') + dot(x - 1, y + 1, 2, '#f5c65a'))
      .join('') +
      shape('M9 19H39L35 46H13Z', '#fff') +
      mark('M14 20H19L20 45H16ZM29 20H34L32 45H28Z', '#e5383b'),
    24,
    8
  ),
  storm: still(shape('M29 2L9 26H21L15 46L39 19H27Z', '#ffe44d') + shine('M26 8L16 21'), 15, 45),
  dominoes: still(
    shape('M19 6Q23 0 27 6V21L38 24Q42 26 41 32L38 46H20L9 33Q8 27 14 28L19 32Z', '#ffd9b0') +
      shine('M22 7V18') +
      line('M19 44H39', '#5ce1ff', 3),
    23,
    3
  ),
  blossom: still(
    shape('M24 44L2 21Q24 -4 46 21Z', '#ff9ab5') +
      `<path d="M24 44L9 14M24 44L18 9M24 44V7M24 44L30 9M24 44L39 14" stroke="#c4476b" stroke-width="1.500"/>` +
      ball(24, 43, 2.6, '#fff1c0'),
    24,
    10
  ),
  fish: still(
    line('M31 4V30A10 10 0 0 1 11 30L16 32', '#e3e9f4', 3) + ball(31, 5, 3, '#ff7a3d'),
    11,
    30
  ),
  ants: still(
    ball(24, 24, 19, '#e0a55c') +
      [
        [16, 15],
        [29, 13],
        [34, 26],
        [21, 26],
        [14, 31],
        [27, 36],
      ]
        .map(([x, y]) => dot(x, y, 3.2, '#5b2f1c'))
        .join('') +
      shine('M9 19Q12 11 19 8')
  ),
  globe: still(
    shape('M15 38V29L6 21Q4 14 11 14L16 18V11Q17 2 26 2T36 11V38Z', '#e23b4e') +
      shine('M21 11Q22 7 26 7') +
      shape('M12 37H39V46H12Z', '#fff'),
    26,
    3
  ),
  fireflies: still(
    shape('M10 15Q6 19 6 26V38Q6 46 14 46H34Q42 46 42 38V26Q42 19 38 15Z', '#cfeeff99') +
      shape('M12 7H36V15H12Z', '#b77b43') +
      dot(17, 30, 3.4, '#f4ff7a') +
      dot(30, 24, 3, '#f4ff7a') +
      dot(28, 37, 3.8, '#f4ff7a') +
      shine('M11 25V35'),
    24,
    7
  ),
  arcade: still(
    `<path d="${PIXELS}" fill="#5dffb0" stroke="#1d1626" stroke-width="2"/>` +
      mark('M22 22H26V26H22Z', '#fff')
  ),
  disco: still(
    `<circle cx="24" cy="24" r="21" fill="#17131f" stroke="#fff" stroke-width="1.600"/>` +
      `<g fill="none" stroke="#fff" stroke-opacity=".28"><circle cx="24" cy="24" r="17"/><circle cx="24" cy="24" r="13.500"/></g>` +
      dot(24, 24, 8.5, '#ff3fa4') +
      dot(24, 24, 2, '#fff') +
      shine('M10 17Q13 11 18 9')
  ),
  jelly: still(
    shape('M23 9H33V19H23Z', '#ffd23f') +
      line('M30 9V4H36', '#ffd23f', 3) +
      shape('M4 28Q4 17 20 17H32Q45 17 45 28T32 39H20Q4 39 4 28Z', '#ffd23f') +
      [14, 25, 36].map((x) => ball(x, 28, 4, '#7fdcff')).join('') +
      shine('M12 21Q16 20 22 20'),
    4,
    28
  ),
  splat: still(
    shape('M7 14H41L37 45H11Z', '#dfe5f0') +
      `<ellipse cx="24" cy="14" rx="17" ry="6" fill="#ff3d6e" stroke="#1d1626" stroke-width="2"/>` +
      shape(
        'M9 16Q12 20 14 19V31Q16.500 34 19 31V20Q22 21 24 20V25Q26 27 28 25V19Q20 23 9 16Z',
        '#ff3d6e'
      ),
    24,
    12
  ),
  lamp: still(
    around(
      8,
      `<ellipse cx="24" cy="10" rx="6" ry="9" fill="#ffd23f" stroke="#1d1626" stroke-width="2"/>`
    ) +
      ball(24, 24, 7.5, '#ff5da2') +
      dot(21.5, 23, 1.3, '#1d1626') +
      dot(26.5, 23, 1.3, '#1d1626') +
      `<path d="M21 26Q24 29 27 26" fill="none" stroke="#1d1626" stroke-width="1.500"/>`
  ),
  shrooms: still(
    shape('M17 24H31Q30 36 33 45H15Q18 36 17 24Z', '#fff4e0') +
      shape('M3 27Q5 4 24 4T45 27Q24 33 3 27Z', '#ff5a5f') +
      dot(15, 17, 4, '#fff') +
      dot(28, 11, 3.4, '#fff') +
      dot(35, 21, 3.6, '#fff'),
    24,
    4
  ),
  pigeons: still(
    shape('M8 18Q3 6 16 5H32Q45 6 40 18V41Q40 45 36 45H12Q8 45 8 41Z', '#c98645') +
      mark('M12 17Q8 9 17 9H31Q40 9 36 17V38Q36 41 33 41H15Q12 41 12 38Z', '#ffe2b0') +
      dot(18, 20, 1.5, '#e0a860') +
      dot(28, 28, 1.5, '#e0a860') +
      dot(21, 34, 1.5, '#e0a860'),
    24,
    6
  ),
  breath: still(
    shape('M24 42Q2 42 2 24Q14 24 24 42Q34 24 46 24Q46 42 24 42Z', '#ff8fc0') +
      shape('M24 42Q6 32 10 14Q22 20 24 42Q26 20 38 14Q42 32 24 42Z', '#ffb0d4') +
      shape('M24 42Q12 24 24 6Q36 24 24 42Z', '#ffd7ea'),
    24,
    7
  ),
  life: still(
    shape(
      'M18 4H30V16H18ZM30 18H42V30H30ZM6 32H18V44H6ZM18 32H30V44H18ZM30 32H42V44H30Z',
      '#5cf0d8'
    ),
    24,
    5
  ),
  graffiti: still(
    shape('M14 19H36V46H14Z', '#ff3fa4') +
      mark('M15 27H35V37H15Z', '#ffe44d') +
      shape('M16 11H34V19H16Z', '#dfe5f0') +
      shape('M20 4H29V11H20Z', '#fff') +
      shine('M18 23V43') +
      dot(20.5, 7.5, 1.7, '#1d1626'),
    18,
    7
  ),
  pinball: still(
    ball(24, 24, 18, '#9aa4b8') +
      mark('M24 7A17 17 0 0 0 7 24Q24 30 41 24A17 17 0 0 0 24 7Z', '#e9eef8') +
      dot(17, 15, 4, '#fff')
  ),
  mirrors: still(
    shape('M12 5H36L46 18L24 45L2 18Z', '#7ae0ff') +
      mark('M12 5L17 18H2ZM36 5L31 18H46ZM17 18H31L24 45Z', '#c8f3ff') +
      mark('M24 5L31 18H17Z', '#fff'),
    24,
    44
  ),
};
