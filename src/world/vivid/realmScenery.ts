import type { SfxKind } from '../../core/Sfx';
import type { Anim } from './levels';

interface RealmDetail {
  x: number;
  y: number;
  scale: number;
  depth: number;
  alpha: number;
  parallax?: number;
  anim?: Anim;
  reacts?: boolean;
}

export interface RealmSceneryCue {
  id: string;
  kind: 'snow' | 'water' | 'embers' | 'lift';
  lift: number;
  turn: number;
  duration: number;
  sound: SfxKind;
}

interface RealmScenery {
  /** Positions at the opening, repeated with offsets in later stretches. */
  details: readonly [RealmDetail, RealmDetail, RealmDetail, RealmDetail];
  tint: number;
  cue: RealmSceneryCue;
}

export const REALM_SCENERY: Partial<Record<number, RealmScenery>> = {
  2: {
    tint: 0xe1eafa,
    details: [
      { x: 440, y: 735, scale: .83, depth: -5.97, alpha: .94, parallax: .96, anim: 'sway', reacts: true },
      { x: 1360, y: 770, scale: .87, depth: -5.87, alpha: .98, anim: 'sway', reacts: true },
      { x: 710, y: 930, scale: 1.47, depth: -5.99, alpha: .76 },
      { x: 1490, y: 875, scale: 1.10, depth: -5.98, alpha: .82 },
    ],
    cue: { id: 'ventisca-cornisa', kind: 'snow', lift: 0, turn: .12, duration: 2400, sound: 'distantThunder' },
  },
  3: {
    tint: 0xffeddd,
    details: [
      { x: 510, y: 749, scale: .89, depth: -5.98, alpha: .95, parallax: .96, anim: 'sway' },
      { x: 1295, y: 769, scale: 1.03, depth: -5.86, alpha: .98, reacts: true },
      { x: 775, y: 932, scale: 1.37, depth: -5.99, alpha: .81 },
      { x: 1660, y: 837, scale: .93, depth: -5.98, alpha: .84 },
    ],
    cue: { id: 'fuente-del-olimpo', kind: 'water', lift: 0, turn: 0, duration: 3000, sound: 'olympusWind' },
  },
  4: {
    tint: 0xffdbc8,
    details: [
      { x: 480, y: 761, scale: .87, depth: -5.87, alpha: .98, reacts: true },
      { x: 1370, y: 729, scale: .85, depth: -5.98, alpha: .97, parallax: .96, anim: 'sway' },
      { x: 795, y: 944, scale: 1.39, depth: -5.99, alpha: .90 },
      { x: 1570, y: 851, scale: 1.08, depth: -5.98, alpha: .88 },
    ],
    cue: { id: 'bocanada-del-brasero', kind: 'embers', lift: 0, turn: 0, duration: 2340, sound: 'distantFire' },
  },
  5: {
    tint: 0xeeeaff,
    details: [
      { x: 455, y: 599, scale: .87, depth: -17, alpha: .96, parallax: .55, anim: 'bob', reacts: true },
      { x: 1390, y: 634, scale: .96, depth: -18, alpha: .96, parallax: .61, anim: 'bob', reacts: true },
      { x: 797, y: 933, scale: 1.36, depth: -5.99, alpha: .81 },
      { x: 1465, y: 854, scale: 1.00, depth: -5.98, alpha: .92 },
    ],
    cue: { id: 'marea-invertida', kind: 'lift', lift: 128, turn: .34, duration: 4200, sound: 'voidChime' },
  },
  6: {
    tint: 0xf8e3fa,
    details: [
      { x: 690, y: 513, scale: .91, depth: -19, alpha: .96, parallax: .55, anim: 'bob', reacts: true },
      { x: 1395, y: 759, scale: .96, depth: -5.85, alpha: .98, reacts: true },
      { x: 811, y: 931, scale: 1.40, depth: -5.99, alpha: .89 },
      { x: 1540, y: 846, scale: 1.09, depth: -5.98, alpha: .89 },
    ],
    cue: { id: 'desfase-de-esquirlas', kind: 'lift', lift: 94, turn: .43, duration: 3650, sound: 'fragmentHum' },
  },
};
