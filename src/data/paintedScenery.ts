import hell from './level4Art.json';
import voidArt from './level5Art.json';
import origin from './level6Art.json';
import type { EnvMeta } from '../world/envConfig';

interface PaintedAsset {
  key: string;
  file: string;
  w: number;
  h: number;
  px: number;
  py: number;
  tileable?: boolean;
}

export interface SceneryPiece {
  id: string;
  x: number;
  y: number;
  width: number;
  height?: number;
  depth?: number;
  alpha?: number;
  drift?: number;
}

interface Doorway {
  x: number;
  y: number;
  leafWidth: number;
}

export interface StagePainting {
  assets: Record<string, PaintedAsset>;
  props: EnvMeta;
  materials: Record<string, string>;
  pieces: SceneryPiece[];
  doors: Doorway[];
  clothHeight: number;
  chainHeight: number;
}

const hellPainting: StagePainting = {
  ...hell,
  materials: {
    A: 'floor_gate', B: 'floor_ash', C: 'floor_abyss', D: 'floor_temple',
    E: 'floor_abyss', F: 'floor_temple', G: 'floor_ash', H: 'floor_gate',
  },
  pieces: [
    { id: 'hell_gate', x: 1500, y: 751, width: 1380 },
    { id: 'ash_rampart', x: 4460, y: 758, width: 1580 },
    { id: 'pit_rim', x: 7440, y: 751, width: 1680 },
    { id: 'fallen_city', x: 10630, y: 750, width: 1790 },
    { id: 'abyss_bank', x: 13720, y: 754, width: 1810 },
    { id: 'infernal_temple', x: 16570, y: 751, width: 1460 },
    { id: 'storm_spires', x: 19440, y: 754, width: 1560, height: 728 },
    { id: 'susanoo_arena', x: 23000, y: 748, width: 1760 },
    { id: 'pit_rim', x: 2310, y: 728, width: 710, depth: -72, alpha: .68 },
    { id: 'hell_gate', x: 11900, y: 751, width: 930, depth: -38 },
    { id: 'hell_gate', x: 17900, y: 751, width: 890, depth: -38 },
    { id: 'ash_rampart', x: 20910, y: 749, width: 980, depth: -62, alpha: .78 },
  ],
  doors: [
    { x: 1500, y: 710, leafWidth: 146 },
    { x: 11900, y: 722, leafWidth: 99 },
    { x: 17900, y: 722, leafWidth: 96 },
  ],
  clothHeight: 122,
  chainHeight: 210,
};

const voidPainting: StagePainting = {
  ...voidArt,
  materials: {
    A: 'floor_fracture', B: 'floor_pearl', C: 'floor_pearl', D: 'floor_mirror',
    E: 'floor_sanctum', F: 'floor_sanctum', G: 'floor_pearl', H: 'floor_sanctum',
  },
  pieces: [
    { id: 'fracture', x: 1350, y: 750, width: 1520, height: 697 },
    { id: 'rift_seal', x: 2200, y: 749, width: 390, height: 370 },
    { id: 'infinite_walk', x: 4100, y: 749, width: 1680 },
    { id: 'suspended_ruins', x: 7150, y: 651, width: 1580, depth: -54, drift: 11 },
    { id: 'mirror_pier', x: 10200, y: 747, width: 1620 },
    { id: 'impossible_sanctum', x: 13510, y: 746, width: 1430, height: 716 },
    { id: 'lotus_walk', x: 16590, y: 749, width: 1670, height: 656 },
    { id: 'final_threshold', x: 20300, y: 749, width: 1300, height: 725 },
    { id: 'lotus_arena', x: 22790, y: 748, width: 1700, height: 712 },
    { id: 'broken_capitals', x: 6060, y: 770, width: 375, depth: -5.05 },
    { id: 'lotus_planter', x: 16760, y: 781, width: 350, depth: -5.05 },
    { id: 'floating_ring', x: 7130, y: 285, width: 313, depth: -37, drift: 17 },
    { id: 'petal_ripple', x: 10040, y: 800, width: 225, height: 106, depth: -5.02, alpha: .62 },
    { id: 'lotus_finial', x: 22030, y: 780, width: 190, depth: -5.06 },
    { id: 'broken_capitals', x: 19320, y: 756, width: 440, depth: -35 },
    { id: 'floating_ring', x: 19380, y: 442, width: 492, depth: -58, alpha: .72, drift: 13 },
  ],
  doors: [
    { x: 2200, y: 737, leafWidth: 119 },
    { x: 20300, y: 728, leafWidth: 133 },
  ],
  clothHeight: 133,
  chainHeight: 194,
};

const originPainting: StagePainting = {
  ...origin,
  materials: { A: 'floor_fractured', B: 'floor_fractured', C: 'floor_origin_arena' },
  pieces: [
    { id: 'ash_street_fragment', x: 925, y: 754, width: 1250, height: 678 },
    { id: 'world_rubble', x: 1770, y: 787, width: 394, depth: -5.06 },
    { id: 'rift_monolith', x: 2450, y: 749, width: 319, height: 668, depth: -43 },
    { id: 'storm_fragment', x: 3520, y: 754, width: 1120, height: 617, depth: -46, drift: 7 },
    { id: 'olympus_fragment', x: 4420, y: 750, width: 1072, height: 649, depth: -42, drift: 6 },
    { id: 'hell_fragment', x: 5630, y: 751, width: 1290, height: 637, depth: -46, drift: 9 },
    { id: 'world_rubble', x: 6130, y: 786, width: 485, depth: -5.08 },
    { id: 'rift_monolith', x: 6720, y: 754, width: 408, height: 715, depth: -48 },
    { id: 'split_arch', x: 8000, y: 749, width: 685, height: 659, depth: -38 },
    { id: 'origin_altar', x: 8895, y: 747, width: 1410, height: 675, depth: -43 },
  ],
  doors: [{ x: 8000, y: 745, leafWidth: 154 }],
  clothHeight: 142,
  chainHeight: 219,
};

export function stagePainting(artMode: string | undefined): StagePainting | undefined {
  if (artMode === 'level4') return hellPainting;
  if (artMode === 'level5') return voidPainting;
  if (artMode === 'level6') return originPainting;
}

export function paintingReady(art: StagePainting | undefined, textures: { exists(key: string): boolean }): art is StagePainting {
  return !!art && Object.values(art.assets).every(asset => textures.exists(asset.key));
}
