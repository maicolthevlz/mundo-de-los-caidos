import { HitLevel } from '../config/types';
import type { EnemyId } from '../config/enemyDefs';
import type { WaveSpec } from '../core/Shockwave';
import { HHit, HMove } from './hercules';
import { BOSS_SPECS_L4 } from './bosses4';
import { BOSS_SPECS_L5 } from './bosses5';
import { BOSS_SPECS_L6 } from './bosses6';
import { DIVINE_ATTACKS } from './divineAttacks';

// =====================================================================
//  JEFES Y MINIJEFES (datos) — Thor, Zeus, Heraldo de Thor, Custodio del Olimpo.
//  La lógica genérica vive en entities/Boss.ts (BossController): estados, poise/stagger, fases, telegraphs, derrota.
//  Aquí solo hay NÚMEROS: movimientos con ventanas de golpe, rayos marcados, proyectiles, pulsos y pesos de decisión por fase.
//  Frames @60 Hz. Cajas relativas a los pies mirando a la derecha. Arte TEMP_: poses del Demonio con escala/tinte fijos (data/scaleSheet).
// =====================================================================
export interface BProj { at: number; speed: number; dmg: number; size: number; tint: number; life: number; label?: string; /** el arma vuelve: frames hasta el regreso */ ret?: number; z?: number }
export interface BBolt {
  at: number;
  /** target: sobre el jugador · front: delante del jefe (martillo) · line: cadena hacia el jugador · rand: alrededor del jugador · wrath: muro con huecos · self: alrededor del jefe */
  pattern: 'target' | 'front' | 'line' | 'rand' | 'wrath' | 'self';
  n: number; warn: number; r: number; dmg: number; gap?: number; interval?: number; spread?: number; safe?: number; dist?: number; kind?: 'bolt' | 'aether'; life?: number;
}
export interface BMove extends HMove {
  kind?: 'melee';
  dash?: { at: number; dist: number; frames: number };
  proj?: BProj[];
  bolts?: BBolt[];
  pulse?: { at: number; r: number; dmg: number; kb: number; stun: number; blue?: boolean }[];
  /**
   * ONDA DE CHOQUE que RECORRE el suelo (core/Shockwave.ts). A diferencia de
   * `pulse` —radio fijo alrededor del jefe— ésta viaja, así que alcanza al
   * jugador a distancia: es la herramienta de "mucho rango" de los dioses.
   */
  wave?: WaveSpec[];
  /** Texto de aviso que aparece sobre el jefe al empezar (nombre del ataque, para legibilidad). */
  shout?: string;
}
export interface BCharge { wind: number; speed: number[]; dur: number; dmg: number; hitbox: { x: number; w: number; y: number; h: number } }
export interface BossSpec {
  decision?:Partial<import('../ai/BossDecision').BossDecisionConfig>;
  id: EnemyId; name: string; sub: string;
  hp: number; damageMul: number; vulnerableMul: number;
  poise: { max: number; perResist: number; cap: number; regen: number; regenDelay: number; gain: Record<HitLevel, number> };
  staggerFrames: number; postStaggerInvuln: number;
  /** Fracciones de vida en las que empieza cada fase siguiente (descendente). */
  phaseAt: number[];
  phaseNames: string[];
  transitionFrames: number;
  speed: number[]; recoverMul: number[]; think: number[];
  moves: Record<string, BMove>;
  charge?: BCharge;
  /** Pesos de decisión por distancia y fase. */
  pick: (dx: number, dy: number, phase: number) => [string, number][];
  /** Tinte (mul) por fase. */
  tint: number[];
  intro: 'strike' | 'descend' | 'drop';
  mini: boolean;
  /** Derrota: 'titan' (tambaleo y caída) · 'electric' (energía descontrolada y colapso del cielo). */
  death: 'titan' | 'electric';
  aura?: number;
  /** Rayo de aviso adicional (frases cortas del cut-in por fase). */
  cutIn: string[];
}

