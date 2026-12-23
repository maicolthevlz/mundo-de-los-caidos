import { DIVINE_ATTACKS } from './divineAttacks';
import { HitLevel } from '../config/types';
import type { WaveSpec } from '../core/Shockwave';
import type { HHit } from './hercules';
import type { BMove, BossSpec } from './bosses';

// =====================================================================
//  JEFES DEL NIVEL 4 — INFIERNO: GUARDIÁN DE LA PUERTA, AZAEL y SUSANOO.
//  Mismos tipos que data/bosses.ts (BossSpec + BMove): la lógica genérica de
//  entities/Boss.ts los mueve sin una sola línea nueva. Aquí sólo hay NÚMEROS.
//  Arte TEMP_LEVEL4_* / TEMP_AZAEL_*: poses del Demonio con escala y tinte.
//
//  AZAEL es un PREBOSS: su `death` es 'electric' pero la escena NO lo mata —
//  al caer se retira por una grieta (ver StageScene → onBossDefeated).
// =====================================================================

const A = (n: number) => `demon_attack_${n}`;
const P = (...n: number[]) => n.map((v, i) => [[0, 16, 24, 34, 52, 64, 88, 100][i] ?? i * 16, A(v)] as [number, string]);
const H = (at: number, o: Partial<HHit> & { dmg: number }): HHit =>
  ({ at, dur: 5, box: { x: 30, w: 330, y: 90, h: 270 }, stun: 22, kbX: 300, kbY: 0, level: 'medium', knockdown: false, shake: [5, 8], hitstop: 6, ...o });
const M = (id: string, name: string, total: number, tellAt: number, hits: HHit[], poses: [number, string][], o: Partial<BMove> = {}): BMove =>
  ({ id, name, total, tellAt, hits, poses, whiffPunish: 12, ...o });
const HEAVY = { level: 'heavy' as HitLevel, knockdown: true, shake: [9, 12] as [number, number], hitstop: 9, stun: 34 };
const W = (at: number, o: Partial<WaveSpec> & { dmg: number }): WaveSpec =>
  ({ at, speed: 17, range: 1250, w: 170, h: 250, kb: 560, stun: 30, level: 'heavy', ...o });
const WW = (at: number, o: Partial<WaveSpec> & { dmg: number }): WaveSpec => W(at, { both: true, ...o });
const GAIN: Record<HitLevel, number> = { light: 5, medium: 8, heavy: 14, finisher: 26 };

