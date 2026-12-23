import catalog from './realmLifeArt.json';

export const REALM_LIFE_ART = catalog.assets as {
  id: string;
  level: number;
  layer: string;
  canvas: [number, number];
  pivot: [number, number];
  file: string;
}[];

export interface RealmLifeSpec {
  members: number;
  y: number;
  spread: number;
  depth: number;
  parallax: number;
  speed: number;
  gap: number;
  scale: number;
  fps: number;
  tint: number;
  opacity: number;
  glide?: readonly [height: number, radiansPerSecond: number];
  bound?: number;
  inverted?: boolean;
  /** Additional climb or dive over a single crossing, in game coordinates. */
  rise?: number;
  /** Speed modulation during the stride, from zero for steady motion. */
  surge?: number;
  entryInset?: number;
}

export const REALM_LIFE = {
  ciervo: {
    members: 3, y: 759, spread: 7, depth: -5.92, parallax: .96,
    speed: 256, gap: 176, scale: .89, fps: 9, tint: 0xe3edf9, opacity: .95, bound: 27,
  },
  aguila: {
    members: 3, y: 358, spread: 44, depth: -35.2, parallax: .37,
    speed: 175, gap: 235, scale: .69, fps: 5.8, tint: 0xfff0d8, opacity: .86, glide: [26, .94],
  },
  centinela: {
    members: 3, y: 754, spread: 7, depth: -5.95, parallax: .92,
    speed: 142, gap: 151, scale: .87, fps: 7, tint: 0xece0d3, opacity: .89,
  },
  sabueso: {
    members: 3, y: 754, spread: 6, depth: -5.9, parallax: .95,
    speed: 306, gap: 188, scale: .87, fps: 10.8, tint: 0xffd8c1, opacity: .97, bound: 19,
  },
  manta: {
    members: 3, y: 386, spread: 62, depth: -28, parallax: .41,
    speed: 154, gap: 232, scale: .79, fps: 4.8, tint: 0xdad9ff, opacity: .91, glide: [37, .78], inverted: true,
  },
  cuervo: {
    members: 4, y: 382, spread: 42, depth: -26, parallax: .46,
    speed: 211, gap: 172, scale: .66, fps: 7.2, tint: 0xefe1ff, opacity: .85, glide: [32, 1.18],
  },
  cabra: {
    members: 3, y: 743, spread: 6, depth: -5.95, parallax: .96,
    speed: 226, gap: 164, scale: .88, fps: 8, tint: 0xdee6ff, opacity: .97, bound: 42, surge: .18,
  },
  zorro: {
    members: 2, y: 780, spread: 9, depth: -5.79, parallax: 1,
    speed: 198, gap: 188, scale: .69, fps: 8, tint: 0xe1edff, opacity: .98, bound: 16, surge: .28, entryInset: 480,
  },
  leon: {
    members: 2, y: 751, spread: 5, depth: -5.94, parallax: .92,
    speed: 122, gap: 190, scale: .96, fps: 5.8, tint: 0xffebda, opacity: .94, entryInset: 340,
  },
  buho: {
    members: 2, y: 526, spread: 100, depth: -22, parallax: .55,
    speed: 212, gap: 200, scale: .65, fps: 6.8, tint: 0xffecd5, opacity: .98, glide: [44, .85], rise: 183,
  },
  salamandra: {
    members: 3, y: 781, spread: 7, depth: -5.76, parallax: 1,
    speed: 113, gap: 181, scale: .81, fps: 6.5, tint: 0xffe1ce, opacity: .99, surge: .42, entryInset: 405,
  },
  murcielago: {
    members: 4, y: 476, spread: 89, depth: -19, parallax: .55,
    speed: 191, gap: 156, scale: .73, fps: 9.5, tint: 0xffe2d5, opacity: .98, glide: [49, 1.31], rise: 186,
  },
  medusa: {
    members: 3, y: 506, spread: 53, depth: -21, parallax: .52,
    speed: 106, gap: 188, scale: .79, fps: 4.4, tint: 0xf1e5ff, opacity: .97, glide: [23, 1.62], rise: 271,
    entryInset: 420, surge: .25,
  },
  koi: {
    members: 4, y: 294, spread: 74, depth: -29, parallax: .38,
    speed: 176, gap: 171, scale: .66, fps: 6.2, tint: 0xf2e1ff, opacity: .96, glide: [35, .82], rise: -74,
  },
  dragon: {
    members: 2, y: 250, spread: 67, depth: -23, parallax: .47,
    speed: 162, gap: 245, scale: .94, fps: 5.7, tint: 0xffebec, opacity: .98, glide: [49, .66], rise: -123,
  },
  escarabajo: {
    members: 3, y: 786, spread: 6, depth: -5.76, parallax: 1,
    speed: 133, gap: 143, scale: .70, fps: 8.4, tint: 0xf5e3ff, opacity: .99, surge: .38, entryInset: 462,
  },
} satisfies Record<string, RealmLifeSpec>;

export type RealmLifeId = keyof typeof REALM_LIFE;
export const REALM_LIFE_FRAMES = Object.fromEntries(
  Object.keys(REALM_LIFE).map(species => [species, REALM_LIFE_ART
    .filter(asset => asset.layer === 'actor' && asset.id.startsWith('realm_' + species + '_'))
    .map(asset => asset.id)]),
) as Record<RealmLifeId, string[]>;