const A = (n: number) => `demon_attack_${n}`;
const P = (...n: number[]) => n.map((v, i) => [[0, 16, 24, 34, 52, 64, 88, 100][i] ?? i * 16, A(v)] as [number, string]);
const H = (at: number, o: Partial<HHit> & { dmg: number }): HHit => ({ at, dur: 5, box: { x: 30, w: 330, y: 90, h: 270 }, stun: 22, kbX: 300, kbY: 0, level: 'medium', knockdown: false, shake: [5, 8], hitstop: 6, ...o });
const M = (id: string, name: string, total: number, tellAt: number, hits: HHit[], poses: [number, string][], o: Partial<BMove> = {}): BMove => ({ id, name, total, tellAt, hits, poses, whiffPunish: 12, ...o });
const HEAVY = { level: 'heavy' as HitLevel, knockdown: true, shake: [9, 12] as [number, number], hitstop: 9, stun: 34 };

/**
 * Ondas de choque de los dioses (core/Shockwave.ts). Recorren el suelo, así que
 * son la respuesta a "está lejos": antes un dios a 900 px sólo podía tirar rayos.
 *   W  = onda sencilla hacia delante
 *   WW = onda a ambos lados (impacto central)
 * `speed` 14–20 px/frame deja ~1 s de reacción a media pantalla: se puede saltar.
 */
const W = (at: number, o: Partial<WaveSpec> & { dmg: number }): WaveSpec =>
  ({ at, speed: 17, range: 1250, w: 170, h: 250, kb: 560, stun: 30, level: 'heavy', ...o });
const WW = (at: number, o: Partial<WaveSpec> & { dmg: number }): WaveSpec => W(at, { both: true, ...o });
const GAIN: Record<HitLevel, number> = { light: 5, medium: 8, heavy: 14, finisher: 26 };

