import legacyManifest from './assets.json';
import artManifest from '../../assets_src/motion-comic/resources.json';
import { PROLOGUE_PANELS } from './PrologueDirector';
import type { ComicPage } from './motionComicTypes';
import type { PrologueAsset, PrologueManifest } from './types';
import { STORY_LEVEL1 } from '../data/lore.es';

const heroCaption = STORY_LEVEL1.shots.find(shot => shot.id === 'heroe')?.caption?.text;
const [refuge, resolve] = typeof heroCaption === 'object' ? heroCaption.KIBA.split('\n') : ['', ''];

/** Una página continua. El lector descubre el lugar, la pisada y quién tomó la decisión. */
export const MOTION_COMIC_PILOT: readonly ComicPage[] = [
  {
    id: 'pisadas-sobre-ceniza', sources: [14, 15], duration: 32000, transition: 'fade', paper: 0xd9cdb5,
    panels: [
      {
        id: 'calle', box: [82, 68, 1756, 840],
        resize: { at: 5900, duration: 1120, to: [82, 68, 1098, 445], keepScale: true },
        layers: [{ asset: 'ash_street', anchor: [878, 438], size: 1200 }],
      },
      {
        id: 'pisada', box: [86, 539, 1085, 380], at: 7250, appear: 'diagonal',
        shape: [[0, 0], [.95, 0], [1, 1], [0, 1]],
        layers: [
          { asset: 'ash_street', anchor: [533, -390], size: 1580 },
          { asset: 'kiba_boots', anchor: [520, 316], size: 480, depth: 1,
            motionAt: 8700, frames: [360, 210, 250, 450] },
        ],
      },
      {
        id: 'mirada', box: [1064, 149, 774, 770], at: 12500, appear: 'diagonal',
        shape: [[.23, 0], [1, 0], [1, 1], [0, 1]],
        resize: { at: 24100, duration: 1500, to: [200, 91, 1638, 828], keepScale: true },
        backdrop: 0x2a2528,
        layers: [
          { asset: 'kiba_ink_study', anchor: [416, 872], size: 862, depth: 1 },
          { asset: 'kiba_ink_blink', anchor: [416, 872], size: 862, depth: 2,
            at: 23000, until: 23165, frames: [75, 90], cut: true },
          { asset: 'kiba_ink_charge', anchor: [545, 45], size: 348, at: 25600, until: 26650,
            frames: [125, 170, 480], depth: 3, overflow: true },
        ],
      },
    ],
    text: [
      { kind: 'caption', text: PROLOGUE_PANELS[13].caption, position: [119, 111], width: 560, at: 980, until: 13950 },
      { kind: 'sound', text: 'TAP', position: [280, 794], width: 200, angle: -9, at: 9420, until: 11700 },
      { kind: 'thought', text: refuge, position: [1216, 655], width: 550, tail: [1510, 563], at: 15000, until: 22350 },
      { kind: 'thought', text: resolve, position: [310, 315], width: 650, tail: [1250, 363], at: 27250 },
    ],
    sounds: [{ at: 9420, kind: 'footstepAsh' }, { at: 25600, kind: 'electricCharge' }],
  },
];

const pilotArt = artManifest.resources as PrologueAsset[];
const prior = legacyManifest as PrologueManifest;
export const MOTION_COMIC_ASSETS: PrologueManifest = {
  ...prior, assets: { ...prior.assets, ...Object.fromEntries(pilotArt.map(asset => [asset.id, asset])) },
};