// =====================================================================
//  GUARDIÁN DE LA PUERTA — miniboss del sector D. Lento, enorme, telegrafiado:
//  es el examen de "¿has aprendido a esperar?" antes del templo.
// =====================================================================
const GATE_MOVES: Record<string, BMove> = {
  smash: M('smash', 'MAZAZO', 126, 18, [H(44, { dmg: 15, kbX: 540, ...HEAVY, box: { x: 20, w: 350, y: 60, h: 280 }, fx: 'ground', lunge: 170 })],
    [[0, A(1)], [18, A(2)], [38, A(3)], [46, A(4)], [66, A(5)]], { whiffPunish: 20 }),
  sweep: M('sweep', 'BARRIDO DE CADENA', 114, 14, [H(38, { dur: 8, dmg: 12, radial: true, kbX: 520, level: 'heavy', stun: 30, box: { x: -330, w: 660, y: 30, h: 190 }, fx: 'ground' })],
    [[0, A(1)], [14, A(2)], [34, A(3)], [42, A(4)], [64, A(5)]], { whiffPunish: 14 }),
  combo: M('combo', 'DOS MANOS', 138, 12, [H(24, { dmg: 8, lunge: 200 }), H(56, { dmg: 8, lunge: 200 }), H(92, { dmg: 13, kbX: 500, ...HEAVY, fx: 'ground' })], P(1, 2, 3, 2, 3, 2, 4, 5), { whiffPunish: 14 }),
  /** Su única herramienta de distancia: una onda corta, muy avisada. */
  slamWave: M('slamWave', 'GOLPE DE PORTÓN', 150, 20, [], [[0, A(1)], [20, A(2)], [48, A(3)], [58, A(4)], [96, A(5)]], {
    wave: [W(52, { dmg: 13, range: 900, speed: 14, kb: 520, tint: 0xff8a3a })], whiffPunish: 28, shout: '¡ATRÁS!' }),
  // --- fase 2
  rage: M('rage', 'FURIA DEL PORTERO', 146, 8, [H(18, { dmg: 8, lunge: 280 }), H(40, { dmg: 8, lunge: 280 }), H(90, { dmg: 15, kbX: 580, ...HEAVY, fx: 'ground', lunge: 300 })], P(1, 2, 3, 2, 3, 2, 4, 5), { whiffPunish: 10 }),
  doubleWave: M('doubleWave', 'PORTÓN DOBLE', 190, 18, [], [[0, A(1)], [20, A(2)], [52, A(3)], [100, A(4)], [148, A(5)]], {
    wave: [WW(56, { dmg: 12, range: 1000, speed: 15, kb: 500, tint: 0xff8a3a }), WW(108, { dmg: 15, range: 1100, speed: 18, kb: 620, knockdown: true, tint: 0xffb070 })],
    whiffPunish: 32, shout: '¡NADIE SALE!' }),
};
export const GATEKEEPER_SPEC: BossSpec = {
  id: 'gatekeeper', name: 'GUARDIÁN DE LA PUERTA', sub: 'EL QUE NO DEJA SALIR', hp: 560, damageMul: 0.82, vulnerableMul: 1.3,
  poise: { max: 100, perResist: 40, cap: 240, regen: 0.2, regenDelay: 100, gain: GAIN }, staggerFrames: 120, postStaggerInvuln: 46,
  phaseAt: [0.5], phaseNames: ['', '¡LA PUERTA SE CIERRA!'], transitionFrames: 90,
  speed: [140, 178], recoverMul: [1, 0.8], think: [50, 34],
  moves: GATE_MOVES,
  charge: { wind: 36, speed: [820, 940], dur: 46, dmg: 14, hitbox: { x: -20, w: 320, y: 10, h: 330 } },
  pick: (dx, dy, ph) => {
    const close = dx < 240 && dy < 90;
    if (ph === 0) return close ? [['smash', 3], ['combo', 3], ['sweep', 2]] : dx < 500 ? [['sweep', 2], ['charge', 2], ['smash', 2]] : [['slamWave', 3], ['charge', 3]];
    return close ? [['rage', 3], ['smash', 2], ['sweep', 2], ['doubleWave', 1]] : [['slamWave', 3], ['doubleWave', 2], ['charge', 2]];
  },
  tint: [0xc07a4a, 0xe09050], intro: 'strike', mini: true, death: 'titan', aura: 0xff8a3a,
  cutIn: ['', 'NADIE CRUZA DOS VECES'],
};