// ---------------------------------------------------------------- THOR (Nivel 2)
const THOR_MOVES: Record<string, BMove> = {
  thorSky: DIVINE_ATTACKS.thorSky,
  thorReturn: DIVINE_ATTACKS.thorReturn,
  hammer: M('hammer', 'MARTILLAZO', 118, 14, [H(38, { dmg: 18, kbX: 560, ...HEAVY, box: { x: 20, w: 380, y: 60, h: 290 }, fx: 'ground', lunge: 200 })], [[0, A(1)], [16, A(2)], [34, A(3)], [40, A(4)], [58, A(5)]], { whiffPunish: 16 }),
  combo: M('combo', 'COMBO DE MARTILLO', 148, 10, [H(22, { dmg: 9, lunge: 220 }), H(50, { dmg: 9, lunge: 220 }), H(86, { dmg: 14, kbX: 520, ...HEAVY, fx: 'ground', lunge: 300 })], P(1, 2, 3, 2, 3, 2, 4, 5), { whiffPunish: 14 }),
  sweep: M('sweep', 'BARRIDO', 108, 12, [H(36, { dur: 7, dmg: 13, radial: true, kbX: 540, level: 'heavy', stun: 30, box: { x: -320, w: 640, y: 30, h: 190 }, fx: 'ground' })], [[0, A(1)], [14, A(2)], [32, A(3)], [40, A(4)], [60, A(5)]], { whiffPunish: 12 }),
  throw: M('throw', 'LANZAMIENTO', 138, 16, [], [[0, A(1)], [18, A(2)], [38, A(3)], [46, A(4)], [70, A(5)]], {
    proj: [{ at: 40, speed: 1100, dmg: 14, size: 1.6, tint: 0xcfe6ff, life: 46, label: 'MARTILLO', ret: 46 }], whiffPunish: 34, shout: '¡MJOLNIR!' }),
  discharge: M('discharge', 'DESCARGA CERCANA', 122, 14, [], [[0, A(1)], [16, A(2)], [44, A(3)], [52, A(4)], [70, A(5)]], {
    pulse: [{ at: 46, r: 310, dmg: 11, kb: 560, stun: 28, blue: true }], whiffPunish: 0, shout: '¡DESCARGA!' }),
  // --- fase 2
  bolt: M('bolt', 'RAYO LOCALIZADO', 118, 8, [], [[0, A(1)], [14, A(2)], [30, A(3)], [48, A(2)], [70, A(5)]], {
    bolts: [{ at: 22, pattern: 'target', n: 1, warn: 56, r: 118, dmg: 17 }, { at: 62, pattern: 'target', n: 1, warn: 50, r: 118, dmg: 17 }], whiffPunish: 0, shout: '¡RAYO!' }),
  hammerBolt: M('hammerBolt', 'MARTILLO + RAYO', 150, 14, [H(38, { dmg: 16, kbX: 520, ...HEAVY, box: { x: 20, w: 380, y: 60, h: 290 }, fx: 'ground', lunge: 200 })], [[0, A(1)], [16, A(2)], [34, A(3)], [40, A(4)], [64, A(2)], [90, A(5)]], {
    bolts: [{ at: 42, pattern: 'front', n: 1, warn: 44, r: 140, dmg: 18, dist: 330 }], whiffPunish: 10 }),
  throwFollow: M('throwFollow', 'LANZAMIENTO + RAYO', 150, 14, [], [[0, A(1)], [16, A(2)], [34, A(3)], [42, A(4)], [90, A(5)]], {
    proj: [{ at: 36, speed: 1150, dmg: 14, size: 1.6, tint: 0xcfe6ff, life: 40, label: 'MARTILLO', ret: 40 }],
    bolts: [{ at: 50, pattern: 'target', n: 2, warn: 46, r: 112, dmg: 16, interval: 26 }], whiffPunish: 20, shout: '¡MJOLNIR!' }),
  rage: M('rage', 'COMBO FURIOSO', 150, 6, [H(16, { dmg: 8, lunge: 300 }), H(34, { dmg: 8, lunge: 300 }), H(52, { dmg: 8, lunge: 260 }), H(94, { dmg: 17, kbX: 620, kbY: 240, ...HEAVY, fx: 'ground', lunge: 340 })], P(1, 2, 3, 2, 3, 2, 4, 5), { whiffPunish: 8 }),
  // --- fase final: ataque final (muro de rayos con huecos)
  tempest: M('tempest', 'TORMENTA FINAL', 250, 18, [], [[0, A(1)], [20, A(2)], [60, A(3)], [110, A(4)], [160, A(5)]], {
    bolts: [{ at: 100, pattern: 'wrath', n: 0, warn: 76, r: 98, dmg: 20, gap: 200, safe: 2 }], whiffPunish: 40, shout: '¡TORMENTA!' }),
  /** ONDA: martillazo al suelo que manda un frente a los dos lados. Alcance largo, se salta. */
  quake: M('quake', 'TEMBLOR DE MJOLNIR', 160, 16, [], [[0, A(1)], [18, A(2)], [44, A(3)], [56, A(4)], [96, A(5)]], {
    wave: [WW(50, { dmg: 16, range: 1150, speed: 16, kb: 600, knockdown: true, tint: 0xcfe6ff })],
    whiffPunish: 26, shout: '¡TEMBLOR!' }),
  /** ONDA DOBLE de fase final: dos frentes seguidos, obliga a moverse en profundidad. */
  ragnarok: M('ragnarok', 'FIN DEL MUNDO', 210, 18, [], [[0, A(1)], [20, A(2)], [50, A(3)], [96, A(4)], [150, A(5)]], {
    wave: [WW(54, { dmg: 15, range: 1250, speed: 15, kb: 560, tint: 0xcfe6ff }),
           WW(104, { dmg: 18, range: 1400, speed: 19, kb: 700, knockdown: true, tint: 0xffffff })],
    whiffPunish: 34, shout: '¡RAGNARÖK!' }),
};
export const THOR_SPEC: BossSpec = {
  id: 'thor', name: 'THOR', sub: 'SEÑOR DE LA TORMENTA', hp: 720, damageMul: 0.78, vulnerableMul: 1.3,
  poise: { max: 120, perResist: 45, cap: 280, regen: 0.2, regenDelay: 100, gain: GAIN }, staggerFrames: 120, postStaggerInvuln: 50,
  phaseAt: [0.55, 0.22], phaseNames: ['', '¡LA TORMENTA CRECE!', '¡TORMENTA EXTREMA!'], transitionFrames: 120,
  speed: [165, 210, 240], recoverMul: [1, 0.78, 0.66], think: [46, 30, 20],
  moves: THOR_MOVES,
  charge: { wind: 34, speed: [880, 1000, 1100], dur: 48, dmg: 16, hitbox: { x: -20, w: 330, y: 10, h: 340 } },
  pick: (dx, dy, ph) => {
    const close = dx < 230 && dy < 80;
    // las ONDAS cubren la distancia larga, que antes sólo tenían los rayos
    if (ph === 0) return close ? [['hammer', 3], ['combo', 3], ['discharge', 2], ['sweep', 2]] : dx < 460 ? [['sweep', 2], ['hammer', 2], ['charge', 2], ['throw', 2]] : [['throw', 3], ['charge', 3], ['quake', 2]];
    if (ph === 1) return close ? [['hammerBolt', 3], ['rage', 3], ['discharge', 2], ['quake', 2]] : dx < 460 ? [['bolt', 3], ['hammerBolt', 2], ['throwFollow', 2], ['quake', 2]] : [['throwFollow', 3], ['bolt', 3], ['charge', 2], ['quake', 3]];
    return close ? [['rage', 3], ['hammerBolt', 3], ['quake', 2], ['tempest', 1], ['ragnarok', 2]] : [['bolt', 3], ['throwFollow', 2], ['charge', 2], ['tempest', 2], ['ragnarok', 3]];
  },
  tint: [0xa8c4f0, 0x9ab4ff, 0xe6f0ff], intro: 'strike', mini: false, death: 'titan', aura: 0x9fd8ff,
  cutIn: ['', 'LA TORMENTA OBEDECE', 'TODO EL CIELO ES MÍO'],
};

