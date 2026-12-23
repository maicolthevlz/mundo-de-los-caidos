import { AttackDefinition } from './kibaMoves';
import { RelBox } from './types';

// =====================================================================
//  SISTEMA DE FORMAS  (HUMAN / WEREWOLF)
//  Kiba NO se duplica: es una sola entidad/state machine; la forma activa decide stats,
//  animaciones, hurtbox, tabla de ataques y qué habilidades están permitidas.
//  Todo lo numérico del Hombre Lobo vive aquí para tunearlo en un solo sitio.
// =====================================================================

export type FormId = 'HUMAN' | 'WEREWOLF' | 'STORM';
/** Sim ticks, not wall time: pause and hitstop never consume the transformation. */
export const WOLF_POWER = { entryMin:45, entryCost:15, drainPerSecond:4, maxTicks:20*60 };

export interface FormDef {
  id: FormId;
  /** Multiplicador de velocidad de movimiento (suelo y aire). */
  speedMul: number;
  /** Multiplicador del daño que INFLIGE (físico). */
  damageDealtMul: number;
  /** Multiplicador del daño que RECIBE (resistencia +60% ⇒ 1/1.6). */
  damageTakenMul: number;
  /** Multiplicadores de hitstun y empuje recibidos (más pesado = se mueve menos). */
  hitstunTakenMul: number;
  knockbackTakenMul: number;
  /** Golpes encadenados (ventana de 90 frames) que lo derriban aunque ningún golpe lo haga. */
  knockdownChain: number;
  jumpVzMul: number;
  canSpecial: boolean;
  canSuper: boolean;
  electric: boolean;
  shadowW: number;
  walkFrames: string[];
  walkStride: number;
  /** 6 slots de salto: [agacharse, subida, ápice, caída A, caída B, aterrizaje]. */
  jump: [string, string, string, string, string, string];
  hurtboxDefault: string;
}

export const HUMAN: FormDef = {
  id: 'HUMAN', speedMul: 1, damageDealtMul: 1, damageTakenMul: 1, hitstunTakenMul: 1, knockbackTakenMul: 1,
  knockdownChain: 3, jumpVzMul: 1, canSpecial: true, canSuper: true, electric: true, shadowW: 195,
  walkFrames: [], walkStride: 0, // el humano usa WALK_FRAMES/KIBA.walkStride de kibaFrames/gameConfig
  jump: ['jump_1', 'jump_2', 'jump_3', 'jump_3', 'jump_4', 'jump_5'], hurtboxDefault: 'default',
};

export const WEREWOLF: FormDef = {
  id: 'WEREWOLF',
  speedMul: 0.8,            // −20% velocidad
  damageDealtMul: 1.5,      // +50% daño físico
  damageTakenMul: 1 / 1.6,  // +60% resistencia
  hitstunTakenMul: 0.7, knockbackTakenMul: 0.72, knockdownChain: 5,
  jumpVzMul: 0.94, canSpecial: false, canSuper: false, electric: false, shadowW: 290,
  walkFrames: ['wolf_walk_1', 'wolf_walk_2', 'wolf_walk_3', 'wolf_walk_4', 'wolf_walk_5'],
  walkStride: 330,
  jump: ['wolf_jump_1', 'wolf_jump_2', 'wolf_jump_3', 'wolf_jump_3', 'wolf_jump_4', 'wolf_jump_5'],
  hurtboxDefault: 'default',
};

export const FORMS: Record<FormId, FormDef> = { HUMAN, WEREWOLF, STORM: { ...HUMAN, id: 'STORM', speedMul: 1.16, jumpVzMul: 1.1 } };

// ---------------------------------------------------------------------
//  Hurtbox PROPIA del lobo (px de juego, relativa a los pies; es más grande que la humana).
// ---------------------------------------------------------------------
export const WOLF_HURTBOX: Record<string, RelBox> = {
  default: { x: -85, w: 170, y: 8, h: 330 },
  wolf_attack_1: { x: -100, w: 210, y: 8, h: 290 }, wolf_attack_2: { x: -105, w: 230, y: 8, h: 300 },
  wolf_attack_3: { x: -105, w: 240, y: 8, h: 300 }, wolf_attack_4: { x: -95, w: 200, y: 8, h: 330 },
  wolf_attack_5: { x: -110, w: 250, y: 8, h: 260 },
  wolf_jump_1: { x: -95, w: 190, y: 8, h: 250 }, wolf_jump_2: { x: -85, w: 170, y: 10, h: 310 },
  wolf_jump_3: { x: -85, w: 180, y: 10, h: 290 }, wolf_jump_4: { x: -90, w: 190, y: 10, h: 290 },
  wolf_jump_5: { x: -100, w: 200, y: 8, h: 240 },
};

