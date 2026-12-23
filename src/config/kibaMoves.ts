import { BOX_SCALE } from './gameConfig';
import { scaleBox, Timeline } from './kibaFrames';
import { KibaState, RelBox, HitLevel, ShakeDef } from './types';

// =====================================================================
//  FRAME DATA DEL COMBO DE KIBA  (frames de sim @60 Hz)
//
//  f = frames transcurridos desde el inicio del ataque (0 = primer frame).
//   startup  : f en [0, startup)                         -> aún no hay hitbox
//   active   : f en [startup, startup+active)            -> hitbox viva
//   recovery : f en [startup+active, total)              -> vulnerable, sin hitbox
//   comboWindow [a,b]   : si hay ataque en buffer y a<=f<=b, encadena al siguiente
//   moveCancelAt        : desde este f, mover/saltar cancela el recovery
//  Ajusta todo aquí; no hay números mágicos en el controlador.
// =====================================================================

export interface AttackDefinition {
  id: KibaState;
  /** Pose (frame de sprite) que se muestra durante todo el ataque. */
  animation: string;
  /** Opcional: [pose de startup, pose activa/recovery] (Hombre Lobo). Si falta se usa `animation`. */
  poses?: [string, string];
  /** Línea de tiempo por frame de ataque (arte nuevo): sustituye a `animation/poses` y desactiva la animación procedural. */
  anim?: Timeline;
  startup: number;
  active: number;
  recovery: number;
  damage: number;
  hitstun: number;
  hitstop: number;
  knockbackX: number;
  knockbackY: number;
  knockdown: boolean;
  level: HitLevel;
  shake: ShakeDef;
  comboWindow: [number, number];
  cancelInto: KibaState[];
  moveCancelAt: number;
  /** Paso adelante del propio ataque (evita ataques "clavados" y pies resbalando raro). */
  lunge: { speed: number; frames: number };
  /** Hitbox base (relativa a los pies, mirando a la derecha). */
  hitbox: RelBox;
  /** Opcional: hitbox por frame activo (índice 0 = primer frame activo). Sobrescribe `hitbox`. */
  hitboxByFrame?: RelBox[];
  /** Animación procedural sobre la pose única (anticipación -> golpe -> asentamiento). */
  visual: {
    anticipX: number; // px hacia atrás en startup
    anticipSquashY: number; // 1 = sin cambio
    strikeX: number; // px hacia delante en el primer frame activo
    strikeStretchX: number;
    strikeRot: number; // grados
    strikeLift: number; // px hacia arriba (rodillazo)
    blend: number; // frames de crossfade entre poses
  };
  /** Sonido/FX lógico (para cuando haya audio). */
  sfx: string;
  /**
   * VFX procedural opcional del ataque (se dispara al empezar la fase activa; solo donde aporta):
   *  trail  = estela corta siguiendo puño/pierna ('slash' blanca, 'electric' azul);
   *  arcs   = nº de arcos eléctricos pequeños (solo personajes eléctricos);
   *  len    = largo de la estela en px (por defecto FEEDBACK.trail.len).
   */
  fx?: { trail?: 'slash' | 'electric'; arcs?: number; len?: number };
}