// ---------------------------------------------------------------- HERALDO DE THOR (miniboss Nivel 2)
const HERALD_MOVES: Record<string, BMove> = {
  heavy: M('heavy', 'MARTILLAZO PESADO', 124, 16, [H(40, { dmg: 16, kbX: 540, ...HEAVY, box: { x: 20, w: 330, y: 60, h: 270 }, fx: 'ground', lunge: 180 })], [[0, A(1)], [18, A(2)], [36, A(3)], [42, A(4)], [60, A(5)]], { whiffPunish: 18 }),
  combo: M('combo', 'COMBO', 132, 10, [H(22, { dmg: 8, lunge: 200 }), H(52, { dmg: 8, lunge: 200 }), H(88, { dmg: 13, kbX: 480, ...HEAVY, fx: 'ground' })], P(1, 2, 3, 2, 3, 2, 4, 5), { whiffPunish: 14 }),
  discharge: M('discharge', 'DESCARGA', 116, 14, [], [[0, A(1)], [16, A(2)], [40, A(3)], [48, A(4)], [66, A(5)]], { pulse: [{ at: 42, r: 250, dmg: 9, kb: 520, stun: 26, blue: true }], whiffPunish: 0, shout: '¡DESCARGA!' }),
  bolt: M('bolt', 'RAYO', 112, 8, [], [[0, A(1)], [14, A(2)], [30, A(3)], [50, A(5)]], { bolts: [{ at: 22, pattern: 'target', n: 1, warn: 58, r: 112, dmg: 14 }], whiffPunish: 0, shout: '¡RAYO!' }),
  /** ONDA del heraldo: más corta que la de los dioses mayores, acorde a su rango. */
  surge: M('surge', 'OLEADA DE LA TORMENTA', 150, 14, [], [[0, A(1)], [18, A(2)], [44, A(3)], [54, A(4)], [92, A(5)]], {
    wave: [W(48, { dmg: 13, range: 950, speed: 16, kb: 520, tint: 0x9fd8ff })],
    whiffPunish: 24, shout: '¡OLEADA!' }),
  smash: M('smash', 'GOLPE ESPECIAL', 150, 14, [H(46, { dmg: 17, kbX: 560, kbY: 220, ...HEAVY, box: { x: -230, w: 460, y: 0, h: 110 }, radial: true, fx: 'groundBig' })], [[0, A(1)], [16, A(2)], [40, A(3)], [48, A(4)], [70, A(5)]], { whiffPunish: 0, bolts: [{ at: 52, pattern: 'self', n: 2, warn: 50, r: 100, dmg: 13, spread: 340 }] }),
};
export const HERALD_SPEC: BossSpec = {
  id: 'herald', name: 'HERALDO DE THOR', sub: 'LA VOZ DE LA TORMENTA', hp: 420, damageMul: 0.85, vulnerableMul: 1.3,
  poise: { max: 90, perResist: 35, cap: 200, regen: 0.2, regenDelay: 100, gain: GAIN }, staggerFrames: 110, postStaggerInvuln: 40,
  phaseAt: [0.5], phaseNames: ['', '¡LOS MONOLITOS RESPONDEN!'], transitionFrames: 90,
  speed: [170, 215], recoverMul: [1, 0.78], think: [48, 30],
  moves: HERALD_MOVES, charge: { wind: 32, speed: [860, 980], dur: 44, dmg: 15, hitbox: { x: -20, w: 300, y: 10, h: 320 } },
  pick: (dx, dy, ph) => { const close = dx < 230 && dy < 80; if (ph === 0) return close ? [['heavy', 3], ['combo', 3], ['discharge', 1]] : [['charge', 3], ['heavy', 1], ['bolt', 1], ['surge', 2]]; return close ? [['smash', 3], ['combo', 3], ['heavy', 2], ['discharge', 2]] : [['bolt', 3], ['charge', 3], ['smash', 1], ['surge', 3]]; },
  tint: [0x7f9fd8, 0xa8b8ff], intro: 'drop', mini: true, death: 'titan', aura: 0x9fd8ff,
  cutIn: ['', 'LA TORMENTA TE ESPERA'],
};