// =====================================================================
//  AZAEL — PREBOSS. Identidad: TÉCNICO, no bruto. Golpes precisos con arma,
//  mucha movilidad y sellos que castigan quedarse parado. En fase 2 aparece la
//  energía dorada y roja, pero NO su forma final: eso se guarda para el Nivel 6.
//
//  Es duro pero claramente derrotable: menos vida que Susanoo, telegrafías
//  largas y ninguna cadena de golpes que quite media barra.
// =====================================================================
const AZAEL_MOVES: Record<string, BMove> = {
  // ---- fase 1: arma y precisión
  slash: M('slash', 'TAJO', 92, 10, [H(26, { dmg: 11, kbX: 320, box: { x: 26, w: 300, y: 70, h: 250 }, lunge: 220 })],
    [[0, A(1)], [10, A(2)], [24, A(3)], [34, A(4)], [56, A(5)]], { whiffPunish: 12 }),
  triple: M('triple', 'TRES CORTES', 132, 8, [H(18, { dmg: 7, lunge: 230 }), H(44, { dmg: 7, lunge: 230 }), H(80, { dmg: 12, kbX: 480, ...HEAVY })], P(1, 2, 3, 2, 3, 2, 4, 5), { whiffPunish: 12 }),
  /** Reposicionamiento con filo: entra, corta y queda al otro lado. */
  bladeDash: M('bladeDash', 'PASO DE FILO', 104, 9, [H(30, { dmg: 12, kbX: 420, level: 'heavy', stun: 28, box: { x: 10, w: 280, y: 50, h: 240 } })],
    [[0, A(1)], [10, A(2)], [28, A(3)], [40, A(4)], [66, A(5)]], { dash: { at: 24, dist: 420, frames: 12 }, whiffPunish: 16 }),
  /** SELLO: marca el suelo y detona. Castiga no moverse, no castiga acercarse. */
  seal: M('seal', 'SELLO', 134, 16, [], [[0, A(1)], [16, A(2)], [44, A(3)], [66, A(4)], [100, A(5)]], {
    bolts: [{ at: 46, pattern: 'target', n: 1, warn: 58, r: 130, dmg: 13, kind: 'aether' }], whiffPunish: 0, shout: '¡SELLO!' }),
  /** Explosión corta a su alrededor: su herramienta anti-agobio. */
  burst: M('burst', 'ESTALLIDO', 110, 13, [], [[0, A(1)], [14, A(2)], [40, A(3)], [50, A(4)], [70, A(5)]], {
    pulse: [{ at: 44, r: 300, dmg: 11, kb: 540, stun: 26 }], whiffPunish: 0, shout: '¡ATRÁS!' }),

  // ---- fase 2: energía dorada y roja
  goldLance: M('goldLance', 'LANZA DORADA', 128, 14, [], [[0, A(1)], [14, A(2)], [36, A(3)], [48, A(4)], [84, A(5)]], {
    proj: [{ at: 40, speed: 1180, dmg: 13, size: 1.3, tint: 0xffd98a, life: 44, label: 'LANZA' }], whiffPunish: 22, shout: '¡JUICIO!' }),
  crimson: M('crimson', 'CORTE CARMESÍ', 142, 12, [H(34, { dmg: 14, kbX: 520, ...HEAVY, box: { x: 24, w: 340, y: 60, h: 270 }, lunge: 260 })],
    [[0, A(1)], [12, A(2)], [32, A(3)], [44, A(4)], [84, A(5)]], {
    wave: [W(40, { dmg: 12, range: 950, speed: 18, kb: 520, tint: 0xd8402a })], whiffPunish: 18 }),
  sealTriple: M('sealTriple', 'TRES SELLOS', 178, 16, [], [[0, A(1)], [18, A(2)], [54, A(3)], [104, A(4)], [142, A(5)]], {
    bolts: [{ at: 48, pattern: 'rand', n: 3, warn: 56, r: 124, dmg: 12, interval: 26, spread: 420, kind: 'aether' }], whiffPunish: 0, shout: '¡TRES SELLOS!' }),
  /** Secuencia de fase 2: dash + corte + onda. La más peligrosa, y la más avisada. */
  judgment: M('judgment', 'SENTENCIA', 196, 20, [H(52, { dmg: 10, lunge: 300 }), H(96, { dmg: 16, kbX: 620, ...HEAVY, box: { x: 24, w: 350, y: 60, h: 280 } })],
    [[0, A(1)], [20, A(2)], [48, A(3)], [90, A(4)], [150, A(5)]], {
    dash: { at: 44, dist: 460, frames: 12 },
    wave: [WW(102, { dmg: 14, range: 1150, speed: 17, kb: 600, knockdown: true, tint: 0xffd98a })],
    whiffPunish: 30, shout: '¡SENTENCIA!' }),
};
export const AZAEL_SPEC: BossSpec = {
  id: 'azael', name: 'AZAEL', sub: '¿QUÉ BUSCAS AQUÍ?', hp: 680, damageMul: 0.80, vulnerableMul: 1.35,
  poise: { max: 96, perResist: 38, cap: 230, regen: 0.22, regenDelay: 90, gain: GAIN }, staggerFrames: 112, postStaggerInvuln: 44,
  phaseAt: [0.5], phaseNames: ['', 'AZAEL DEJA DE MEDIRTE'], transitionFrames: 110,
  speed: [215, 258], recoverMul: [1, 0.76], think: [40, 26],
  moves: AZAEL_MOVES,
  charge: { wind: 28, speed: [900, 1040], dur: 44, dmg: 13, hitbox: { x: -20, w: 300, y: 10, h: 320 } },
  pick: (dx, dy, ph) => {
    const close = dx < 250 && dy < 90;
    if (ph === 0) {
      if (close) return [['triple', 3], ['slash', 3], ['burst', 2], ['bladeDash', 1]];
      return dx < 520 ? [['bladeDash', 3], ['slash', 2], ['seal', 2]] : [['seal', 3], ['bladeDash', 3], ['charge', 1]];
    }
    if (close) return [['triple', 3], ['crimson', 3], ['burst', 2], ['judgment', 1]];
    return dx < 520 ? [['crimson', 3], ['bladeDash', 2], ['sealTriple', 2], ['judgment', 2]] : [['goldLance', 3], ['sealTriple', 3], ['judgment', 2], ['charge', 1]];
  },
  tint: [0xf4ece0, 0xffd98a], intro: 'descend', mini: true, death: 'electric', aura: 0xffd98a,
  cutIn: ['', 'NO ERES MI OBJETIVO… PERO ESTORBAS'],
};

