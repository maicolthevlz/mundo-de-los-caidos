import { DIVINE_ATTACKS } from './divineAttacks';
import { HitLevel } from '../config/types';
import type { WaveSpec } from '../core/Shockwave';
import type { HHit } from './hercules';
import type { BMove, BossSpec } from './bosses';

// =====================================================================
//  JEFES DEL NIVEL 5 — VACÍO ETERNO: ASCENDIDO (miniboss) y BUDA.
//
//  BUDA es, a propósito, EL OPUESTO del resto del juego. Thor, Zeus y Susanoo
//  presionan con volumen: más ataques, más rápido, más área. Buda presiona con
//  ESPACIO y con tu propia impaciencia — se mueve poco, golpea poquísimas veces
//  y casi todo lo que hace es decirte dónde NO puedes estar.
//
//  Por eso sus números van al revés que los demás:
//   · `think` SUBE con las fases en vez de bajar (ataca MENOS, no más);
//   · casi ningún golpe derriba: te aparta;
//   · sus "zonas" son hazards avisados con ventanas larguísimas.
//  Un boss que te castiga por atacar sin mirar, no por existir.
// =====================================================================

const A = (n: number) => `demon_attack_${n}`;
const P = (...n: number[]) => n.map((v, i) => [[0, 16, 24, 34, 52, 64, 88, 100][i] ?? i * 16, A(v)] as [number, string]);
const H = (at: number, o: Partial<HHit> & { dmg: number }): HHit =>
  ({ at, dur: 5, box: { x: 30, w: 330, y: 90, h: 270 }, stun: 22, kbX: 300, kbY: 0, level: 'medium', knockdown: false, shake: [5, 8], hitstop: 6, ...o });
const M = (id: string, name: string, total: number, tellAt: number, hits: HHit[], poses: [number, string][], o: Partial<BMove> = {}): BMove =>
  ({ id, name, total, tellAt, hits, poses, whiffPunish: 12, ...o });
const HEAVY = { level: 'heavy' as HitLevel, knockdown: true, shake: [9, 12] as [number, number], hitstop: 9, stun: 34 };
const W = (at: number, o: Partial<WaveSpec> & { dmg: number }): WaveSpec =>
  ({ at, speed: 15, range: 1200, w: 180, h: 250, kb: 480, stun: 28, level: 'heavy', ...o });
const WW = (at: number, o: Partial<WaveSpec> & { dmg: number }): WaveSpec => W(at, { both: true, ...o });
const GAIN: Record<HitLevel, number> = { light: 5, medium: 8, heavy: 14, finisher: 26 };

// =====================================================================
//  ASCENDIDO — miniboss del Santuario. Es el ensayo de Buda: mismo lenguaje
//  (palma, anillo, paso), menos vida y sin contragolpe.
// =====================================================================
const ASC_MOVES: Record<string, BMove> = {
  palm: M('palm', 'PALMA', 104, 14, [H(34, { dmg: 13, kbX: 480, level: 'heavy', stun: 30, box: { x: 26, w: 310, y: 70, h: 250 } })],
    [[0, A(1)], [14, A(2)], [32, A(3)], [42, A(4)], [66, A(5)]], { whiffPunish: 16 }),
  double: M('double', 'DOS PALMAS', 136, 12, [H(26, { dmg: 8 }), H(66, { dmg: 13, kbX: 500, ...HEAVY })], P(1, 2, 3, 2, 3, 2, 4, 5), { whiffPunish: 14 }),
  ring: M('ring', 'ANILLO', 124, 16, [], [[0, A(1)], [16, A(2)], [44, A(3)], [54, A(4)], [80, A(5)]], {
    pulse: [{ at: 48, r: 330, dmg: 11, kb: 520, stun: 26, blue: true }], whiffPunish: 0, shout: '¡ANILLO!' }),
  step: M('step', 'PASO', 96, 10, [H(30, { dmg: 11, kbX: 400, level: 'heavy', stun: 26, box: { x: 10, w: 280, y: 50, h: 240 } })],
    [[0, A(1)], [10, A(2)], [28, A(3)], [40, A(4)], [62, A(5)]], { dash: { at: 24, dist: 400, frames: 12 }, whiffPunish: 16 }),
  // --- fase 2
  zone: M('zone', 'ZONA PROHIBIDA', 160, 18, [], [[0, A(1)], [18, A(2)], [50, A(3)], [96, A(4)], [130, A(5)]], {
    bolts: [{ at: 52, pattern: 'rand', n: 2, warn: 70, r: 130, dmg: 11, interval: 30, spread: 420, kind: 'aether' }], whiffPunish: 0, shout: '¡AQUÍ NO!' }),
  wave: M('wave', 'ONDA SERENA', 158, 18, [], [[0, A(1)], [18, A(2)], [48, A(3)], [58, A(4)], [112, A(5)]], {
    wave: [W(54, { dmg: 13, range: 1050, speed: 14, kb: 460, tint: 0xffe6b8 })], whiffPunish: 26 }),
};
export const ASCENDED_SPEC: BossSpec = {
  id: 'ascended', name: 'ASCENDIDO', sub: 'LO QUE QUEDA DEL QUE LO LOGRÓ', hp: 600, damageMul: 0.82, vulnerableMul: 1.3,
  poise: { max: 104, perResist: 40, cap: 250, regen: 0.2, regenDelay: 100, gain: GAIN }, staggerFrames: 118, postStaggerInvuln: 46,
  phaseAt: [0.5], phaseNames: ['', 'EL ASCENDIDO SE CIERRA'], transitionFrames: 96,
  speed: [168, 196], recoverMul: [1, 0.82], think: [48, 40],
  moves: ASC_MOVES,
  charge: { wind: 32, speed: [840, 950], dur: 44, dmg: 13, hitbox: { x: -20, w: 300, y: 10, h: 320 } },
  pick: (dx, dy, ph) => {
    const close = dx < 250 && dy < 90;
    if (ph === 0) return close ? [['double', 3], ['palm', 3], ['ring', 2]] : dx < 520 ? [['step', 3], ['palm', 2]] : [['step', 3], ['charge', 2]];
    return close ? [['double', 3], ['ring', 3], ['palm', 2]] : [['zone', 3], ['wave', 2], ['step', 2]];
  },
  tint: [0xffeec8, 0xfff6e0], intro: 'descend', mini: true, death: 'titan', aura: 0xffe6b8,
  cutIn: ['', 'CASI LLEGUÉ'],
};