// ---------------------------------------------------------------- ZEUS (Nivel 3)
const ZEUS_MOVES: Record<string, BMove> = {
  zeusCrown: DIVINE_ATTACKS.zeusCrown,
  zeusTribunal: DIVINE_ATTACKS.zeusTribunal,
  judgment: M('judgment','JUICIO CELESTIAL',146,12,[],[[0,A(1)],[18,A(2)],[56,A(3)],[65,A(5)]],{
    pulse:[{at:56,r:280,dmg:10,kb:620,stun:28,blue:false}],
    bolts:[{at:56,pattern:'target',n:2,warn:60,r:110,dmg:14,interval:20}],
    whiffPunish:28,shout:'JUICIO CELESTIAL',
  }),
  divine: M('divine', 'GOLPE DIVINO', 126, 8, [H(18, { dmg: 9, lunge: 240 }), H(42, { dmg: 9, lunge: 240 }), H(72, { dmg: 13, kbX: 520, ...HEAVY, fx: 'ground', lunge: 300 })], P(1, 2, 3, 2, 3, 2, 4, 5), { whiffPunish: 12 }),
  discharge: M('discharge', 'DESCARGA CELESTIAL', 132, 16, [H(46, { dur: 9, dmg: 14, kbX: 520, level: 'heavy', knockdown: true, stun: 34, shake: [8, 10], hitstop: 8, box: { x: 20, w: 780, y: 20, h: 270 } })], [[0, A(1)], [18, A(2)], [40, A(3)], [48, A(4)], [70, A(5)]], { whiffPunish: 14, shout: '¡DESCARGA!' }),
  skyStep: M('skyStep', 'PASO DEL CIELO', 78, 4, [H(26, { dmg: 10, kbX: 420, stun: 26, box: { x: -10, w: 330, y: 50, h: 250 }, fx: 'none' })], [[0, A(1)], [8, A(2)], [16, A(4)], [30, A(3)], [48, A(5)]], { dash: { at: 14, dist: 520, frames: 9 }, whiffPunish: 14, shout: '¡PASO!' }),
  lance: M('lance', 'LANZA DE RAYO', 112, 14, [], [[0, A(1)], [16, A(2)], [36, A(3)], [44, A(4)], [66, A(5)]], {
    proj: [{ at: 38, speed: 1300, dmg: 13, size: 1.3, tint: 0xfff0a0, life: 62, label: 'LANZA' }], whiffPunish: 22, shout: '¡LANZA!' }),
  pulse: M('pulse', 'PULSO DIVINO', 98, 12, [], [[0, A(1)], [14, A(2)], [34, A(3)], [42, A(4)], [60, A(5)]], { pulse: [{ at: 36, r: 340, dmg: 8, kb: 760, stun: 20, blue: true }], whiffPunish: 0, shout: '¡PULSO!' }),
  // --- fase 2
  columns: M('columns', 'COLUMNAS DE RAYO', 154, 10, [], [[0, A(1)], [16, A(2)], [28, A(3)], [60, A(2)], [100, A(5)]], {
    bolts: [{ at: 24, pattern: 'rand', n: 4, warn: 72, r: 108, dmg: 16, spread: 560 }], whiffPunish: 0, shout: '¡COLUMNAS!' }),
  chain: M('chain', 'CADENA ELÉCTRICA', 156, 10, [], [[0, A(1)], [16, A(2)], [30, A(3)], [70, A(2)], [104, A(5)]], {
    bolts: [{ at: 26, pattern: 'line', n: 6, warn: 48, r: 92, dmg: 14, gap: 220, interval: 9 }], whiffPunish: 0, shout: '¡CADENA!' }),
  sky: M('sky', 'DESCARGA DESDE EL CIELO', 176, 10, [], [[0, A(1)], [16, A(2)], [32, A(3)], [80, A(2)], [124, A(5)]], {
    bolts: [{ at: 30, pattern: 'rand', n: 7, warn: 62, r: 100, dmg: 15, spread: 800, interval: 6 }], whiffPunish: 0, shout: '¡DEL CIELO!' }),
  divineCombo: M('divineCombo', 'COMBO DIVINO', 150, 4, [H(26, { dmg: 9, lunge: 260 }), H(44, { dmg: 9, lunge: 260 }), H(60, { dmg: 9, lunge: 220 }), H(98, { dmg: 17, kbX: 640, kbY: 260, ...HEAVY, fx: 'ground', lunge: 340 })], [[0, A(1)], [10, A(2)], [22, A(3)], [40, A(2)], [58, A(3)], [78, A(4)], [98, A(5)]], { dash: { at: 8, dist: 360, frames: 8 }, whiffPunish: 8, bolts: [{ at: 100, pattern: 'front', n: 1, warn: 40, r: 120, dmg: 14, dist: 320 }] }),
  // --- fase 3
  wrath: M('wrath', 'IRA DEL OLIMPO', 270, 20, [], [[0, A(1)], [24, A(2)], [70, A(3)], [120, A(4)], [170, A(5)]], {
    bolts: [{ at: 118, pattern: 'wrath', n: 0, warn: 84, r: 98, dmg: 22, gap: 190, safe: 2 }], whiffPunish: 44, shout: '¡IRA DEL OLIMPO!' }),
  overload: M('overload', 'AURA DE SOBRECARGA', 150, 10, [], [[0, A(1)], [14, A(2)], [34, A(3)], [44, A(4)], [64, A(5)]], {
    pulse: [{ at: 38, r: 320, dmg: 9, kb: 700, stun: 22, blue: true }],
    bolts: [{ at: 44, pattern: 'self', n: 3, warn: 36, r: 120, dmg: 6, spread: 520, kind: 'aether', life: 3600 }], whiffPunish: 0, shout: '¡SOBRECARGA!' }),
  /** ONDA DIVINA: Zeus parte el suelo y el frente cruza media arena. Su castigo a distancia. */
  skyBreaker: M('skyBreaker', 'ROMPECIELOS', 168, 16, [], [[0, A(1)], [18, A(2)], [46, A(3)], [58, A(4)], [104, A(5)]], {
    wave: [WW(52, { dmg: 17, range: 1400, speed: 18, kb: 640, knockdown: true, tint: 0xffedac })],
    whiffPunish: 24, shout: '¡ROMPECIELOS!' }),
  /** ONDA TRIPLE de fase final: tres frentes escalonados; hay hueco entre ellos, no es un muro. */
  cataclysm: M('cataclysm', 'CATACLISMO', 240, 20, [], [[0, A(1)], [22, A(2)], [56, A(3)], [120, A(4)], [180, A(5)]], {
    wave: [WW(58, { dmg: 14, range: 1300, speed: 15, kb: 520, tint: 0xffedac }),
           WW(104, { dmg: 16, range: 1400, speed: 18, kb: 600, tint: 0xfff6d0 }),
           WW(152, { dmg: 20, range: 1600, speed: 21, kb: 760, knockdown: true, tint: 0xffffff })],
    pulse: [{ at: 56, r: 300, dmg: 10, kb: 520, stun: 24 }],
    whiffPunish: 38, shout: '¡CATACLISMO!' }),
  finalCombo: M('finalCombo', 'COMBO FINAL', 170, 4, [H(20, { dmg: 10, lunge: 280 }), H(38, { dmg: 10, lunge: 280 }), H(56, { dmg: 10, lunge: 260 }), H(74, { dmg: 11, lunge: 240 }), H(112, { dmg: 19, kbX: 700, kbY: 280, ...HEAVY, fx: 'groundBig', lunge: 360 })],
    [[0, A(1)], [10, A(2)], [20, A(3)], [34, A(2)], [52, A(3)], [70, A(2)], [90, A(4)], [112, A(5)]], { dash: { at: 6, dist: 420, frames: 8 }, whiffPunish: 10, bolts: [{ at: 116, pattern: 'front', n: 1, warn: 40, r: 120, dmg: 12, dist: 340, kind: 'aether', life: 3200 }] }),
};
export const ZEUS_SPEC: BossSpec = {
  id: 'zeus', name: 'ZEUS', sub: 'SEÑOR DEL OLIMPO', hp: 900, damageMul: 0.7, vulnerableMul: 1.3,
  poise: { max: 140, perResist: 50, cap: 320, regen: 0.22, regenDelay: 100, gain: GAIN }, staggerFrames: 120, postStaggerInvuln: 60,
  phaseAt: [0.6, 0.25], phaseNames: ['', 'ZEUS DEJA DE CONTENERSE', 'EL CIELO SE QUIEBRA'], transitionFrames: 120,
  speed: [175, 220, 250], recoverMul: [1, 0.78, 0.66], think: [44, 28, 20],
  moves: ZEUS_MOVES,
  pick: (dx, dy, ph) => {
    const close = dx < 240 && dy < 80;
    // ROMPECIELOS / CATACLISMO: alcance real a larga distancia (antes sólo rayos verticales)
    if (ph === 0) return close ? [['divine', 3], ['pulse', 2], ['discharge', 2], ['skyStep', 1]] : dx < 520 ? [['skyStep', 3], ['discharge', 2], ['lance', 2]] : [['lance', 3], ['skyStep', 3], ['skyBreaker', 2]];
    if (ph === 1) return close ? [['divineCombo', 3], ['judgment', 2], ['pulse', 2], ['columns', 2], ['skyBreaker', 2]] : dx < 520 ? [['columns', 3], ['judgment', 2], ['chain', 2], ['skyStep', 2], ['skyBreaker', 3]] : [['sky', 3], ['judgment', 2], ['chain', 3], ['lance', 2], ['skyBreaker', 3]];
    return close ? [['finalCombo', 3], ['judgment', 2], ['overload', 2], ['cataclysm', 2], ['wrath', 1]] : [['wrath', 2], ['judgment', 2], ['sky', 2], ['chain', 2], ['skyBreaker', 3], ['cataclysm', 3]];
  },
  tint: [0xfff3c8, 0xffe9a0, 0xffffff], intro: 'descend', mini: false, death: 'electric', aura: 0xffe9a0,
  cutIn: ['', 'DEJARÉ DE CONTENERME', 'ESTE CIELO SE ACABA'],
};

