import { HitLevel } from '../config/types';
import type { WaveSpec } from '../core/Shockwave';
import type { HHit } from './hercules';
import type { BMove, BossSpec } from './bosses';

// =====================================================================
//  BOSS FINAL — AZAEL, FORMA DEL ORIGEN (Mini Nivel 6).
//
//  Es el jefe MÁS COMPLETO del juego, pero no el más injusto. La diferencia
//  está en que combina tres lenguajes que el jugador ya conoce por separado:
//    · fase 1 → su estilo ORIGINAL del Nivel 4 (arma, sellos, precisión),
//               potenciado pero reconocible: tiene que ser EL MISMO Azael;
//    · fase 2 → el Fragmento empieza a mandar: grietas, zonas, saltos cortos;
//    · fase 3 → pierde el control a medias. Mezcla los dos y se le escapan
//               cosas que ni él esperaba.
//
//  Lo que NO hace, por diseño (sección "mecánicas" del encargo):
//    · no encadena aturdimientos (ningún golpe deja stun > 36);
//    · no tiene ataques inevitables: TODO lleva telegrafía y hueco;
//    · sus teletransportes son CORTOS y nunca caen encima del jugador.
// =====================================================================

const A = (n: number) => `demon_attack_${n}`;
const P = (...n: number[]) => n.map((v, i) => [[0, 16, 24, 34, 52, 64, 88, 100][i] ?? i * 16, A(v)] as [number, string]);
const H = (at: number, o: Partial<HHit> & { dmg: number }): HHit =>
  ({ at, dur: 5, box: { x: 30, w: 330, y: 90, h: 270 }, stun: 22, kbX: 300, kbY: 0, level: 'medium', knockdown: false, shake: [5, 8], hitstop: 6, ...o });
const M = (id: string, name: string, total: number, tellAt: number, hits: HHit[], poses: [number, string][], o: Partial<BMove> = {}): BMove =>
  ({ id, name, total, tellAt, hits, poses, whiffPunish: 12, ...o });
const HEAVY = { level: 'heavy' as HitLevel, knockdown: true, shake: [9, 12] as [number, number], hitstop: 9, stun: 34 };
const W = (at: number, o: Partial<WaveSpec> & { dmg: number }): WaveSpec =>
  ({ at, speed: 17, range: 1300, w: 180, h: 250, kb: 580, stun: 30, level: 'heavy', ...o });
const WW = (at: number, o: Partial<WaveSpec> & { dmg: number }): WaveSpec => W(at, { both: true, ...o });
const GAIN: Record<HitLevel, number> = { light: 5, medium: 8, heavy: 14, finisher: 26 };

