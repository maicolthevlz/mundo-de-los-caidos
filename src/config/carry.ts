import type { PropFamily } from '../world/envConfig';

// =====================================================================
//  OBJETOS PESADOS: levantar, sostener y lanzar (barriles, bidones, cajas).
//  Un solo sitio de tuning. Unidades: px, px/s, px/s², ticks @60 Hz.
//
//  La masa cambia TODO el gesto: cuánto tarda Kiba en levantarlo y en
//  lanzarlo, lo lejos y alto que vuela, cómo cae y qué hace al chocar.
//  · metal (barril, bidón): rebota con un golpe sordo, RUEDA por el asfalto
//    y sigue arrollando enemigos hasta que la fricción lo para.
//  · madera (caja): vuela más rápido y se hace astillas al primer golpe
//    fuerte (enemigo o suelo).
// =====================================================================

export type CarryMaterial = 'metal' | 'wood';

export interface CarrySpec {
  /** 1 = referencia (bidón). Escala los tiempos de Kiba y la gravedad del vuelo. */
  mass: number;
  material: CarryMaterial;
  /** Velocidad de salida al lanzarlo (horizontal y vertical). */
  throwVx: number; throwVz: number;
  gravity: number;
  /** Restitución vertical al botar contra el suelo. */
  bounce: number;
  /** Fricción en el suelo: baja = rueda; alta = se arrastra y se para. */
  friction: number;
  /** Velocidad de choque contra el suelo que lo rompe (Infinity = no se rompe al caer). */
  shatterSpeed: number;
  /** Se rompe al golpear al primer enemigo. */
  shatterOnHit: boolean;
  damage: number;
  /** Empuje sobre el enemigo golpeado. */
  kbX: number; kbY: number;
  /** Giro visual en vuelo (rad por px recorrido). */
  spin: number;
}

export const CARRY: Partial<Record<PropFamily, CarrySpec>> = {
  barrel: {
    mass: 1.3, material: 'metal', throwVx: 880, throwVz: 360, gravity: 3000, bounce: 0.34, friction: 420,
    shatterSpeed: Infinity, shatterOnHit: false, damage: 14, kbX: 560, kbY: 320, spin: 0.011,
  },
  drum: {
    mass: 1, material: 'metal', throwVx: 960, throwVz: 390, gravity: 2850, bounce: 0.38, friction: 380,
    shatterSpeed: Infinity, shatterOnHit: false, damage: 12, kbX: 520, kbY: 300, spin: 0.013,
  },
  crate_wood: {
    mass: 0.85, material: 'wood', throwVx: 1040, throwVz: 420, gravity: 2700, bounce: 0.16, friction: 2600,
    shatterSpeed: 560, shatterOnHit: true, damage: 12, kbX: 480, kbY: 280, spin: 0.009,
  },
};

export const CARRY_RULES = {
  /** Distancia máxima delante de Kiba (centro a centro) y tolerancia en profundidad para alcanzarlo. */
  reach: 210, minReach: 30, depth: 50,
  /** Ticks de levantamiento y de lanzamiento para masa 1 (se escalan con la masa). */
  liftTicks: 24, throwTicks: 22,
  /** Tick del lanzamiento en que se suelta (proporción de throwTicks: coincide con el evento "release" del dibujo). */
  releaseAt: 0.36,
  /** Altura de las manos sobre los pies al sostenerlo y avance delante del pecho (px mundo). */
  holdZ: 92, holdAhead: 34,
  /** Velocidad por debajo de la cual el objeto deja de rodar y vuelve a ser un obstáculo. */
  settleSpeed: 45,
  /** Congelación del objeto al arrollar a alguien (ticks). */
  hitFreeze: 5,
  /** Tiempo máximo sosteniéndolo antes de soltarlo por cansancio (ticks). */
  maxHold: 300,
};
