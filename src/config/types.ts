// Tipos compartidos de combate.

export type Facing = 1 | -1;

/** Caja en coordenadas de mundo. x0/x1 horizontales; b/t = altura absoluta (suelo=0, incluye z). */
export interface Box {
  x0: number;
  x1: number;
  b: number;
  t: number;
}

/** Caja relativa a los pies, mirando a la DERECHA. x = desplazamiento hacia delante del pivote. */
export interface RelBox {
  x: number; // borde cercano (hacia delante; negativo = detrás)
  w: number;
  y: number; // altura del borde inferior sobre el suelo
  h: number;
}

export type HitLevel = 'light' | 'medium' | 'heavy' | 'finisher';

export interface ShakeDef {
  amp: number; // px
  frames: number;
}

export interface HitData {
  /** Shared impact timing for a connected non-super Kiba strike. */
  kibaImpact?: boolean;
  /** Layered guard feedback already rendered at the shield contact. */
  guardFxHandled?: boolean;
  /** Visual identity only; does not apply gameplay statuses or alter damage. */
  vfxElement?: 'electric'|'fire'|'void'|'divine'|'physical';
  statuses?:import('../progression/types').StatusId[];
  /** Optional elemental identity used by shared visual reactions. */
  fire?:boolean;
  damage: number;
  hitstun: number;
  hitstop: number;
  knockbackX: number; // px/s, en dirección del atacante
  knockbackY: number; // px/s hacia arriba (lanzamiento)
  knockdown: boolean;
  level: HitLevel;
  shake: ShakeDef;
  dir: 1 | -1;
  /** Punto de impacto para el FX. */
  px: number;
  py: number; // altura
  attackId: string;
  /** Golpe radial: el empuje se aleja del atacante (en vez de seguir su orientación). */
  radial?: boolean;
  /** FX de impacto azul (especiales y supers: la electricidad es SIEMPRE azul). */
  fxBlue?: boolean;
  /** FX de zarpazo (Hombre Lobo): sin electricidad. */
  claw?: boolean;
  /** FX de cadena/metal (Soren). */
  metal?: boolean;
  /** Golpe contra enemigo tumbado (ataque de suelo). */
  ground?: boolean;
  /** Golpe de SUPER / impacto extremo: usa la configuración de feedback propia (hitstop/shake/slow-mo mayores). */
  super?: boolean;
}

/** Estados de Kiba. Los marcados (futuro) tienen hueco en la arquitectura pero sin comportamiento aún. */
export type KibaState =
  | 'IDLE'
  | 'WALK'
  | 'JUMP_START'
  | 'JUMP'
  | 'FALL'
  | 'LAND'
  | 'ATTACK_1'
  | 'ATTACK_2'
  | 'ATTACK_3'
  | 'ATTACK_4'
  | 'ATTACK_5'
  | 'HIT'
  | 'HEAVY_HIT'
  | 'KNOCKBACK'
  | 'KNOCKDOWN'
  | 'GROUND'
  | 'GET_UP'
  | 'TRANSFORM'
  | 'DEAD'
  // --- preparados para próximas iteraciones ---
  | 'RUN'
  | 'DASH'
  | 'HEAVY_ATTACK'
  | 'AIR_ATTACK'
  | 'GRAB'
  | 'SPECIAL'
  | 'AIR_SPECIAL'
  | 'SUPER'
  | 'SUPER_RECOVERY'
  | 'ULTIMATE';

export type EnemyState = 'IDLE' | 'APPROACH' | 'POSITION' | 'ATTACK' | 'HIT' | 'KNOCKDOWN' | 'DEAD' | 'ENTER' | 'GRABBED';
/** Cómo entra un enemigo a la escena (EnemySpawner). */
export type EntryKind = 'edge' | 'behind' | 'door' | 'drop' | 'leap' | 'smoke' | 'smash' | 'rise' | 'special';