// ---------------------------------------------------------------------
//  Combo del lobo (3 golpes: zarpazo → gancho → golpe al suelo con derribo).
//  Cajas en px de juego (NO se reescalan). Más lento que Kiba (startup/recovery mayores),
//  más alcance, más peso. El daño base ×damageDealtMul se aplica al crear el golpe.
// ---------------------------------------------------------------------
export const WOLF_ATTACKS: Record<string, AttackDefinition> = {
  ATTACK_1: {
    id: 'ATTACK_1', animation: 'wolf_attack_2', poses: ['wolf_attack_1', 'wolf_attack_2'],
    startup: 6, active: 4, recovery: 14, damage: 6, hitstun: 18, hitstop: 4,
    knockbackX: 190, knockbackY: 0, knockdown: false, level: 'medium', shake: { amp: 2, frames: 5 },
    comboWindow: [8, 19], cancelInto: ['ATTACK_2'], moveCancelAt: 15,
    lunge: { speed: 210, frames: 6 }, hitbox: { x: 70, w: 230, y: 110, h: 160 },
    visual: { anticipX: -14, anticipSquashY: 0.985, strikeX: 22, strikeStretchX: 1.03, strikeRot: 0, strikeLift: 0, blend: 2 },
    sfx: 'claw_light',
  },
  ATTACK_2: {
    id: 'ATTACK_2', animation: 'wolf_attack_3', poses: ['wolf_attack_1', 'wolf_attack_3'],
    startup: 7, active: 4, recovery: 16, damage: 8, hitstun: 22, hitstop: 5,
    knockbackX: 270, knockbackY: 0, knockdown: false, level: 'heavy', shake: { amp: 4, frames: 7 },
    comboWindow: [9, 21], cancelInto: ['ATTACK_3'], moveCancelAt: 17,
    lunge: { speed: 250, frames: 6 }, hitbox: { x: 60, w: 260, y: 100, h: 175 },
    visual: { anticipX: -16, anticipSquashY: 0.98, strikeX: 26, strikeStretchX: 1.035, strikeRot: 0, strikeLift: 0, blend: 2 },
    sfx: 'claw_heavy',
  },
  ATTACK_3: {
    id: 'ATTACK_3', animation: 'wolf_attack_5', poses: ['wolf_attack_4', 'wolf_attack_5'],
    startup: 11, active: 5, recovery: 26, damage: 14, hitstun: 40, hitstop: 11,
    knockbackX: 640, knockbackY: 470, knockdown: true, level: 'finisher', shake: { amp: 11, frames: 14 },
    comboWindow: [99, 99], cancelInto: [], moveCancelAt: 30,
    lunge: { speed: 230, frames: 7 }, hitbox: { x: 45, w: 310, y: 0, h: 230 },
    visual: { anticipX: -24, anticipSquashY: 0.97, strikeX: 34, strikeStretchX: 1.05, strikeRot: 0, strikeLift: 0, blend: 3 },
    sfx: 'claw_finisher',
  },
};

// ---------------------------------------------------------------------
//  Transformación (frames de sim @60Hz). Estallido neutro; el cambio de forma ocurre
//  con el sprite cubierto por un destello blanco, pasando por una pose agachada común.
// ---------------------------------------------------------------------
export const TRANSFORM = {
  frames: 36, swapAt: 16, burstAt: 13, whiteFrom: 13, whiteTo: 19, moveCancelAt: 30, cooldown: 40,
  humanCrouch: 'jump_1', wolfCrouch: 'wolf_jump_1',
};

// ---------------------------------------------------------------------
//  Cadena de daño HIT → HEAVY_HIT → KNOCKBACK → KNOCKDOWN → GROUND → GET_UP
// ---------------------------------------------------------------------
export const KD = {
  /** Pose por fase (humano: PNG HD reales; lobo: procedural sobre sus propios frames). */
  human: { light: 'kd_light_1', heavy: 'kd_1', stagger: 'kd_2', launch: 'kd_3', fall: 'kd_4', impact: 'kd_5', settle: 'kd_6', lying: 'kd_7' },
  wolf: { hit: 'wolf_walk_3', launch: 'wolf_jump_3', fall: 'wolf_jump_4', lying: 'wolf_jump_4', rise: 'wolf_jump_1' },
  heavyHitFrames: 6,       // pausa de impacto antes de salir despedido
  staggerFrames: 4,        // kd_2 al inicio del KNOCKBACK
  minKnockVx: 380, minKnockVz: 400,
  impactFrames: 7, settleFrames: 10,   // KNOCKDOWN (kd_5 → kd_6)
  groundFrames: 50,        // GROUND (kd_7 ≈ 900 ms del asset original)
  groundFriction: 3200,
  chainWindow: 90,         // frames para contar golpes encadenados
  invulnAfterGetUp: 22,
  /**
   * GET_UP PROVISIONAL: no existe asset de levantarse. Humano: kd_6 (medio incorporado) → jump_1 (agachado)
   * → idle. Sustituye este array por frames reales cuando existan (el estado ya está listo).
   */
  getUpHuman: [{ id: 'kd_6', f: 9 }, { id: 'jump_1', f: 9 }] as { id: string; f: number }[],
  getUpWolfFrames: 24,     // lobo: rotación procedural desde tumbado hasta erguido
};