// ---------------------------------------------------------------- CUSTODIO DEL OLIMPO (miniboss Nivel 3)
const CUSTODIAN_MOVES: Record<string, BMove> = {
  thrust: M('thrust', 'ESTOCADA', 118, 14, [H(36, { dur: 6, dmg: 14, kbX: 520, level: 'heavy', stun: 30, box: { x: 30, w: 500, y: 100, h: 130 }, lunge: 260 })], [[0, A(1)], [16, A(2)], [32, A(3)], [40, A(4)], [60, A(5)]], { whiffPunish: 16 }),
  combo: M('combo', 'COMBO CEREMONIAL', 144, 10, [H(22, { dmg: 8, box: { x: 30, w: 460, y: 100, h: 130 }, lunge: 200 }), H(50, { dmg: 8, box: { x: 30, w: 460, y: 100, h: 130 }, lunge: 200 }), H(88, { dmg: 14, kbX: 520, ...HEAVY, box: { x: -270, w: 540, y: 40, h: 200 }, radial: true, fx: 'ground' })], P(1, 2, 3, 2, 3, 2, 4, 5), { whiffPunish: 14 }),
  bash: M('bash', 'ESCUDAZO', 96, 10, [H(26, { dur: 7, dmg: 11, kbX: 700, level: 'heavy', knockdown: true, stun: 36, shake: [8, 10], hitstop: 8, box: { x: 10, w: 300, y: 30, h: 290 }, fx: 'ground', lunge: 560 })], [[0, A(1)], [12, A(2)], [24, A(3)], [34, A(4)], [52, A(5)]], { whiffPunish: 20, shout: '¡ESCUDO!' }),
  burst: M('burst', 'ESTALLIDO CELESTIAL', 140, 12, [], [[0, A(1)], [14, A(2)], [40, A(3)], [48, A(4)], [66, A(5)]], { pulse: [{ at: 42, r: 300, dmg: 10, kb: 600, stun: 24, blue: true }], whiffPunish: 0, shout: '¡ESTALLIDO!', bolts: [{ at: 46, pattern: 'self', n: 2, warn: 40, r: 95, dmg: 6, spread: 420, kind: 'aether', life: 3000 }] }),
  volley: M('volley', 'LANZA DE ENERGÍA', 120, 14, [], [[0, A(1)], [16, A(2)], [36, A(3)], [44, A(4)], [66, A(5)]], { proj: [{ at: 38, speed: 1150, dmg: 12, size: 1.2, tint: 0xfff0a0, life: 60, label: 'LANZA' }, { at: 50, speed: 1150, dmg: 12, size: 1.2, tint: 0xfff0a0, life: 60, label: 'LANZA', z: 200 }], whiffPunish: 16 }),
};
export const CUSTODIAN_SPEC: BossSpec = {
  id: 'custodian', name: 'CUSTODIO DEL OLIMPO', sub: 'GUARDIÁN DE ZEUS', hp: 480, damageMul: 0.8, vulnerableMul: 1.3,
  poise: { max: 100, perResist: 40, cap: 220, regen: 0.2, regenDelay: 100, gain: GAIN }, staggerFrames: 110, postStaggerInvuln: 45,
  phaseAt: [0.5], phaseNames: ['', '¡LA ARMADURA RESPLANDECE!'], transitionFrames: 90,
  speed: [160, 205], recoverMul: [1, 0.78], think: [48, 30],
  moves: CUSTODIAN_MOVES, charge: { wind: 30, speed: [840, 960], dur: 40, dmg: 14, hitbox: { x: -20, w: 330, y: 10, h: 330 } },
  pick: (dx, dy, ph) => { const close = dx < 260 && dy < 80; if (ph === 0) return close ? [['thrust', 3], ['combo', 3], ['bash', 2]] : dx < 560 ? [['thrust', 2], ['bash', 2], ['charge', 2]] : [['volley', 2], ['charge', 3]]; return close ? [['combo', 3], ['burst', 2], ['bash', 2], ['thrust', 2]] : [['volley', 3], ['charge', 2], ['burst', 2]]; },
  tint: [0xf0dca0, 0xfff0c0], intro: 'drop', mini: true, death: 'titan', aura: 0xffe49a,
  cutIn: ['', 'EL OLIMPO NO CAERÁ'],
};

// Los jefes de la recta final viven en ficheros propios (bosses4/5/6) para que
// este no crezca sin límite; el registro sigue siendo UNO solo.
export const BOSS_SPECS: Partial<Record<EnemyId, BossSpec>> = {
  thor: THOR_SPEC, herald: HERALD_SPEC, zeus: ZEUS_SPEC, custodian: CUSTODIAN_SPEC,
  ...BOSS_SPECS_L4, ...BOSS_SPECS_L5, ...BOSS_SPECS_L6,
};
