// =====================================================================
//  CONTROLES CENTRALIZADOS. Nada de teclas "a fuego" en el resto del código:
//  cambia aquí y listo. Las teclas son KeyboardEvent.code; el mando usa el
//  mapeo estándar (0=A/Cruz, 1=B/Círculo, 2=X/Cuadrado, 3=Y/Triángulo,
//  4=L1, 5=R1, 6=L2, 7=R2).
// =====================================================================

export type Action = 'attack' | 'jump' | 'special' | 'super1' | 'super2' | 'transform' | 'grab' | 'dash' | 'overdrive';

export const CONTROLS = {
  /** Movimiento (nombres de tecla de Phaser). */
  move: {
    left: ['LEFT', 'A'],
    right: ['RIGHT', 'D'],
    up: ['UP', 'W'],
    down: ['DOWN', 'S'],
  },
  /** Acciones (KeyboardEvent.code). */
  keys: {
    attack: ['KeyJ', 'KeyZ', 'Enter'],
    jump: ['KeyK', 'KeyX', 'Space'],
    /** Especial contextual: neutro=Flash Fang · Arriba=Thunder Rising · Abajo=Volt Breaker · aire=Raijin Dive. */
    special: ['KeyL', 'KeyC'],
    /** Super 1: Lightning Execution. */
    super1: ['KeyU', 'KeyV'],
    /** Super 2: Wrath of the Storm. */
    super2: ['KeyI', 'KeyB'],
    /** Transformar / volver a humano (temporal). */
    transform: ['KeyT'],
    /** Agarrar (cerca de un enemigo) · con arma: lanzarla. Dentro del agarre: lanzar. */
    grab: ['KeyO', 'KeyE'],
    /** Carrera (también: pulsar dos veces ←/→). Con ataque: RUN ATTACK. */
    dash: ['KeyP', 'ShiftLeft', 'ShiftRight'],
    /** OVERDRIVE: sólo hace algo con la barra llena (progression/combat.ts). */
    overdrive: ['KeyQ', 'KeyF'],
  } as Record<Action, string[]>,
  pad: {
    attack: [2],
    jump: [0],
    special: [3],
    super1: [5],
    super2: [7],
    transform: [4],
    grab: [1],
    dash: [6],
    overdrive: [8],
  } as Record<Action, number[]>,
  /** Umbral de dirección vertical para elegir Thunder Rising / Volt Breaker. */
  specialDirThreshold: 0.4,
};

export const ACTIONS: Action[] = ['attack', 'jump', 'special', 'super1', 'super2', 'transform', 'grab', 'dash', 'overdrive'];
/** Doble pulsación de dirección = carrera (ms). */
export const DOUBLE_TAP_MS = 260;
