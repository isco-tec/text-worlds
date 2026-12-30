/** One look: a small world that writes your words. */
export interface LookInfo {
  /** What `look` takes. */
  id: string;
  /** For people, as on a button. */
  name: string;
  /** What someone can do in it, to show near the words. */
  hint: string;
  /** Two colors that go with it, for things around the words. */
  colors: readonly [string, string];
  /** How much bolder the letters are drawn, in pixels, so that the world has room in them. */
  outline: number;
}

/** Every look, in the order they were made. A new one goes at the end. */
const ALL = [
  {
    id: 'glow',
    name: 'Fireworks',
    hint: 'Tap to send up a firework.',
    colors: ['#fbff12', '#ff206e'],
    outline: 3,
  },
  {
    id: 'honey',
    name: 'Honey',
    hint: 'Pull the honey, or tap to pour some.',
    colors: ['#ffb52e', '#c96a00'],
    outline: 3,
  },
  {
    id: 'confetti',
    name: 'Confetti',
    hint: 'Tap to pop some confetti.',
    colors: ['#ff3d7f', '#ffd23d'],
    outline: 3,
  },
  {
    id: 'candy',
    name: 'Candy',
    hint: 'Knock the candy down, or tap for a handful.',
    colors: ['#ff4f9a', '#ffffff'],
    outline: 5,
  },
  {
    id: 'toxic',
    name: 'Toxic',
    hint: 'Tap a letter to melt it.',
    colors: ['#7dff1f', '#2c8a00'],
    outline: 3,
  },
  {
    id: 'constellation',
    name: 'Constellation',
    hint: 'Tap the sky to light a new star.',
    colors: ['#ffe9c4', '#ffc065'],
    outline: 1,
  },
  {
    id: 'flight',
    name: 'Far stars',
    hint: 'Move to fly around the words. Tap to jump to light speed.',
    colors: ['#dfe9ff', '#8fb4ff'],
    outline: 1,
  },
  {
    id: 'network',
    name: 'All connected',
    hint: 'Tap to send a signal through every letter.',
    colors: ['#b06bff', '#4fe0ff'],
    outline: 3,
  },
  {
    id: 'sand',
    name: 'Sound in sand',
    hint: 'Tap to play a note.',
    colors: ['#f0dfb8', '#b89a62'],
    outline: 4,
  },
  {
    id: 'mandala',
    name: 'Sacred geometry',
    hint: 'Tap to open the next figure.',
    colors: ['#ffcf7a', '#a8742c'],
    outline: 5,
  },
  {
    id: 'sloths',
    name: 'Sloths',
    hint: 'Tap a sloth and it waves back.',
    colors: ['#a9813f', '#4f7a2c'],
    outline: 9,
  },
  {
    id: 'sea',
    name: 'Glowing sea',
    hint: 'Tap the water to send out a ring of light.',
    colors: ['#6fe3ff', '#0b6fc4'],
    outline: 6,
  },
  {
    id: 'starlings',
    name: 'Starlings',
    hint: 'Tap to send in a hawk.',
    colors: ['#2c1a2e', '#8a4a52'],
    outline: 8,
  },
  {
    id: 'lava',
    name: 'Lava',
    hint: 'Tap to make it erupt.',
    colors: ['#ff7a1c', '#5a1205'],
    outline: 5,
  },
  {
    id: 'candles',
    name: 'Birthday',
    hint: 'Tap to blow out the candles.',
    colors: ['#ffd98a', '#ff8fa8'],
    outline: 8,
  },
  {
    id: 'neon',
    name: 'Neon rain',
    hint: 'Tap a letter to short it out.',
    colors: ['#ff3f7f', '#3fb4ff'],
    outline: 2,
  },
  {
    id: 'hole',
    name: 'Black hole',
    hint: 'Tap to feed the words to the hole.',
    colors: ['#cfe2ff', '#4d7dff'],
    outline: 5,
  },
  {
    id: 'ferro',
    name: 'Magnetic liquid',
    hint: 'The spikes follow you. Tap to make them jump.',
    colors: ['#15161a', '#3a3d46'],
    outline: 9,
  },
  {
    id: 'lanterns',
    name: 'Sky lanterns',
    hint: 'Tap to let go of more lanterns.',
    colors: ['#ffb04d', '#c2461a'],
    outline: 9,
  },
  {
    id: 'ice',
    name: 'Ice',
    hint: 'Tap to crack the ice.',
    colors: ['#dff3ff', '#6fb6e6'],
    outline: 7,
  },
  {
    id: 'popcorn',
    name: 'Popcorn',
    hint: 'Tap to send popcorn flying.',
    colors: ['#fff1c9', '#e0a63a'],
    outline: 9,
  },
  {
    id: 'storm',
    name: 'Storm',
    hint: 'Tap to call down lightning.',
    colors: ['#dfe6f5', '#5c6b8c'],
    outline: 9,
  },
  {
    id: 'dominoes',
    name: 'Dominoes',
    hint: 'Tap to knock them over.',
    colors: ['#f4efe2', '#c23b3b'],
    outline: 4,
  },
  {
    id: 'blossom',
    name: 'Cherry blossom',
    hint: 'Tap to bring the wind.',
    colors: ['#ffb7cf', '#5b3a3a'],
    outline: 5,
  },
  {
    id: 'fish',
    name: 'Fish',
    hint: 'Tap to send in a shark.',
    colors: ['#cfeefa', '#1b6c9a'],
    outline: 8,
  },
  {
    id: 'balloons',
    name: 'Balloons',
    hint: 'Tap a letter to pop it.',
    colors: ['#ff7d95', '#ffc94f'],
    outline: 14,
  },
  {
    id: 'beach',
    name: 'Beach',
    hint: 'Draw in the sand. Tap to call the waves.',
    colors: ['#c9a26c', '#8a6238'],
    outline: 3,
  },
  {
    id: 'thread',
    name: 'Embroidery',
    hint: 'Touch the thread to pull it out.',
    colors: ['#cf2136', '#0d5c8c'],
    outline: 6,
  },
  {
    id: 'ants',
    name: 'Ants',
    hint: 'Tap to drop a cookie.',
    colors: ['#4a2414', '#1c0d08'],
    outline: 10,
  },
  {
    id: 'ink',
    name: 'Ink',
    hint: 'Tap to let another drop fall.',
    colors: ['#1d3f9a', '#b3264e'],
    outline: 5,
  },
  {
    id: 'city',
    name: 'City',
    hint: 'Tap to turn the power off.',
    colors: ['#ffc266', '#ff7a3a'],
    outline: 6,
  },
  {
    id: 'globe',
    name: 'Snow globe',
    hint: 'Tap to shake it.',
    colors: ['#d8232a', '#f2f6ff'],
    outline: 8,
  },
  {
    id: 'gold',
    name: 'Gold',
    hint: 'Touch the gold to melt it.',
    colors: ['#f0b83c', '#8a5a12'],
    outline: 8,
  },
  {
    id: 'gears',
    name: 'Clockwork',
    hint: 'Tap to run it at full speed.',
    colors: ['#d99a3c', '#5a3212'],
    outline: 12,
  },
  {
    id: 'fireflies',
    name: 'Fireflies',
    hint: 'Tap to scare them.',
    colors: ['#d8ff6a', '#6f8f1e'],
    outline: 6,
  },
  {
    id: 'bubbles',
    name: 'Bubbles',
    hint: 'Touch the bubbles to burst them.',
    colors: ['#cfeef5', '#e59ad0'],
    outline: 12,
  },
  {
    id: 'arcade',
    name: 'Arcade',
    hint: 'Tap to shoot.',
    colors: ['#ff3b86', '#36c5ff'],
    outline: 8,
  },
  {
    id: 'disco',
    name: 'Disco',
    hint: 'Tap to drop the beat.',
    colors: ['#e8e4ff', '#b14cff'],
    outline: 10,
  },
  {
    id: 'glass',
    name: 'Stained glass',
    hint: 'Tap to break the glass.',
    colors: ['#ffb02e', '#20232e'],
    outline: 8,
  },
  {
    id: 'jelly',
    name: 'Jellyfish',
    hint: 'Tap to scare them.',
    colors: ['#3cc8ff', '#ff5cc0'],
    outline: 8,
  },
  {
    id: 'splat',
    name: 'Paint fight',
    hint: 'Tap to throw paint.',
    colors: ['#f5183f', '#0a6cf2'],
    outline: 12,
  },
  {
    id: 'slosh',
    name: 'Slosh',
    hint: 'Push the glasses.',
    colors: ['#ff7a1a', '#d8eef0'],
    outline: 14,
  },
  {
    id: 'oil',
    name: 'Oil paint',
    hint: 'Smear the wet paint.',
    colors: ['#ffc21f', '#143d8f'],
    outline: 12,
  },
  {
    id: 'lamp',
    name: 'Psychedelic',
    hint: 'Tap to turn the colors.',
    colors: ['#ee126b', '#ffc20d'],
    outline: 10,
  },
  {
    id: 'ferment',
    name: 'Ferment',
    hint: 'Tap to let the gas out.',
    colors: ['#f7e2ae', '#c98f2a'],
    outline: 14,
  },
  {
    id: 'shrooms',
    name: 'Mushrooms',
    hint: 'Tap for a cloud of spores.',
    colors: ['#2ff0d6', '#8d4bff'],
    outline: 12,
  },
  {
    id: 'studio',
    name: 'Studio',
    hint: 'Tap to drop a kick.',
    colors: ['#2cff70', '#ffb42c'],
    outline: 8,
  },
  {
    id: 'pigeons',
    name: 'Pigeons',
    hint: 'Tap to throw them some bread.',
    colors: ['#5d6176', '#ff9d6e'],
    outline: 14,
  },
  {
    id: 'breath',
    name: 'Breath',
    hint: 'Hold to breathe deeper.',
    colors: ['#ffb45c', '#c44f8f'],
    outline: 6,
  },
  {
    id: 'wave',
    name: 'Big wave',
    hint: 'Tap to break the wave.',
    colors: ['#e6fff6', '#0b8f96'],
    outline: 12,
  },
  {
    id: 'life',
    name: 'Game of Life',
    hint: 'Tap to set the cells free.',
    colors: ['#9dff2a', '#1fd9ff'],
    outline: 10,
  },
  {
    id: 'graffiti',
    name: 'Graffiti',
    hint: 'Tap to send the train.',
    colors: ['#ff2980', '#ffd21f'],
    outline: 14,
  },
  {
    id: 'pinball',
    name: 'Pinball',
    hint: 'Tap to shoot a ball.',
    colors: ['#ffb82e', '#c7ccd8'],
    outline: 12,
  },
  {
    id: 'mirrors',
    name: 'Kaleidoscope',
    hint: 'Move to turn it. Tap to shake all the glass.',
    colors: ['#eef4ff', '#e8073a'],
    outline: 14,
  },
] as const satisfies readonly LookInfo[];

export type Look = (typeof ALL)[number]['id'];

export const looks: ReadonlyArray<LookInfo & { id: Look }> = ALL;

export const DEFAULT_LOOK: Look = 'glow';

const byId = new Map<string, (typeof looks)[number]>(looks.map((look) => [look.id, look]));

export const isLook = (id: unknown): id is Look => typeof id === 'string' && byId.has(id);

export const infoOf = (look: Look): LookInfo & { id: Look } => byId.get(look) ?? looks[0];
