import art from './level3Art.json';
import type { EnvMeta } from '../world/envConfig';

interface OlympusAsset {
  key: string;
  file: string;
  w: number;
  h: number;
  px: number;
  py: number;
}

export const OLYMPUS_ASSETS = art.assets as Record<string, OlympusAsset>;
export const OLYMPUS_PROPS = art.props as EnvMeta;

// The architecture is planted on the back edge of the walking plane. The
// far islands have their own parallax and never enter the combat corridor.
export const OLYMPUS_ARCHITECTURE = [
  { id: 'propylon', x: 1040, y: 750, width: 1530, depth: -37 },
  { id: 'terrace', x: 4260, y: 750, width: 1740, depth: -37 },
  { id: 'colonnade', x: 7340, y: 750, width: 1920, depth: -37 },
  { id: 'garden', x: 10190, y: 750, width: 1830, depth: -37 },
  { id: 'hall', x: 13420, y: 750, width: 1890, depth: -37 },
  { id: 'bridge', x: 16820, y: 760, width: 2090, depth: -39 },
  { id: 'palace', x: 19900, y: 750, width: 2040, depth: -37 },
  { id: 'throne', x: 22670, y: 750, width: 1260, depth: -37 },
  { id: 'fountain', x: 10400, y: 799, width: 310, depth: -5 },
  { id: 'fallen_ionic', x: 6920, y: 756, width: 385, depth: -30 },
  { id: 'olive_plinth', x: 10960, y: 776, width: 313, depth: -5 },
  { id: 'shattered_rail', x: 16315, y: 757, width: 530, depth: -30 },
  { id: 'fallen_brazier', x: 22280, y: 779, width: 286, depth: -5 },
] as const;

export const OLYMPUS_MATERIALS = {
  A: 'floor_marble', B: 'floor_marble', C: 'floor_marble', D: 'floor_garden',
  E: 'floor_marble', F: 'floor_bridge', G: 'floor_marble', H: 'floor_throne',
} as const;

export const OLYMPUS_BANNERS = [
  [556, 359], [3650, 485], [6830, 480], [9660, 528],
  [12890, 350], [19345, 496], [22285, 371],
] as const;

export const OLYMPUS_BACKDROP_IDS = new Set([
  'horizon', 'falling_statue', 'floating_island', 'door_leaf', 'banner_mount', 'banner_0', 'banner_1', 'banner_2',
  ...OLYMPUS_ARCHITECTURE.map(piece => piece.id), ...Object.values(OLYMPUS_MATERIALS),
]);