const AZAEL_FINAL_MOVES: Record<string, BMove> = {
  // ---- FASE 1: el Azael de siempre, más afilado -------------------------
  combo: M('combo', 'COMBO', 136, 8, [H(18, { dmg: 8, lunge: 240 }), H(46, { dmg: 8, lunge: 240 }), H(84, { dmg: 13, kbX: 500, ...HEAVY })], P(1, 2, 3, 2, 3, 2, 4, 5), { whiffPunish: 12 }),
  heavy: M('heavy', 'GOLPE PESADO', 118, 14, [H(40, { dmg: 16, kbX: 560, ...HEAVY, box: { x: 24, w: 350, y: 60, h: 280 }, fx: 'ground', lunge: 200 })],
    [[0, A(1)], [14, A(2)], [36, A(3)], [46, A(4)], [72, A(5)]], { whiffPunish: 18 }),
  weaponSlash: M('weaponSlash', 'TAJO DE ARMA', 100, 10, [H(30, { dmg: 13, kbX: 400, level: 'heavy', stun: 30, box: { x: 26, w: 320, y: 70, h: 260 }, lunge: 240 })],
    [[0, A(1)], [10, A(2)], [28, A(3)], [38, A(4)], [64, A(5)]], { whiffPunish: 14 }),
  dash: M('dash', 'PASO DE FILO', 102, 9, [H(30, { dmg: 12, kbX: 440, level: 'heavy', stun: 28, box: { x: 10, w: 290, y: 50, h: 250 } })],
    [[0, A(1)], [10, A(2)], [28, A(3)], [40, A(4)], [66, A(5)]], { dash: { at: 24, dist: 480, frames: 12 }, whiffPunish: 16 }),
  sealAttack: M('sealAttack', 'SELLO', 138, 16, [], [[0, A(1)], [16, A(2)], [46, A(3)], [68, A(4)], [104, A(5)]], {
    bolts: [{ at: 48, pattern: 'target', n: 1, warn: 60, r: 132, dmg: 14, kind: 'aether' }], whiffPunish: 0, shout: '¡SELLO!' }),
  energyBurst: M('energyBurst', 'ESTALLIDO', 112, 13, [], [[0, A(1)], [14, A(2)], [42, A(3)], [52, A(4)], [74, A(5)]], {
    pulse: [{ at: 46, r: 320, dmg: 12, kb: 560, stun: 26 }], whiffPunish: 0, shout: '¡ATRÁS!' }),

  // ---- FASE 2: el Fragmento manda ---------------------------------------
  /** ORIGIN RIFT: abre una grieta que recorre el suelo. Lenta y enorme: se ve venir. */
  originRift: M('originRift', 'GRIETA DEL ORIGEN', 196, 22, [], [[0, A(1)], [22, A(2)], [62, A(3)], [120, A(4)], [160, A(5)]], {
    wave: [WW(68, { dmg: 15, range: 1300, speed: 14, kb: 560, tint: 0xffd98a })],
    bolts: [{ at: 130, pattern: 'target', n: 1, warn: 56, r: 140, dmg: 13, kind: 'aether' }],
    whiffPunish: 34, shout: '¡GRIETA DEL ORIGEN!' }),
  /** FRAGMENT RAIN: lluvia de esquirlas marcadas. Separadas para que haya hueco. */
  fragmentRain: M('fragmentRain', 'LLUVIA DE FRAGMENTOS', 210, 20, [], [[0, A(1)], [20, A(2)], [60, A(3)], [130, A(4)], [172, A(5)]], {
    bolts: [{ at: 62, pattern: 'rand', n: 4, warn: 66, r: 124, dmg: 12, interval: 30, spread: 560, kind: 'aether' }],
    whiffPunish: 0, shout: '¡LLUVIA DE FRAGMENTOS!' }),
  /** VOID SPEAR: proyectil recto y rápido. Su herramienta de castigo a distancia. */
  voidSpear: M('voidSpear', 'LANZA DEL VACÍO', 130, 14, [], [[0, A(1)], [14, A(2)], [38, A(3)], [50, A(4)], [88, A(5)]], {
    proj: [{ at: 42, speed: 1240, dmg: 14, size: 1.4, tint: 0xfff0d0, life: 46, label: 'LANZA' }], whiffPunish: 22 }),
  /** Teletransporte CORTO: reaparece a un lado, nunca encima. */
  blink: M('blink', 'PARPADEO', 96, 11, [H(36, { dmg: 11, kbX: 420, level: 'heavy', stun: 28, box: { x: 10, w: 280, y: 50, h: 250 } })],
    [[0, A(1)], [11, A(2)], [32, A(3)], [46, A(4)], [68, A(5)]], { dash: { at: 26, dist: 560, frames: 8 }, whiffPunish: 14 }),

  // ---- FASE 3: ya no lo controla del todo --------------------------------
  /** BROKEN HALO: anillos que se abren hacia fuera. Hay que entrar, no salir. */
  brokenHalo: M('brokenHalo', 'HALO ROTO', 200, 20, [], [[0, A(1)], [20, A(2)], [58, A(3)], [120, A(4)], [164, A(5)]], {
    pulse: [{ at: 64, r: 300, dmg: 12, kb: 540, stun: 26 }, { at: 124, r: 440, dmg: 13, kb: 580, stun: 28 }],
    whiffPunish: 26, shout: '¡HALO ROTO!' }),
  stormOfSelf: M('stormOfSelf', 'TODO A LA VEZ', 176, 12, [H(32, { dmg: 8, lunge: 300 }), H(62, { dmg: 8, lunge: 300 }), H(96, { dmg: 8, lunge: 260 }), H(136, { dmg: 16, kbX: 640, ...HEAVY, lunge: 320 })],
    P(1, 2, 3, 2, 3, 2, 4, 5), { whiffPunish: 10 }),
  /**
   * FINAL JUDGMENT: su firma. Es el ataque más largo del juego a propósito —
   * 4,5 s de telegrafía, onda doble y una sola andanada marcada. Castiga no
   * haberse movido, nunca haber atacado.
   */
  finalJudgment: M('finalJudgment', 'JUICIO FINAL', 278, 30, [], [[0, A(1)], [30, A(2)], [90, A(3)], [170, A(4)], [228, A(5)]], {
    bolts: [{ at: 96, pattern: 'wrath', n: 0, warn: 84, r: 102, dmg: 18, gap: 240, safe: 2 }],
    wave: [WW(182, { dmg: 16, range: 1400, speed: 16, kb: 620, knockdown: true, tint: 0xffffff })],
    whiffPunish: 46, shout: '¡JUICIO FINAL!' }),
  riftChain: M('riftChain', 'CADENA DE GRIETAS', 224, 22, [], [[0, A(1)], [22, A(2)], [64, A(3)], [140, A(4)], [186, A(5)]], {
    wave: [W(70, { dmg: 13, range: 1200, speed: 15, kb: 520, tint: 0xffd98a }),
           W(146, { dmg: 15, range: 1300, speed: 18, kb: 600, tint: 0xd8402a })],
    whiffPunish: 36, shout: '¡NO PUEDO PARARLO!' }),
};

