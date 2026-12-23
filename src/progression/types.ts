import type { HitLevel } from '../config/types';

// =====================================================================
//  CAPA DE PROGRESIÓN — tipos compartidos. TODO es data-driven: aquí sólo
//  se describe la FORMA de los datos; los valores viven en data.ts y la
//  lógica en status.ts / runtime.ts. Ninguna escena conoce estos efectos.
// =====================================================================

export type StatusId = 'electrified' | 'burning' | 'slowed' | 'timeMarked' | 'voidMarked'
  // --- CONTROL. Los aplican sobre todo los ENEMIGOS (caster, support), no el jugador.
  | 'frozen' | 'cursed' | 'bound';

/** Definición de un estado elemental. Duraciones en ms de juego. */
export interface StatusDef {
  id: StatusId;
  name: string;
  /** Icono del HUD: texto corto (el arte definitivo lo sustituye sin tocar lógica). */
  icon: string;
  color: number;
  durationMs: number;
  maxStacks: number;
  /** Daño recibido ×(1 + mul*stacks) mientras dura. */
  damageTakenMul?: number;
  /** Velocidad ×(1 - mul*stacks). Se acota para que nunca deje a nadie clavado. */
  slowMul?: number;
  /** Resistencia al stagger ×(1 - mul*stacks). */
  staggerResistMul?: number;
  /** Daño por segundo (Burning). */
  dps?: number;
}

export type MarkTrigger = 'PLAYER_DAMAGE_RECEIVED' | 'PERFECT_DODGE' | 'ENEMY_KILLED';

/** MARCA DIVINA: un único modificador fuerte que cambia el estilo de juego. */
export interface MarkDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  sourceGod: string;
  rarity: 'comun' | 'rara' | 'divina';
  trigger: MarkTrigger;
  /** Acumulaciones: cuánto daño añade cada una y cuántas caben. */
  damagePerStack: number;
  maxStacks: number;
  durationMs: number;
  /** Refresco parcial al volver a activarse (fracción de durationMs). */
  refreshFrac: number;
  /** ms mínimos entre dos acumulaciones (evita farmear golpes seguidos). */
  internalCooldownMs: number;
  /** Daño mínimo que cuenta como golpe real (ignora chip damage). */
  minDamage: number;
  /** Curarse quita estas acumulaciones. */
  stacksLostOnHeal: number;
  /** Bonus extra de stagger por acumulación. */
  staggerPerStack?: number;
  vfx?: string;
  sfx?: string;
}

export type BlessingId =
  | 'bless_buddha_sight' | 'bless_zeus_favor' | 'bless_hercules_might'
  | 'bless_susanoo_echo' | 'bless_hell_heart' | 'bless_void_step';

/** BENDICIÓN: ventaja moderada y acotada. Se equipan 2. */
export interface BlessingDef {
  id: BlessingId;
  name: string;
  desc: string;
  icon: string;
  sourceGod: string;
  /** Efectos declarativos; el runtime los lee, no hay código por bendición en las escenas. */
  fx: {
    /** Ventana extra de esquiva perfecta (ms). */
    dodgeWindowMs?: number;
    /** Telegrafías enemigas más visibles (0–1). */
    telegraphBoost?: number;
    /** Energía extra ganada con golpes eléctricos (×). */
    electricEnergyMul?: number;
    /** Duración extra de Electrified (×). */
    electrifiedDurationMul?: number;
    /** Poise/stagger infligido (×). */
    staggerMul?: number;
    /** Daño contra destruibles (×). */
    propDamageMul?: number;
    /** Resistencia al empuje recibido (0–1 = fracción anulada). */
    knockbackResist?: number;
    /** Tras esquiva perfecta: alcance y daño del siguiente pesado. */
    afterDodge?: { rangeMul: number; damageMul: number; cooldownMs: number };
    /** Con HP bajo (<= hpUnder): daño recibido ×(1 - reduce). */
    lowHp?: { hpUnder: number; reduce: number };
    /** Esquiva perfecta devuelve energía. */
    dodgeEnergy?: { amount: number; cooldownMs: number };
  };
}

/** Tope global anti-abuso: ningún apilado puede pasar de aquí. */
export const PROGRESSION_CAPS = {
  /** Multiplicador máximo de daño saliente por TODA la capa de progresión. */
  outgoingDamage: 1.45,
  /** Reducción máxima de daño recibido. */
  incomingReduce: 0.35,
  /** Ralentización máxima aplicable a un enemigo. */
  slow: 0.45,
  /** Resistencia de los jefes a los estados (fracción de duración que aplican). */
  bossStatusResist: 0.4,
};

export type { HitLevel };