// =====================================================================
//  SUSANOO — boss final del Nivel 4. Identidad: VELOCIDAD + ESPADA + TORMENTA.
//  Tres fases: físico puro → viento → Divine Storm. La presión sube por
//  FRECUENCIA y alcance, nunca por daño injusto: todos sus grandes ataques
//  tienen telegrafía larga y hueco por donde pasar.
// =====================================================================
const SUSANOO_MOVES: Record<string, BMove> = {
  susanooEye: DIVINE_ATTACKS.susanooEye,
  // ---- fase 1: espada y dash
  stormSlash: M('stormSlash', 'TAJO DE TORMENTA', 96, 10, [H(28, { dmg: 13, kbX: 380, level: 'heavy', stun: 28, box: { x: 26, w: 330, y: 70, h: 260 }, lunge: 240 })],
    [[0, A(1)], [10, A(2)], [26, A(3)], [36, A(4)], [60, A(5)]], { whiffPunish: 12, shout: '¡TAJO!' }),
  combo: M('combo', 'OCHO CORTES', 140, 8, [H(18, { dmg: 7, lunge: 250 }), H(44, { dmg: 7, lunge: 250 }), H(70, { dmg: 7, lunge: 220 }), H(100, { dmg: 14, kbX: 540, ...HEAVY })], P(1, 2, 3, 2, 3, 2, 4, 5), { whiffPunish: 12 }),
  tempestDash: M('tempestDash', 'PASO DE TEMPESTAD', 106, 9, [H(30, { dmg: 13, kbX: 460, level: 'heavy', stun: 28, box: { x: 10, w: 300, y: 50, h: 250 } })],
    [[0, A(1)], [10, A(2)], [28, A(3)], [42, A(4)], [68, A(5)]], { dash: { at: 24, dist: 520, frames: 12 }, whiffPunish: 16 }),
  cyclone: M('cyclone', 'CICLÓN', 128, 14, [H(44, { dur: 10, dmg: 12, radial: true, kbX: 520, level: 'heavy', stun: 30, box: { x: -300, w: 600, y: 30, h: 220 } })],
    [[0, A(1)], [14, A(2)], [40, A(3)], [56, A(4)], [90, A(5)]], { whiffPunish: 16, shout: '¡CICLÓN!' }),

  // ---- fase 2: viento
  windSlash: M('windSlash', 'FILO DE VIENTO', 134, 14, [], [[0, A(1)], [14, A(2)], [38, A(3)], [52, A(4)], [90, A(5)]], {
    proj: [{ at: 42, speed: 1240, dmg: 12, size: 1.2, tint: 0x9fe6d8, life: 46, label: 'VIENTO' }], whiffPunish: 20 }),
  heavenBreaker: M('heavenBreaker', 'ROMPECIELOS', 182, 20, [H(92, { dmg: 17, kbX: 640, ...HEAVY, box: { x: 20, w: 380, y: 60, h: 300 }, fx: 'ground', lunge: 200 })],
    [[0, A(1)], [20, A(2)], [56, A(3)], [96, A(4)], [142, A(5)]], {
    wave: [WW(98, { dmg: 15, range: 1250, speed: 17, kb: 620, knockdown: true, tint: 0x9fe6d8 })], whiffPunish: 30, shout: '¡ROMPECIELOS!' }),
  gale: M('gale', 'VENDAVAL', 152, 12, [H(30, { dmg: 8, lunge: 300 }), H(58, { dmg: 8, lunge: 300 }), H(102, { dmg: 15, kbX: 600, ...HEAVY, lunge: 320 })], P(1, 2, 3, 2, 3, 2, 4, 5), { whiffPunish: 10 }),
  stormRush: M('stormRush', 'EMBESTIDA DE TORMENTA', 128, 10, [H(36, { dmg: 14, kbX: 520, level: 'heavy', stun: 30, box: { x: 10, w: 320, y: 50, h: 260 } })],
    [[0, A(1)], [10, A(2)], [32, A(3)], [50, A(4)], [84, A(5)]], { dash: { at: 28, dist: 640, frames: 14 }, whiffPunish: 18 }),

  // ---- fase 3: Divine Storm
  divineStorm: M('divineStorm', 'TORMENTA DIVINA', 268, 22, [], [[0, A(1)], [22, A(2)], [70, A(3)], [140, A(4)], [200, A(5)]], {
    bolts: [{ at: 96, pattern: 'wrath', n: 0, warn: 80, r: 100, dmg: 18, gap: 230, safe: 2 }],
    wave: [WW(150, { dmg: 14, range: 1300, speed: 16, kb: 580, tint: 0xe8fff8 })],
    whiffPunish: 42, shout: '¡TORMENTA DIVINA!' }),
  eightClouds: M('eightClouds', 'OCHO NUBES', 214, 18, [], [[0, A(1)], [18, A(2)], [60, A(3)], [120, A(4)], [172, A(5)]], {
    bolts: [{ at: 56, pattern: 'rand', n: 4, warn: 54, r: 118, dmg: 13, interval: 24, spread: 520 }],
    proj: [{ at: 140, speed: 1260, dmg: 13, size: 1.3, tint: 0x9fe6d8, life: 46, label: 'VIENTO' }],
    whiffPunish: 34, shout: '¡OCHO NUBES!' }),
  finalSlash: M('finalSlash', 'CORTE FINAL', 206, 20, [H(60, { dmg: 10, lunge: 340 }), H(112, { dmg: 18, kbX: 680, ...HEAVY, box: { x: 24, w: 380, y: 60, h: 300 } })],
    [[0, A(1)], [20, A(2)], [56, A(3)], [104, A(4)], [160, A(5)]], {
    dash: { at: 52, dist: 560, frames: 12 },
    wave: [WW(118, { dmg: 16, range: 1350, speed: 19, kb: 700, knockdown: true, tint: 0xffffff })],
    whiffPunish: 32, shout: '¡ESTE FILO PARTIÓ A UNA SERPIENTE!' }),
};
export const SUSANOO_SPEC: BossSpec = {
  id: 'susanoo', name: 'SUSANOO', sub: 'LA TORMENTA QUE PARTIÓ A LA SERPIENTE', hp: 980, damageMul: 0.76, vulnerableMul: 1.3,
  poise: { max: 128, perResist: 46, cap: 290, regen: 0.2, regenDelay: 100, gain: GAIN }, staggerFrames: 116, postStaggerInvuln: 50,
  phaseAt: [0.62, 0.28], phaseNames: ['', '¡OCHO NUBES SE ALZAN!', '¡TORMENTA DIVINA!'], transitionFrames: 120,
  speed: [225, 268, 300], recoverMul: [1, 0.76, 0.62], think: [40, 26, 18],
  moves: SUSANOO_MOVES,
  charge: { wind: 26, speed: [960, 1100, 1220], dur: 46, dmg: 15, hitbox: { x: -20, w: 320, y: 10, h: 330 } },
  pick: (dx, dy, ph) => {
    const close = dx < 250 && dy < 90;
    if (ph === 0) {
      if (close) return [['combo', 3], ['stormSlash', 3], ['cyclone', 2]];
      return dx < 520 ? [['tempestDash', 3], ['stormSlash', 2], ['cyclone', 2]] : [['tempestDash', 3], ['charge', 2]];
    }
    if (ph === 1) {
      if (close) return [['gale', 3], ['cyclone', 3], ['heavenBreaker', 2], ['stormSlash', 2]];
      return dx < 520 ? [['stormRush', 3], ['windSlash', 2], ['heavenBreaker', 2]] : [['windSlash', 3], ['stormRush', 3], ['heavenBreaker', 2]];
    }
    if (close) return [['gale', 3], ['finalSlash', 2], ['cyclone', 2], ['divineStorm', 1]];
    return [['eightClouds', 3], ['windSlash', 2], ['finalSlash', 3], ['divineStorm', 2], ['stormRush', 2]];
  },
  tint: [0x9fe6d8, 0x7ff0dc, 0xe8fff8], intro: 'descend', mini: false, death: 'electric', aura: 0x4fd6c0,
  cutIn: ['', 'EL VIENTO YA NO TE PROTEGE', 'ESTE FILO PARTIÓ A UNA SERPIENTE'],
};

export const BOSS_SPECS_L4 = { gatekeeper: GATEKEEPER_SPEC, azael: AZAEL_SPEC, susanoo: SUSANOO_SPEC };
