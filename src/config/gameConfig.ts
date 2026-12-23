import SCALE from './scaleConfig.json';

// =====================================================================
//  Configuración global. TODO el "feel" de Kiba vive aquí o en kibaMoves.ts.
//  Unidades: px de mundo (1920x1080), tiempos en FRAMES de simulación @60 Hz,
//  velocidades en px/s, aceleraciones en px/s².
// =====================================================================

export const GAME_W = 1920;
export const GAME_H = 1080;
export const SIM_HZ = 60;
export const TICK = 1 / SIM_HZ;
export const TICK_MS = 1000 / SIM_HZ;

/** Banda jugable (coordenada Y = profundidad). */
export const FLOOR = {
  top: 770,
  bottom: 1018,
  /** Tolerancia de profundidad para que un golpe conecte. */
  hitDepth: 38,
  /** Margen lateral respecto al borde de cámara. */
  edgePad: 70,
};

/**
 * UNA escala global para Kiba (vive en scaleConfig.json, compartida con tools/prep_assets.py).
 * Todas las animaciones (idle, walk, ataques, salto, especiales, supers) se dibujan a esta
 * misma escala base; scaleConfig.norm solo compensa diferencias de tamaño del ARTE entre packs.
 */
export const KIBA_SCALE: number = SCALE.kibaScale;
/** Las cajas de golpe/daño se definieron con KIBA_SCALE=0.5: se reescalan en proporción. */
export const BOX_SCALE = KIBA_SCALE / 0.5;

export const KIBA = {
  maxHp: 100,

  // --- Movimiento (rápido y sin sensación de hielo) ---
  speedX: 480,
  speedY: 310,
  accel: 8200,
  decel: 12500,
  /** Fracción de la velocidad máxima aplicada al instante al empezar a andar. */
  startKick: 0.5,
  /** px recorridos por ciclo completo de 5 frames de walk (sincroniza pies con suelo). */
  walkStride: Math.round(235 * BOX_SCALE),
  /** Velocidad por debajo de la cual WALK vuelve a IDLE. */
  walkStopSpeed: 28,
  /** Frames al inicio de un ataque en los que aún se puede girar. */
  turnWindow: 3,
  /** Deriva de profundidad permitida durante ataques (fracción de speedY). */
  attackDepthDrift: 0.28,

  jump: {
    startup: 4, // frames de agacharse antes de despegar
    vz: 960,
    gravityUp: 2800,
    gravityDown: 3900,
    airAccel: 4600,
    airSpeedX: 480,
    /** vz por encima del cual se usa la pose de despegue (jump_2); por debajo, ápice (jump_3). */
    riseVz: 330,
    /** vz (negativo) por debajo del cual se usa la pose de caída (jump_4). */
    dropVz: -260,
    landFrames: 8,
    /** Frame de LAND desde el cual se permite cancelar hacia movimiento/ataque/salto. */
    landCancelAt: 3,
    landFriction: 6000,
  },

  /** Ventanas de buffer en frames (≈ 150 ms). */
  buffer: { attack: 9, jump: 7, special: 8, super: 8, transform: 6, grab: 8, dash: 7 },

  hit: {
    defaultStun: 18,
    invulnAfter: 28,
    recoilFriction: 2600,
  },
};

/** Multiplicadores globales para tunear a ojo desde la consola / debug. */
export const FEEL = {
  hitstopScale: 1,
  shakeScale: 1,
};

export const DEBUG_DEFAULT = false;