export const ATTACKS: Record<string, AttackDefinition> = {
  ATTACK_1: {
    id: 'ATTACK_1',
    animation: 'combo_1', // jab rápido
    startup: 3, active: 3, recovery: 9,
    damage: 4, hitstun: 16, hitstop: 3,
    knockbackX: 130, knockbackY: 0, knockdown: false, level: 'light',
    shake: { amp: 0, frames: 0 },
    comboWindow: [5, 13], cancelInto: ['ATTACK_2'], moveCancelAt: 10,
    lunge: { speed: 230, frames: 5 },
    hitbox: { x: 38, w: 102, y: 120, h: 78 },
    visual: { anticipX: -10, anticipSquashY: 0.985, strikeX: 16, strikeStretchX: 1.035, strikeRot: 0, strikeLift: 0, blend: 2 },
    sfx: 'hit_light',
  },
  ATTACK_2: {
    id: 'ATTACK_2',
    animation: 'combo_2', // cross eléctrico
    startup: 4, active: 3, recovery: 11,
    damage: 5, hitstun: 18, hitstop: 4,
    knockbackX: 170, knockbackY: 0, knockdown: false, level: 'light',
    shake: { amp: 1.5, frames: 5 },
    comboWindow: [6, 15], cancelInto: ['ATTACK_3'], moveCancelAt: 12,
    lunge: { speed: 270, frames: 6 },
    hitbox: { x: 44, w: 109, y: 125, h: 84 },
    visual: { anticipX: -14, anticipSquashY: 0.98, strikeX: 22, strikeStretchX: 1.045, strikeRot: 1.5, strikeLift: 0, blend: 2 },
    sfx: 'hit_light',
  },
  ATTACK_3: {
    id: 'ATTACK_3',
    animation: 'combo_3', // rodillazo
    startup: 5, active: 3, recovery: 12,
    damage: 6, hitstun: 20, hitstop: 5,
    knockbackX: 210, knockbackY: 0, knockdown: false, level: 'medium',
    shake: { amp: 3, frames: 6 },
    comboWindow: [7, 17], cancelInto: ['ATTACK_4'], moveCancelAt: 14,
    lunge: { speed: 290, frames: 6 },
    hitbox: { x: 30, w: 84, y: 85, h: 110 },
    visual: { anticipX: -8, anticipSquashY: 0.975, strikeX: 14, strikeStretchX: 1.02, strikeRot: 0, strikeLift: 8, blend: 2 },
    sfx: 'hit_medium',
  },
  ATTACK_4: {
    id: 'ATTACK_4',
    animation: 'combo_4', // patada giratoria
    startup: 6, active: 4, recovery: 14,
    damage: 8, hitstun: 24, hitstop: 6,
    knockbackX: 340, knockbackY: 0, knockdown: false, level: 'heavy',
    shake: { amp: 5, frames: 8 },
    comboWindow: [9, 20], cancelInto: ['ATTACK_5'], moveCancelAt: 17,
    lunge: { speed: 250, frames: 7 },
    hitbox: { x: 55, w: 169, y: 135, h: 92 },
    hitboxByFrame: [
      { x: 40, w: 110, y: 130, h: 96 },
      { x: 55, w: 169, y: 135, h: 92 },
      { x: 55, w: 169, y: 135, h: 92 },
      { x: 45, w: 130, y: 130, h: 96 },
    ],
    visual: { anticipX: -12, anticipSquashY: 0.97, strikeX: 18, strikeStretchX: 1.05, strikeRot: -2.5, strikeLift: 0, blend: 3 },
    sfx: 'hit_heavy',
  },
  ATTACK_5: {
    id: 'ATTACK_5',
    animation: 'combo_5', // golpe eléctrico final
    startup: 7, active: 4, recovery: 22,
    damage: 14, hitstun: 42, hitstop: 12,
    knockbackX: 760, knockbackY: 540, knockdown: true, level: 'finisher',
    shake: { amp: 13, frames: 16 },
    comboWindow: [99, 99], cancelInto: [], moveCancelAt: 26,
    lunge: { speed: 210, frames: 6 },
    hitbox: { x: 20, w: 160, y: 0, h: 150 },
    visual: { anticipX: -26, anticipSquashY: 0.93, strikeX: 38, strikeStretchX: 1.07, strikeRot: 0, strikeLift: 0, blend: 3 },
    sfx: 'hit_finisher',
  },
};

export const ATTACK_ORDER: KibaState[] = ['ATTACK_1', 'ATTACK_2', 'ATTACK_3', 'ATTACK_4', 'ATTACK_5'];

export function attackTotal(a: AttackDefinition): number {
  return a.startup + a.active + a.recovery;
}

