import type { SfxKind } from '../core/Sfx';
import type { Material } from './art/svgKit';
import type { ElevatorDef } from './ElevatorRide';
import type { LavaAscentDef } from './LavaAscent';

// =====================================================================
//  Operación Campaña Legendaria · datos de las secciones jugables.
//  Cero lógica: plataformas, fosos, agua, mecanismos y acertijos por nivel.
//  Todas las medidas son VIRTUALES (px de mundo): no dependen del arte.
//  Unidades: x = avance, y = profundidad del suelo (FLOOR.top..bottom), z/top = altura.
// =====================================================================

/** Movimiento cíclico (seno) de una plataforma: desplazamiento máximo en cada eje y periodo en ms. */
export interface PlatformMotion { dx?: number; dy?: number; dz?: number; period: number; phase?: number }

export interface PlatformDef {
  id: string;
  /** Borde izquierdo y ancho (px). */
  x: number; w: number;
  /** Profundidad que cubre la superficie (y0 < y1). */
  y0: number; y1: number;
  /** Cota de la superficie (px sobre el suelo). */
  top: number;
  material: Material;
  /** Losa suspendida (se pasa por debajo; grosor `thick`). Sin ella es un bloque macizo hasta el suelo. */
  floating?: boolean;
  thick?: number;
  motion?: PlatformMotion;
  /** Oculta hasta que un acertijo la active (`{ platform: id }`): emerge desde `top - rise`. */
  hidden?: boolean;
  rise?: number;
  /** Barandilla en el borde: impide salir (o pasarse en un salto) por ese lado de la superficie. Solo actúa por encima de su cota. */
  rail?: 'left' | 'right' | 'both';
  /** Intermitente (ventanas temporales, suelo dimensional): visible `on` ms, ausente `off` ms; parpadea antes de irse. */
  blink?: { on: number; off: number; phase?: number };
  /** Se desmorona tras `crumble` ms con el protagonista encima (tiembla antes); reaparece a los `respawn` ms (0 = nunca). */
  crumble?: number; respawn?: number;
  /** Se hunde mientras se pisa (px/s, hasta `sinkMax` px) y recupera su cota al quedar libre. */
  sink?: number; sinkMax?: number;
  /**
   * Placa de hielo (lago congelado): `hp` golpes de carga (aterrizajes fuertes, peso de pesados) hasta romperse;
   * fracturada (vida 1) se hunde si se permanece encima. `thick` = hielo grueso que nunca se rompe (ruta segura).
   * Se recongela a los `refreeze` ms: nunca deja el paso bloqueado.
   */
  ice?: { hp: number; thick?: boolean; refreeze?: number };
}

export type PitKind = 'water' | 'void' | 'lava' | 'crevasse';
/** Hueco en el suelo: caer dentro = daño + reaparición en la última posición segura. */
export interface PitDef {
  id: string;
  x0: number; x1: number; y0: number; y1: number;
  kind: PitKind;
  damage: number;
  /** Corriente que arrastra lo que cae (px/s, solo visual del agua). */
  flow?: number;
  /** Inactivo hasta que una secuencia lo active (p. ej. el pozo de lava). */
  off?: boolean;
}

/** Hoja de compuerta en la pared del fondo (visual + opcionalmente bloqueo de paso). */
export interface GateDef {
  id: string;
  x: number;
  /** Línea de apoyo del marco (normalmente FLOOR.top: pared del fondo). */
  y: number;
  /** Estado inicial y estado al resolverse el acertijo. */
  start: 'open' | 'closed';
  /** Si bloquea el paso en X mientras esté cerrada (todo el fondo del suelo). */
  blocks?: boolean;
}

export type MechanismKind = 'valve' | 'lever' | 'crystal' | 'statue' | 'mirror' | 'rune' | 'wall';
export interface MechanismDef {
  id: string;
  kind: MechanismKind;
  x: number; y: number;
  /** Plataforma sobre la que se apoya (su cota pasa a ser la base del mecanismo). */
  on?: string;
  /** Texto corto que se muestra al activarlo. */
  label?: string;
  /** Posiciones (cristal, estatua, espejo, runa: ciclan; muro: golpes + 1) y la correcta. */
  positions?: number; target?: number; start?: number;
}

export type PuzzleEffect =
  | { gate: string; to: 'open' | 'closed' }
  | { drain: string }
  | { platform: string }
  | { banner: string }
  | { sfx: SfxKind }
  | { shake: number }
  /** Recompensa: fragmentos (tienda) y/o un objeto en el suelo. */
  | { reward: { shards?: number; pickup?: import('../arcade/loot').PickupId; x: number; y: number } }
  /** Desplaza una plataforma (gravedad localizada, contrapesos, ruinas que se recolocan). */
  | { move: string; dx?: number; dtop?: number; ms?: number };

export interface PuzzleDef {
  id: string;
  /** Mecanismos que tienen que estar activos (en cualquier orden, salvo `ordered`). */
  needs: string[];
  /** Orden obligatorio: un mecanismo fuera de orden reinicia el acertijo con aviso (nunca bloquea). */
  ordered?: boolean;
  effects: PuzzleEffect[];
  /** Placa de pista: recurso de arte + posición; sus pilotos muestran el progreso. */
  hint?: { art: string; x: number; y: number; lamps: [number, number][]; /** Dibuja sobre la losa la posición objetivo de cada pieza. */ targets?: boolean };
}

/**
 * Zona de cámara vertical: dentro de [x0, x1] la cámara sigue la altura del protagonista (anticipa lo que hay
 * arriba al subir y lo de abajo al caer). Fuera de ella vuelve sola la cámara terrestre.
 */
export interface CameraZone { id?: string; /** Desactivada hasta que una secuencia la active. */ off?: boolean; x0: number; x1: number; /** Scroll vertical mínimo (más alto que se puede ver). */ minScrollY: number; /** Px de pantalla bajo el protagonista que se reservan para ver lo de arriba (anticipación). */ lead?: number }

/** Emboscada: al cruzar `x`, aparecen enemigos (p. ej. emergiendo del agua con la entrada 'rise'). */
export interface AmbushDef { id: string; x: number; spawns: { kind: import('../config/enemyDefs').EnemyId; x: number; y: number; entry: import('../config/types').EntryKind }[] }

export interface CampaignSection {
  level: number;
  id: string;
  name: string;
  /** Tramo del nivel que ocupa (para matrices de sectores e inventario). */
  x0: number; x1: number;
  platforms?: PlatformDef[];
  pits?: PitDef[];
  gates?: GateDef[];
  mechanisms?: MechanismDef[];
  puzzles?: PuzzleDef[];
  elevators?: ElevatorDef[];
  cameraZones?: CameraZone[];
  lavaAscents?: LavaAscentDef[];
  /** Persecuciones horizontales (avalancha). */
  avalanches?: import('./AvalancheRun').AvalancheDef[];
  /** Bestias de campaña (arena con cámara fija). */
  beasts?: import('./BeastFight').BeastDef[];
  ambushes?: AmbushDef[];
}