export const AZAEL_FINAL_SPEC: BossSpec = {
  id: 'azaelFinal', name: 'AZAEL', sub: 'FORMA DEL ORIGEN', hp: 1320, damageMul: 0.74, vulnerableMul: 1.3,
  poise: { max: 134, perResist: 48, cap: 300, regen: 0.2, regenDelay: 100, gain: GAIN }, staggerFrames: 114, postStaggerInvuln: 50,
  phaseAt: [0.64, 0.3], phaseNames: ['', 'ESTO… NO ES MÍO', 'NO PUEDO SOLTARLO'], transitionFrames: 136,
  speed: [240, 272, 300], recoverMul: [1, 0.78, 0.66], think: [38, 26, 18],
  moves: AZAEL_FINAL_MOVES,
  charge: { wind: 26, speed: [950, 1080, 1200], dur: 46, dmg: 15, hitbox: { x: -20, w: 310, y: 10, h: 330 } },
  pick: (dx, dy, ph) => {
    const close = dx < 250 && dy < 90;
    // FASE 1 — su estilo original: casi todo arma y sellos, nada cósmico.
    if (ph === 0) {
      if (close) return [['combo', 3], ['weaponSlash', 3], ['heavy', 2], ['energyBurst', 2]];
      return dx < 540 ? [['dash', 3], ['weaponSlash', 2], ['sealAttack', 2]] : [['sealAttack', 3], ['dash', 3], ['charge', 1]];
    }
    // FASE 2 — el Fragmento empieza a hablar por él.
    if (ph === 1) {
      if (close) return [['combo', 3], ['blink', 2], ['energyBurst', 2], ['originRift', 2]];
      return dx < 540 ? [['blink', 3], ['originRift', 2], ['voidSpear', 2], ['fragmentRain', 2]]
                      : [['voidSpear', 3], ['fragmentRain', 3], ['originRift', 2], ['sealAttack', 1]];
    }
    // FASE 3 — mezcla de todo. `finalJudgment` con peso bajo: es un evento, no una rutina.
    if (close) return [['stormOfSelf', 3], ['brokenHalo', 3], ['blink', 2], ['energyBurst', 2], ['finalJudgment', 1]];
    return [['riftChain', 3], ['fragmentRain', 2], ['voidSpear', 2], ['originRift', 2], ['finalJudgment', 2], ['blink', 2]];
  },
  tint: [0xfff0d0, 0xffd98a, 0xffffff], intro: 'descend', mini: false, death: 'electric', aura: 0xffd98a,
  cutIn: ['', 'ESTO NO ES LO QUE VINE A BUSCAR', 'YA NO SÉ DÓNDE ACABO YO'],
};

export const BOSS_SPECS_L6 = { azaelFinal: AZAEL_FINAL_SPEC };