// Las cajas y offsets visuales de arriba están definidos a escala 0.5; se reescalan en
// proporción a la escala global de Kiba para que el alcance siga coincidiendo con el sprite.
for (const a of Object.values(ATTACKS)) {
  a.hitbox = scaleBox(a.hitbox);
  if (a.hitboxByFrame) a.hitboxByFrame = a.hitboxByFrame.map(scaleBox);
  a.visual.anticipX *= BOX_SCALE;
  a.visual.strikeX *= BOX_SCALE;
  a.visual.strikeLift *= BOX_SCALE;
}

// ---------------------------------------------------------------------
//  COMBO NUEVO de Kiba (pack kiba_basic_combo_v2: 5 poses de golpe, una por ataque).
//  Mismos datos de gameplay que ATTACKS (startup/active/recovery, hitbox, daño, ventanas); solo cambia el arte:
//   - sin animación procedural (visual a cero: el movimiento ya está dibujado en el PNG)
//   - startup muestra la pose del golpe ANTERIOR (guardia) y la pose del golpe aparece EXACTAMENTE al primer frame activo
//   => ninguna hitbox viva en un frame que no golpea visualmente.
// ---------------------------------------------------------------------
/** VFX por golpe del combo de Kiba (solo donde aporta). Los golpes 3 y 4 traen
 *  el suyo en su propia definición eléctrica, más abajo. */
const KIBA_ATTACK_FX: Record<string, AttackDefinition['fx']> = {
  ATTACK_2: { trail: 'electric', arcs: 2, len: 120 },
};
export const KIBA_ATTACKS: Record<string, AttackDefinition> = {};
ATTACK_ORDER.forEach((id, i) => {
  const a = ATTACKS[id];
  const cur = `k_combo_${i + 1}`;
  const prev = i === 0 ? cur : `k_combo_${i}`;
  KIBA_ATTACKS[id] = {
    ...a, animation: cur, poses: undefined,
    anim: i === 0 ? [[cur, 0]] : [[prev, 0], [cur, a.startup]],
    visual: { anticipX: 0, anticipSquashY: 1, strikeX: 0, strikeStretchX: 1, strikeRot: 0, strikeLift: 0, blend: 2 },
    fx: KIBA_ATTACK_FX[id],
  };
});

// ---------------------------------------------------------------------
//  GOLPES 3 y 4 ELÉCTRICOS  (pack kiba_electric_attacks, 4 frames dibujados
//  cada uno; integrados con tools/integrate_kiba_electric.py).
//
//  La cadena de Kiba pasa a ser de CUATRO golpes:
//      ATTACK_1 (jab) → ATTACK_2 (cross) → PUÑO ELÉCTRICO → PATADA ELÉCTRICA
//  Los dos primeros no se tocan. El cuarto es el FINISHER y cierra la cadena
//  (cancelInto vacío), así que ATTACK_5 ya no forma parte del combo de Kiba
//  —sigue definido en ATTACKS para el resto de personajes/usos—.
//
//  Regla de oro del arte nuevo (la misma que el combo actual): la pose del
//  golpe entra EXACTAMENTE en el primer frame activo, de modo que nunca hay
//  una hitbox viva en un frame que todavía no golpea visualmente.
//      puño : 01 prep (f0) · 02 carga (f3) · 03 IMPACTO (f6 = startup) · 04 follow-through (f10)
//      patada: 01 prep (f0) · 02 rodilla (f4) · 03 IMPACTO (f8 = startup) · 04 recuperación (f13)
//
//  Los rangos de hitstop y shake los acota config/feedback.ts por nivel de golpe
//  (heavy 67–90 ms / finisher 83–110 ms), así que aquí se usan valores dentro
//  de su rango: lo que se escribe es lo que se siente.
// ---------------------------------------------------------------------
const NO_PROC = { anticipX: 0, anticipSquashY: 1, strikeX: 0, strikeStretchX: 1, strikeRot: 0, strikeLift: 0, blend: 2 };

