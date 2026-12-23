import type { HitData, HitLevel } from './types';

// =====================================================================
//  COMBAT FEEDBACK — UN solo sitio para afinar el "juice" del combate.
//  Todo se expresa en MILISEGUNDOS / px reales y se convierte a frames de sim (60 Hz) al usarse.
//  Lo leen: core/combatPhysics (hitstop), WorldScene.resolveHits (shake/sparks/slow-mo), Enemy/Kiba (flash),
//  core/CameraRig (límites del shake) y core/Effects (variantes de chispas / trails).
// =====================================================================
export const FRAME_MS = 1000 / 60;
const toFrames = (ms: number) => Math.max(1, Math.round(ms / FRAME_MS));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export const FEEDBACK = {
  /**
   * HITSTOP del ATACANTE (ms). El valor `hitstop` de cada ataque (en frames) se respeta pero se acota al rango de su nivel:
   * así un golpe ligero nunca congela como uno pesado, y los finishers quedan claramente por encima.
   */
  hitstopMs: {
    light: [33, 45], medium: [50, 65], heavy: [67, 90], finisher: [83, 110],
  } as Record<HitLevel, [number, number]>,
  kibaImpact: {
    light: { stop: 3, amp: 1.2, frames: 4 },
    medium: { stop: 4, amp: 2, frames: 5 },
    heavy: { stop: 5, amp: 3, frames: 6 },
    finisher: { stop: 6, amp: 4, frames: 6 },
  },
  /** SUPER / impacto extremo: golpes con `super: true` ignoran el rango del nivel y usan este (ms). */
  superHitstopMs: [50, 230] as [number, number],
  /** La VÍCTIMA se congela un poco más que el atacante (se siente el "crunch"). */
  victimBonusMs: { light: 0, medium: 17, heavy: 17, finisher: 17 } as Record<HitLevel, number>,
  /** Extra al rematar. */
  killBonusMs: 83,
  /** Tope absoluto de cualquier hitstop (ms): evita acumulaciones incorrectas. */
  maxMs: 300,

  /** CAMERA SHAKE por nivel (px / frames de sim). Un golpe con valores propios se acota a este rango. */
  shake: {
    light: { amp: [0, 0.8], frames: [2, 4] },
    medium: { amp: [1, 3], frames: [3, 6] },
    heavy: { amp: [3, 6], frames: [5, 9] },
    finisher: { amp: [6, 9], frames: [8, 12] },
    super: { amp: [8, 14], frames: [12, 18] },
  } as Record<HitLevel | 'super', { amp: [number, number]; frames: [number, number] }>,
  /** Shakes simultáneos máximos (el más débil se descarta) y amplitud total máxima (px). Android: nada de mareo. */
  shakeMaxConcurrent: 3,
  shakeMaxAmp: 14,
  /** Multiplicador de shake por calidad visual. */
  shakeByQuality: { low: 0.6, medium: 0.85, high: 1 } as Record<string, number>,

  /** IMPACT FLASH blanco sobre la víctima (ms). */
  flashMs: { light: 33, medium: 40, heavy: 50, finisher: 50 } as Record<HitLevel, number>,

  /**
   * KNOCKBACK: categorías reutilizables (px/s). `kbX` empuje horizontal, `kbY` lanzamiento, `knockdown` derriba.
   * Úsalas al definir ataques: `...KNOCKBACK.heavy`. `knockbackMul` re-escala una categoría entera sin tocar ataques.
   */
  knockback: {
    light: { kbX: 130, kbY: 0, knockdown: false },
    medium: { kbX: 220, kbY: 0, knockdown: false },
    heavy: { kbX: 340, kbY: 0, knockdown: false },
    launch: { kbX: 80, kbY: 640, knockdown: false },
    knockdown: { kbX: 700, kbY: 480, knockdown: true },
  },
  knockbackMul: { light: 1, medium: 1, heavy: 1, launch: 1, knockdown: 1 },

  /** SUPER: configuración independiente del ataque normal. */
  super: {
    /** Cámara lenta (time scale) al conectar el golpe final de un super. */
    slowmo: { frames: 16, scale: 0.35 },
    /** Flash de pantalla (alpha, ms) SOLO en golpes super finisher. */
    screenFlash: { alpha: 0.35, ms: 120 },
  },

  /** CHISPAS: paleta de ataques físicos normales (amarillo / blanco / amarillo-naranja) y nº de variantes de forma. */
  sparkPalette: [0xffffff, 0xffe27a, 0xffb347],
  sparkVariants: 4,

  /** TRAILS de ataque (ms de vida) y largo base (px). */
  trail: { ms: 150, len: 130 },
} as const;

/** Hitstop del atacante en frames de sim. */
export function attackerHitstop(h: HitData, scale = 1): number {
  if (h.kibaImpact) return FEEDBACK.kibaImpact[h.level].stop;
  const [lo, hi] = h.super ? FEEDBACK.superHitstopMs : FEEDBACK.hitstopMs[h.level];
  const wanted = h.hitstop * FRAME_MS;
  return Math.min(toFrames(FEEDBACK.maxMs), toFrames(clamp(wanted, lo, hi) * scale));
}

/** Hitstop de la víctima en frames de sim (atacante + bonus; más si muere). */
export function victimHitstopFrames(h: HitData, scale: number, kill: boolean): number {
  if (h.kibaImpact) return FEEDBACK.kibaImpact[h.level].stop;
  const ms = clamp(h.hitstop * FRAME_MS, ...(h.super ? FEEDBACK.superHitstopMs : FEEDBACK.hitstopMs[h.level]));
  return Math.min(toFrames(FEEDBACK.maxMs), toFrames(ms * scale + FEEDBACK.victimBonusMs[h.level] + (kill ? FEEDBACK.killBonusMs : 0)));
}

/** Shake acotado al nivel del golpe (amp en px, frames de sim). */
export function shakeFor(h: HitData): { amp: number; frames: number } {
  if (h.kibaImpact) return FEEDBACK.kibaImpact[h.level];
  const S = FEEDBACK.shake[h.super ? 'super' : h.level];
  return { amp: clamp(h.shake.amp, S.amp[0], S.amp[1]), frames: Math.round(clamp(h.shake.frames, S.frames[0], S.frames[1])) };
}

export function kibaStrikeImpact(hit: HitData): HitData {
  if (hit.super) return hit;
  const groundedStrike = !hit.ground && !hit.knockdown && hit.knockbackY === 0;
  return {
    ...hit,
    kibaImpact: true,
    knockbackX: groundedStrike ? clamp(hit.knockbackX, 110, 220) : hit.knockbackX,
  };
}

/** Frames de flash blanco de la víctima. */
export const flashFrames = (level: HitLevel): number => Math.max(1, Math.round(FEEDBACK.flashMs[level] / FRAME_MS));

/** Multiplicador de knockback según la categoría del golpe (LIGHT / MEDIUM / HEAVY / LAUNCH / KNOCKDOWN). */
export function knockbackScale(level: HitLevel, kbY: number, knockdown: boolean): number {
  const cat = knockdown ? 'knockdown' : kbY >= 400 ? 'launch' : level === 'light' ? 'light' : level === 'medium' ? 'medium' : 'heavy';
  return FEEDBACK.knockbackMul[cat];
}