// =====================================================================
//  BUDA — boss del Nivel 5. PRECISIÓN + CONTRAGOLPE + CONTROL + CALMA.
// =====================================================================
const BUDA_MOVES: Record<string, BMove> = {
  budaStillness: DIVINE_ATTACKS.budaStillness,
  // ---- fase 1: calma. Golpea poco, y cada golpe es una frase completa.
  palmStrike: M('palmStrike', 'PALMA ABIERTA', 118, 20, [H(44, { dmg: 14, kbX: 520, level: 'heavy', stun: 32, box: { x: 26, w: 330, y: 70, h: 260 } })],
    [[0, A(1)], [20, A(2)], [42, A(3)], [52, A(4)], [78, A(5)]], { whiffPunish: 20, shout: 'PALMA' }),
  /**
   * CONTRAGOLPE. La ventana de aviso es larguísima a propósito: no es un
   * "parry sorpresa", es un cartel que dice "no me pegues AHORA". Castiga
   * machacar el botón, no castiga atacar.
   */
  divineCounter: M('divineCounter', 'CONTRAGOLPE DIVINO', 146, 26, [H(70, { dmg: 15, kbX: 560, ...HEAVY, box: { x: 20, w: 350, y: 60, h: 280 } })],
    [[0, A(1)], [26, A(2)], [62, A(3)], [76, A(4)], [112, A(5)]], { whiffPunish: 28, shout: '¿SEGURO?' }),
  /** Se reubica sin tocarte: deja de estar donde apuntabas. */
  voidStep: M('voidStep', 'PASO DEL VACÍO', 92, 12, [], [[0, A(1)], [12, A(2)], [30, A(3)], [48, A(4)], [66, A(5)]], {
    dash: { at: 22, dist: 460, frames: 10 }, whiffPunish: 0 }),
  spiritRing: M('spiritRing', 'ANILLO ESPIRITUAL', 138, 20, [], [[0, A(1)], [20, A(2)], [52, A(3)], [62, A(4)], [96, A(5)]], {
    pulse: [{ at: 56, r: 360, dmg: 12, kb: 540, stun: 28, blue: true }], whiffPunish: 0, shout: '¡ANILLO!' }),

  // ---- fase 2: control del espacio
  zoneDenial: M('zoneDenial', 'ESTO YA NO ES TUYO', 186, 24, [], [[0, A(1)], [24, A(2)], [62, A(3)], [120, A(4)], [152, A(5)]], {
    bolts: [{ at: 64, pattern: 'rand', n: 3, warn: 82, r: 140, dmg: 12, interval: 32, spread: 520, kind: 'aether' }], whiffPunish: 0, shout: 'ESTO YA NO ES TUYO' }),
  calmWave: M('calmWave', 'ONDA DE CALMA', 172, 22, [], [[0, A(1)], [22, A(2)], [56, A(3)], [66, A(4)], [126, A(5)]], {
    wave: [WW(62, { dmg: 13, range: 1150, speed: 14, kb: 500, tint: 0xffe6b8 })], whiffPunish: 28 }),
  palmChain: M('palmChain', 'TRES PALMAS', 170, 16, [H(34, { dmg: 8 }), H(74, { dmg: 8 }), H(120, { dmg: 15, kbX: 560, ...HEAVY })], P(1, 2, 3, 2, 3, 2, 4, 5), { whiffPunish: 18 }),
  /** Barrera: pulso corto que te saca de su espacio sin derribarte. */
  barrier: M('barrier', 'BARRERA', 128, 18, [], [[0, A(1)], [18, A(2)], [46, A(3)], [58, A(4)], [88, A(5)]], {
    pulse: [{ at: 50, r: 300, dmg: 9, kb: 620, stun: 20, blue: true }], whiffPunish: 0, shout: 'BARRERA' }),

  // ---- fase 3: iluminación. CONTROL ABSOLUTO, no explosión.
  enlightened: M('enlightened', 'ESTADO ILUMINADO', 214, 26, [], [[0, A(1)], [26, A(2)], [70, A(3)], [140, A(4)], [180, A(5)]], {
    bolts: [{ at: 72, pattern: 'rand', n: 4, warn: 78, r: 132, dmg: 13, interval: 28, spread: 600, kind: 'aether' }],
    pulse: [{ at: 160, r: 340, dmg: 12, kb: 520, stun: 26, blue: true }],
    whiffPunish: 0, shout: 'ABRE LOS OJOS' }),
  /** Su técnica final. Sin huecos imposibles: onda doble con tiempo de sobra. */
  finalTechnique: M('finalTechnique', 'LA ÚLTIMA VERDAD', 252, 28, [], [[0, A(1)], [28, A(2)], [80, A(3)], [160, A(4)], [210, A(5)]], {
    wave: [WW(86, { dmg: 14, range: 1250, speed: 13, kb: 520, tint: 0xffe6b8 }),
           WW(166, { dmg: 16, range: 1350, speed: 16, kb: 600, knockdown: true, tint: 0xffffff })],
    whiffPunish: 40, shout: 'LA ÚLTIMA VERDAD' }),
  counterFull: M('counterFull', 'CONTRAGOLPE PLENO', 160, 24, [H(76, { dmg: 17, kbX: 600, ...HEAVY, box: { x: 20, w: 360, y: 60, h: 290 } })],
    [[0, A(1)], [24, A(2)], [68, A(3)], [84, A(4)], [126, A(5)]], {
    pulse: [{ at: 80, r: 280, dmg: 10, kb: 480, stun: 22, blue: true }], whiffPunish: 26, shout: '¿SEGURO?' }),
};
export const BUDA_SPEC: BossSpec = {
  id: 'buda', name: 'BUDA', sub: 'EL QUE NO NECESITA GANAR', hp: 1040, damageMul: 0.80, vulnerableMul: 1.26,
  poise: { max: 140, perResist: 50, cap: 300, regen: 0.18, regenDelay: 110, gain: GAIN }, staggerFrames: 108, postStaggerInvuln: 54,
  phaseAt: [0.6, 0.26], phaseNames: ['', 'TU IRA TE PESA', 'ABRE LOS OJOS'], transitionFrames: 130,
  // Se mueve POCO y, al contrario que el resto, piensa MÁS con cada fase:
  // la presión sube porque el espacio se reduce, no porque ataque más seguido.
  speed: [150, 164, 178], recoverMul: [1, 0.9, 0.84], think: [52, 58, 64],
  moves: BUDA_MOVES,
  charge: { wind: 40, speed: [700, 760, 820], dur: 40, dmg: 12, hitbox: { x: -20, w: 300, y: 10, h: 320 } },
  pick: (dx, dy, ph) => {
    const close = dx < 260 && dy < 95;
    if (ph === 0) {
      if (close) return [['divineCounter', 3], ['palmStrike', 3], ['spiritRing', 2], ['voidStep', 1]];
      return dx < 540 ? [['voidStep', 3], ['palmStrike', 2], ['spiritRing', 2]] : [['voidStep', 3], ['spiritRing', 2]];
    }
    if (ph === 1) {
      if (close) return [['palmChain', 3], ['divineCounter', 3], ['barrier', 2], ['spiritRing', 2]];
      return [['zoneDenial', 3], ['calmWave', 3], ['voidStep', 2]];
    }
    if (close) return [['counterFull', 3], ['palmChain', 2], ['barrier', 2], ['enlightened', 2]];
    return [['enlightened', 3], ['finalTechnique', 2], ['zoneDenial', 2], ['calmWave', 2], ['voidStep', 1]];
  },
  tint: [0xffe6b8, 0xfff0d0, 0xffffff], intro: 'descend', mini: false, death: 'titan', aura: 0xffcf80,
  cutIn: ['', 'TU IRA TE PESA', 'ABRE LOS OJOS'],
};

export const BOSS_SPECS_L5 = { ascended: ASCENDED_SPEC, buda: BUDA_SPEC };
