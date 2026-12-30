import type { Look } from '../looks.js';
import type { TextWorld } from './TextWorld.js';

interface Size {
  width: number;
  height: number;
}

/** Null where the browser can't draw it. */
export type WorldMaker = (size: Size) => TextWorld | null;

/** Each world is a file of its own, so a page only loads the ones it shows. */
const LOADERS: Readonly<Record<Look, () => Promise<WorldMaker>>> = {
  glow: async () => (await import('../glow/GlowScene.js')).GlowScene.create,
  honey: async () => (await import('./honey/HoneyScene.js')).HoneyScene.create,
  confetti: async () => (await import('./confetti/ConfettiScene.js')).ConfettiScene.create,
  candy: async () => (await import('./candy/CandyScene.js')).CandyScene.create,
  toxic: async () => (await import('./toxic/ToxicScene.js')).ToxicScene.create,
  constellation: async () =>
    (await import('./constellation/ConstellationScene.js')).ConstellationScene.create,
  flight: async () => (await import('./flight/FlightScene.js')).FlightScene.create,
  network: async () => (await import('./network/NetworkScene.js')).NetworkScene.create,
  sand: async () => (await import('./sand/SandScene.js')).SandScene.create,
  mandala: async () => (await import('./mandala/MandalaScene.js')).MandalaScene.create,
  lava: async () => (await import('./lava/LavaScene.js')).LavaScene.create,
  neon: async () => (await import('./neon/NeonScene.js')).NeonScene.create,
  sea: async () => (await import('./sea/SeaScene.js')).SeaScene.create,
  starlings: async () => (await import('./starlings/StarlingScene.js')).StarlingScene.create,
  candles: async () => (await import('./candles/CandleScene.js')).CandleScene.create,
  hole: async () => (await import('./hole/HoleScene.js')).HoleScene.create,
  sloths: async () => (await import('./sloths/SlothScene.js')).SlothScene.create,
  ferro: async () => (await import('./ferro/FerroScene.js')).FerroScene.create,
  ice: async () => (await import('./ice/IceScene.js')).IceScene.create,
  lanterns: async () => (await import('./lanterns/LanternScene.js')).LanternScene.create,
  storm: async () => (await import('./storm/StormScene.js')).StormScene.create,
  popcorn: async () => (await import('./popcorn/PopcornScene.js')).PopcornScene.create,
  dominoes: async () => (await import('./dominoes/DominoScene.js')).DominoScene.create,
  blossom: async () => (await import('./blossom/BlossomScene.js')).BlossomScene.create,
  fish: async () => (await import('./fish/FishScene.js')).FishScene.create,
  balloons: async () => (await import('./balloons/BalloonScene.js')).BalloonScene.create,
  beach: async () => (await import('./beach/BeachScene.js')).BeachScene.create,
  thread: async () => (await import('./thread/ThreadScene.js')).ThreadScene.create,
  ants: async () => (await import('./ants/AntScene.js')).AntScene.create,
  ink: async () => (await import('./ink/InkDropScene.js')).InkDropScene.create,
  city: async () => (await import('./city/createCity.js')).createCity,
  globe: async () => (await import('./globe/GlobeScene.js')).GlobeScene.create,
  gold: async () => (await import('./gold/GoldScene.js')).GoldScene.create,
  gears: async () => (await import('./gears/GearScene.js')).GearScene.create,
  fireflies: async () => (await import('./fireflies/FireflyScene.js')).FireflyScene.create,
  bubbles: async () => (await import('./bubbles/BubbleScene.js')).BubbleScene.create,
  arcade: async () => (await import('./arcade/ArcadeScene.js')).ArcadeScene.create,
  disco: async () => (await import('./disco/DiscoScene.js')).DiscoScene.create,
  glass: async () => (await import('./glass/GlassScene.js')).GlassScene.create,
  jelly: async () => (await import('./jelly/JellyScene.js')).JellyScene.create,
  splat: async () => (await import('./splat/SplatScene.js')).SplatScene.create,
  slosh: async () => (await import('./slosh/SloshScene.js')).SloshScene.create,
  oil: async () => (await import('./oil/OilScene.js')).OilScene.create,
  lamp: async () => (await import('./lamp/createLamp.js')).createLamp,
  ferment: async () => (await import('./ferment/FermentScene.js')).FermentScene.create,
  shrooms: async () => (await import('./shrooms/ShroomScene.js')).ShroomScene.create,
  studio: async () => (await import('./studio/StudioScene.js')).StudioScene.create,
  pigeons: async () => (await import('./pigeons/PigeonScene.js')).PigeonScene.create,
  breath: async () => (await import('./breath/BreathScene.js')).BreathScene.create,
  wave: async () => (await import('./wave/WaveScene.js')).WaveScene.create,
  life: async () => (await import('./life/LifeScene.js')).LifeScene.create,
  graffiti: async () => (await import('./graffiti/GraffitiScene.js')).GraffitiScene.create,
  pinball: async () => (await import('./pinball/PinballScene.js')).PinballScene.create,
  mirrors: async () => (await import('./mirrors/createMirrors.js')).createMirrors,
};

/** Rejects when the file of the world can't be fetched. */
export const loadWorld = (look: Look): Promise<WorldMaker> => LOADERS[look]();
