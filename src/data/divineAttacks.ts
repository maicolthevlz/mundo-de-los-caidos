import type { BMove } from './bosses';
import type { HHit } from './hercules';

const launch = (at: number, dmg: number, x: number, w: number, y: number, h: number): HHit => ({
  at, dmg, dur: 5, box: { x, w, y, h }, stun: 26, kbX: 230, kbY: 175,
  level: 'heavy', knockdown: false, shake: [6, 8], hitstop: 7,
});

const crush = (at: number, dmg: number, x: number, w: number): HHit => ({
  at, dmg, dur: 6, box: { x, w, y: 0, h: 130 }, stun: 35, kbX: 550, kbY: 95,
  level: 'heavy', knockdown: true, shake: [9, 12], hitstop: 9, fx: 'groundBig',
});

export const DIVINE_ATTACKS = {
  thorSky: {
    id: 'thorSky', name: 'YUNQUE DE LA TORMENTA', shout: '¡YUNQUE DE LA TORMENTA!',
    total: 148, tellAt: 13, whiffPunish: 27, poses: [],
    hits: [launch(40, 10, 18, 318, 70, 265), crush(76, 16, -120, 450)],
  },
  thorReturn: {
    id: 'thorReturn', name: 'BARRIDO DE HIERRO', shout: '¡BARRIDO DE HIERRO!',
    total: 126, tellAt: 12, whiffPunish: 25, poses: [],
    hits: [{ ...launch(42, 15, 10, 381, 48, 148), kbY: 0, kbX: 460, knockdown: true }],
  },
  zeusCrown: {
    id: 'zeusCrown', name: 'DOBLE MANDATO', shout: '¡DOBLE MANDATO!',
    total: 143, tellAt: 12, whiffPunish: 28, poses: [],
    hits: [
      { ...launch(36, 9, 12, 287, 100, 168), lunge: 170, kbY: 0, kbX: 140 },
      { ...launch(70, 17, 15, 349, 80, 228), lunge: 220, knockdown: true, kbX: 480 },
    ],
  },
  zeusTribunal: {
    id: 'zeusTribunal', name: 'TRIBUNAL DEL CIELO', shout: '¡TRIBUNAL DEL CIELO!',
    total: 150, tellAt: 14, whiffPunish: 32, poses: [],
    hits: [],
    bolts: [
      { at: 37, pattern: 'front', n: 1, warn: 46, r: 125, dmg: 13, dist: 320 },
      { at: 67, pattern: 'line', n: 3, warn: 43, interval: 8, gap: 230, r: 105, dmg: 14 },
    ],
  },
  herculesRend: {
    id: 'herculesRend', name: 'GOLPE DEL LEÓN',
    total: 148, tellAt: 15, whiffPunish: 30, poses: [],
    hits: [{ ...launch(40, 10, 18, 310, 110, 215), kbY: 0, kbX: 115, lunge: 150 },
      crush(78, 17, -90, 440)],
  },
  herculesAbyss: {
    id: 'herculesAbyss', name: 'MARTILLO DEL ABISMO',
    total: 164, tellAt: 13, whiffPunish: 34, poses: [],
    hits: [
      { ...launch(38, 11, 9, 270, 75, 278), lunge: 190, kbX: 155 },
      { ...crush(80, 19, -165, 525), groundWave: true, level: 'finisher' },
    ],
  },
  susanooEye: {
    id: 'susanooEye', name: 'OJO DEL TIFÓN', shout: '¡OJO DEL TIFÓN!',
    total: 159, tellAt: 13, whiffPunish: 29, poses: [],
    hits: [{ ...launch(37, 10, 16, 348, 75, 180), kbX: 125, kbY: 0, lunge: 170 },
      { ...launch(68, 16, 12, 407, 92, 237), knockdown: true, kbX: 490 }],
    wave: [{ at: 68, speed: 16, range: 640, w: 120, h: 154, dmg: 12, kb: 430, stun: 27, level: 'heavy', tint: 0x86f4dd }],
  },
  budaStillness: {
    id: 'budaStillness', name: 'PALMA DEL SILENCIO', shout: 'PALMA DEL SILENCIO',
    total: 146, tellAt: 17, whiffPunish: 32, poses: [],
    hits: [{ ...launch(53, 16, 22, 278, 72, 217), kbX: 490, kbY: 0 }],
    pulse: [{ at: 82, r: 230, dmg: 11, kb: 460, stun: 28 }],
  },
} satisfies Record<string, BMove>;