/** GOLPE 3 — PUÑO ELÉCTRICO. Pega fuerte (heavy) pero NO derriba: deja al enemigo en pie para rematar. */
KIBA_ATTACKS.ATTACK_3 = {
  id: 'ATTACK_3',
  animation: 'k_epunch_3',
  anim: [['k_epunch_1', 0], ['k_epunch_2', 3], ['k_epunch_3', 6], ['k_epunch_4', 10]],
  startup: 6, active: 4, recovery: 13,
  damage: 9, hitstun: 26, hitstop: 5,
  knockbackX: 300, knockbackY: 0, knockdown: false, level: 'heavy',
  shake: { amp: 5, frames: 8 },
  comboWindow: [8, 19], cancelInto: ['ATTACK_4'], moveCancelAt: 17,
  lunge: { speed: 310, frames: 6 },
  hitbox: { x: 46, w: 152, y: 112, h: 92 },
  // el brazo se estira: el alcance crece con el golpe y se recoge en el último frame activo
  hitboxByFrame: [
    { x: 40, w: 118, y: 116, h: 88 },
    { x: 46, w: 152, y: 112, h: 92 },
    { x: 46, w: 152, y: 112, h: 92 },
    { x: 42, w: 132, y: 114, h: 90 },
  ],
  visual: { ...NO_PROC },
  sfx: 'hit_heavy',
  fx: { trail: 'electric', arcs: 3, len: 165 },
};

/** GOLPE 4 — PATADA ELÉCTRICA. FINISHER: derribo, knockback largo y el impacto más contundente del combo. */
KIBA_ATTACKS.ATTACK_4 = {
  id: 'ATTACK_4',
  animation: 'k_ekick_3',
  anim: [['k_ekick_1', 0], ['k_ekick_2', 4], ['k_ekick_3', 8], ['k_ekick_4', 13]],
  startup: 8, active: 5, recovery: 20,
  damage: 15, hitstun: 40, hitstop: 7,
  // knockdown + nivel finisher: los enemigos normales caen y los resistentes (kbMul)
  // sólo caen porque es finisher, que es la excepción que ya contempla Enemy.receiveHit.
  // Los JEFES no se ven afectados: Boss/Hercules tienen su propio receiveHit, que
  // ignora `knockdown` y acumula poise/stagger. No se fuerza a nadie a caer.
  knockbackX: 700, knockbackY: 470, knockdown: true, level: 'finisher',
  shake: { amp: 9, frames: 12 },
  comboWindow: [99, 99], cancelInto: [], moveCancelAt: 25,
  lunge: { speed: 265, frames: 7 },
  hitbox: { x: 44, w: 196, y: 104, h: 122 },
  // la pierna sube y se extiende: caja alta al inicio, larguísima en el pico
  hitboxByFrame: [
    { x: 30, w: 120, y: 120, h: 130 },
    { x: 44, w: 196, y: 104, h: 122 },
    { x: 44, w: 196, y: 104, h: 122 },
    { x: 40, w: 168, y: 100, h: 118 },
    { x: 34, w: 130, y: 96, h: 112 },
  ],
  visual: { ...NO_PROC },
  sfx: 'hit_finisher',
  fx: { trail: 'electric', arcs: 5, len: 205 },
};

// Las cajas de los dos golpes nuevos se definieron a escala 0.5, igual que el
// resto de la tabla: se reescalan aquí porque no pasaron por el bucle de ATTACKS.
for (const id of ['ATTACK_3', 'ATTACK_4'] as const) {
  const a = KIBA_ATTACKS[id];
  a.hitbox = scaleBox(a.hitbox);
  if (a.hitboxByFrame) a.hitboxByFrame = a.hitboxByFrame.map(scaleBox);
}

// La cadena de Kiba acaba en la patada: ATTACK_5 deja de formar parte de su tabla
// (el Hombre Lobo usa WOLF_ATTACKS y los demás personajes sus propias tablas, así
// que esto no afecta a nadie más). Si algún día vuelve, basta con reactivarlo en
// cancelInto del golpe 4.
delete KIBA_ATTACKS.ATTACK_5;

/** Longitud real de la cadena de Kiba (el combo termina en la patada eléctrica). */
export const KIBA_COMBO_LEN = 4;
