import type { HitLevel, RelBox } from './types';
import type { Timeline } from './kibaFrames';

// =====================================================================
//  TÉCNICAS COMUNES POR PERSONAJE (agarre, lanzamiento, suelo, carrera, run attack, launcher, aéreos, victoria).
//  UNA implementación (entities/Techs.ts) lee estos datos: la identidad de cada personaje vive AQUÍ, no en código.
//  Cajas relativas a los pies mirando a la derecha, px de juego. Tiempos en frames @60 Hz.
//  Poses = frames existentes del pack del personaje + animación procedural (TEMP_<char>_<técnica>: se sustituyen por
//  arte HD sin tocar el gameplay; la escala NUNCA cambia).
// =====================================================================

export interface PoseFx { rot?: number; ox?: number; oy?: number; sx?: number; sy?: number; /** ángulo del arma equipada (grados; 0 = hacia delante, negativo = arriba) */ wang?: number }

/** Golpe genérico con startup/active/recovery. */
export interface StrikeCfg {
  name: string;
  dmg: number; stun: number; stop: number; kbX: number; kbY: number;
  level: HitLevel; shake: [number, number]; knockdown?: boolean;
  box: RelBox;
  startup: number; active: number; recovery: number;
  /** Velocidad horizontal del paso adelante (px/s). */
  lunge?: number;
  /** [anticipación, golpe] */
  pose: [string, string];
  fx?: [PoseFx, PoseFx];
  /** Arte con línea de tiempo (frame de la técnica → frame de sim): sustituye a `pose` y a la animación procedural. */
  anim?: Timeline;
  /** Efecto al impactar. */
  impact?: 'shock' | 'ground' | 'none';
  /**
   * SACUDIDA DE SUELO: además de la caja normal, el golpe revienta el suelo y
   * genera una onda a ras que alcanza a TODO lo que esté cerca —incluidos los
   * destruibles, que la caja `ground` (pensada para rematar caídos) no tocaba—.
   *   r   = radio en px   ·   dmg/kb/stun = del golpe de la onda
   */
  quake?: { r: number; dmg: number; kb: number; stun: number; knockdown?: boolean };
}

export interface ThrowCfg {
  name: string;
  /** Daño del lanzamiento; vx/vz = velocidad del enemigo lanzado (px/s); power escala el daño de "bolos" y de choque con objetos. */
  dmg: number; vx: number; vz: number; power: number; knockdown: boolean;
  /** 'front' = hacia delante; 'back' = por encima del hombro; 'reposition' = lo deja detrás (control). */
  dir: 'front' | 'back' | 'reposition';
  startup: number; recovery: number;
  pose: [string, string];
  fx?: [PoseFx, PoseFx];
  shake: [number, number];
}

export interface GrabCfg {
  /** Alcance frontal y tolerancia de profundidad. */
  reach: number; dy: number;
  /** ¿Puede agarrar enemigos pesados (HP ≥ 100)? */
  heavy: boolean;
  /** Timeout del agarre (frames): al agotarse el enemigo se zafa. */
  hold: number;
  /** Frames de estiramiento al agarrar / al fallar. */
  reachFrames: number; whiffFrames: number;
  /** Golpes durante el agarre (ATAQUE). Con `chain` el último lanza hacia delante. */
  strike: { name: string; dmg: number; stun: number; stop: number; gap: number; max: number; pose: [string, string]; fx?: [PoseFx, PoseFx] } | null;
  /** ATAQUE en el agarre cuando no hay `strike` (Brann: levantar y estrellar). */
  slam: ThrowCfg | null;
  throwF: ThrowCfg; throwB: ThrowCfg;
  /** Arrastrar al enemigo al caminar (Soren). */
  drag: boolean;
  holdPose: string; holdFx?: PoseFx;
  /** Arte propio: alcance (por frame de fase) y sostén (cíclico). */
  reachAnim?: Timeline; holdAnim?: Timeline; holdCycle?: number;
  /** Distancia a la que se sostiene al enemigo. */
  holdDist: number;
}

export interface RunCfg {
  speed: number; speedY: number; accel: number; decel: number;
  /** Frames mínimos antes de poder frenar / atacar. */
  minFrames: number;
  /** Estela (afterimage) tint. */
  trail: number;
  /** Pose cíclica de la carrera (frames) y zancada en px. */
  frames: string[]; stride: number;
}

export interface AirCfg {
  a: StrikeCfg;
  dive: { name: string; dmg: number; vz: number; box: RelBox; level: HitLevel; stun: number; kbX: number; kbY: number; shake: [number, number];
    landR: number; landDmg: number; pose: string; poseLand: string; rot: number };
}

export interface VictoryCfg { anim?: Timeline; frames: number; poses: string[]; fx: 'arcs' | 'chain' | 'quake' | 'none'; rot: number; oy: number; ox: number; tint?: number }

export interface WeaponStyle {
  /** Multiplicadores de uso de arma por personaje (Brann golpea más fuerte, Soren más largo, Kiba más rápido). */
  dmg: number; reach: number; speed: number;
}

export interface TechSet {
  run: RunCfg;
  runAtk: StrikeCfg;
  launcher: StrikeCfg & { cooldown: number };
  ground: StrikeCfg;
  air: AirCfg;
  grab: GrabCfg;
  victory: VictoryCfg;
  weapon: WeaponStyle;
  /** Frames de cooldown entre agarres fallidos. */
  grabCooldown: number;
}

const FX0: PoseFx = {};

// ---------------------------------------------------------------- KIBA — RUSHDOWN / VELOCIDAD
export const KIBA_TECHS: TechSet = {
  run: { speed: 860, speedY: 300, accel: 9000, decel: 7000, minFrames: 8, trail: 0x6fc0ff, frames: ['walk_1', 'walk_2', 'walk_3', 'walk_4', 'walk_5'], stride: 190 },
  runAtk: {
    name: 'RUN KICK', dmg: 9, stun: 24, stop: 6, kbX: 460, kbY: 120, level: 'heavy', shake: [4, 7], knockdown: false,
    box: { x: 20, w: 190, y: 40, h: 150 }, startup: 4, active: 6, recovery: 15, lunge: 780,
    pose: ['k_runatk_1', 'k_runatk_3'], impact: 'shock',
    anim: [['k_runatk_1', 0], ['k_runatk_2', 2], ['k_runatk_3', 4], ['k_runatk_4', 7], ['k_runatk_5', 10], ['k_runatk_6', 16]],
  },
  launcher: {
    name: 'RISING UPPERCUT', dmg: 7, stun: 30, stop: 6, kbX: 80, kbY: 640, level: 'heavy', shake: [3, 6], knockdown: false,
    box: { x: 26, w: 128, y: 40, h: 250 }, startup: 5, active: 4, recovery: 16, lunge: 90, cooldown: 36,
    pose: ['k_launcher_1', 'k_launcher_4'], impact: 'shock',
    anim: [['k_launcher_1', 0], ['k_launcher_2', 2], ['k_launcher_3', 3], ['k_launcher_4', 5], ['k_launcher_5', 9]],
  },
  // PISOTÓN DEMOLEDOR: antes era un rematecito de 6 de daño y caja corta; ahora el
  // suelo revienta. La caja `ground` sigue siendo la que remata al caído, y `quake`
  // añade la sacudida a ras que alcanza a los de alrededor y rompe los destruibles.
  ground: {
    name: 'STOMP', dmg: 11, stun: 30, stop: 8, kbX: 60, kbY: 300, level: 'heavy', shake: [8, 11], knockdown: false,
    box: { x: 10, w: 250, y: 0, h: 96 }, startup: 6, active: 3, recovery: 14, lunge: 120,
    pose: ['k_ground_1', 'k_ground_4'], impact: 'ground',
    quake: { r: 290, dmg: 8, kb: 420, stun: 24 },
    anim: [['k_ground_1', 0], ['k_ground_2', 2], ['k_ground_3', 4], ['k_ground_4', 6], ['k_ground_5', 9]],
  },
  air: {
    a: {
      name: 'PATADA AÉREA', dmg: 6, stun: 22, stop: 4, kbX: 260, kbY: 0, level: 'medium', shake: [2, 4], knockdown: false,
      box: { x: 30, w: 150, y: 70, h: 150 }, startup: 3, active: 5, recovery: 8, lunge: 0,
      pose: ['k_air_2', 'k_air_3'],
      anim: [['k_air_1', 0], ['k_air_2', 1], ['k_air_3', 3], ['k_air_4', 5], ['k_air_5', 8], ['k_air_6', 12]],
    },
    dive: { name: 'METEOR KICK', dmg: 10, vz: -1300, box: { x: -30, w: 170, y: -20, h: 160 }, level: 'heavy', stun: 30, kbX: 220, kbY: 80, shake: [6, 9], landR: 170, landDmg: 5,
      pose: 'jump_4', poseLand: 'jump_5', rot: 38 },
  },
  grab: {
    reach: 120, dy: 46, heavy: false, hold: 150, reachFrames: 5, whiffFrames: 14,
    // El pack de agarre solo trae preparación / alcance / sostén (5 frames): golpe y lanzamiento reutilizan esas poses
    // con un desplazamiento horizontal mínimo (no hay arte dedicado de rodillazo/lanzamiento).
    strike: { name: 'RODILLAZO', dmg: 5, stun: 40, stop: 4, gap: 10, max: 2, pose: ['k_grab_4', 'k_grab_5'], fx: [{ ox: -3 }, { ox: 9 }] },
    slam: null,
    throwF: { name: 'LANZAMIENTO', dmg: 9, vx: 780, vz: 380, power: 1, knockdown: true, dir: 'front', startup: 7, recovery: 14, pose: ['k_grab_4', 'k_grab_3'], fx: [{ ox: -6 }, { ox: 14 }], shake: [5, 8] },
    throwB: { name: 'LANZAMIENTO ATRÁS', dmg: 9, vx: -780, vz: 380, power: 1, knockdown: true, dir: 'back', startup: 8, recovery: 16, pose: ['k_grab_4', 'k_grab_3'], fx: [{ ox: 6 }, { ox: -10 }], shake: [5, 8] },
    drag: false, holdPose: 'k_grab_4', holdFx: { ox: -2 }, holdDist: 92,
    reachAnim: [['k_grab_1', 0], ['k_grab_2', 1], ['k_grab_3', 3]], holdAnim: [['k_grab_4', 0], ['k_grab_5', 1]], holdCycle: 18,
  },
  victory: {
    frames: 120, poses: ['k_victory_5', 'k_victory_5', 'k_victory_5'], fx: 'arcs', rot: 0, oy: 0, ox: 0,
    anim: [['k_victory_1', 0], ['k_victory_2', 12], ['k_victory_3', 26], ['k_victory_4', 44], ['k_victory_5', 66]],
  },
  weapon: { dmg: 1.0, reach: 1.0, speed: 1.2 },
  grabCooldown: 24,
};

// ---------------------------------------------------------------- SOREN — ALCANCE / CONTROL
export const SOREN_TECHS: TechSet = {
  run: { speed: 600, speedY: 240, accel: 4800, decel: 5200, minFrames: 10, trail: 0xd8402a, frames: [1, 2, 3, 4, 5, 6].map((i) => `soren_walk_${i}`), stride: 260 },
  runAtk: {
    name: 'CHAIN LASH', dmg: 8, stun: 28, stop: 6, kbX: 400, kbY: 0, level: 'heavy', shake: [4, 8], knockdown: false,
    box: { x: 30, w: 440, y: 90, h: 130 }, startup: 7, active: 5, recovery: 18, lunge: 440,
    pose: ['soren_attack_4', 'soren_attack_6'], fx: [{ ox: -10 }, { ox: 20, rot: 4 }], impact: 'shock',
  },
  launcher: {
    name: 'HOOK LIFT', dmg: 6, stun: 30, stop: 6, kbX: 40, kbY: 560, level: 'heavy', shake: [3, 6], knockdown: false,
    box: { x: 40, w: 300, y: 10, h: 230 }, startup: 8, active: 4, recovery: 20, lunge: 40, cooldown: 44,
    pose: ['soren_attack_1', 'soren_attack_3'], fx: [{ ox: -8 }, { oy: -8, rot: -4, ox: 12 }], impact: 'shock',
  },
  ground: {
    name: 'CHAIN CONTROL', dmg: 5, stun: 28, stop: 5, kbX: 0, kbY: 120, level: 'medium', shake: [2, 5], knockdown: false,
    box: { x: 30, w: 340, y: 0, h: 70 }, startup: 8, active: 3, recovery: 14, lunge: 0,
    pose: ['soren_attack_2', 'soren_attack_3'], fx: [{ ox: -6 }, { ox: 12, rot: 6 }], impact: 'ground',
  },
  air: {
    a: {
      name: 'CHAIN WHIP', dmg: 6, stun: 22, stop: 4, kbX: 260, kbY: 0, level: 'medium', shake: [2, 4], knockdown: false,
      box: { x: 10, w: 380, y: 60, h: 170 }, startup: 5, active: 5, recovery: 10, lunge: 0,
      pose: ['soren_attack_1', 'soren_attack_2'], fx: [{ rot: -4 }, { rot: 6, ox: 12 }],
    },
    dive: { name: 'ANCHOR DROP', dmg: 9, vz: -1100, box: { x: -60, w: 240, y: -20, h: 200 }, level: 'heavy', stun: 32, kbX: 160, kbY: 60, shake: [6, 9], landR: 260, landDmg: 6,
      pose: 'soren_jump_4', poseLand: 'soren_jump_6', rot: 10 },
  },
  grab: {
    reach: 340, dy: 48, heavy: false, hold: 170, reachFrames: 8, whiffFrames: 18,
    strike: { name: 'TIRÓN', dmg: 4, stun: 46, stop: 4, gap: 12, max: 2, pose: ['soren_pull_5', 'soren_pull_6'], fx: [{ ox: -6 }, { ox: 12 }] },
    slam: null,
    throwF: { name: 'LANZAMIENTO CONTROLADO', dmg: 6, vx: 560, vz: 260, power: 0.8, knockdown: true, dir: 'front', startup: 9, recovery: 16, pose: ['soren_pull_5', 'soren_pull_7'], fx: [{ ox: -8 }, { ox: 18, rot: 4 }], shake: [3, 6] },
    throwB: { name: 'REPOSICIONAR', dmg: 3, vx: -520, vz: 300, power: 0.6, knockdown: false, dir: 'reposition', startup: 8, recovery: 14, pose: ['soren_pull_6', 'soren_pull_8'], fx: [{ rot: -4 }, { rot: -8, ox: -8 }], shake: [2, 5] },
    drag: true, holdPose: 'soren_pull_5', holdFx: { ox: -2 }, holdDist: 150,
  },
  victory: { frames: 130, poses: ['soren_attack_1', 'soren_idle_1', 'soren_idle_1'], fx: 'chain', rot: 0, oy: 0, ox: 0 },
  weapon: { dmg: 0.9, reach: 1.25, speed: 1.0 },
  grabCooldown: 30,
};

// ---------------------------------------------------------------- BRANN — PODER / GRAPPLER / TANQUE (TEMP: pack de Kiba teñido; sprites HD pendientes)
export const BRANN_TECHS: TechSet = {
  run: { speed: 640, speedY: 170, accel: 3400, decel: 3000, minFrames: 14, trail: 0xd09050, frames: ['walk_1', 'walk_2', 'walk_3', 'walk_4', 'walk_5'], stride: 230 },
  runAtk: {
    name: 'SHOULDER CHARGE', dmg: 14, stun: 34, stop: 9, kbX: 640, kbY: 220, level: 'finisher', shake: [8, 12], knockdown: true,
    box: { x: 0, w: 230, y: 20, h: 270 }, startup: 8, active: 8, recovery: 26, lunge: 720,
    pose: ['combo_2', 'combo_5'], fx: [{ rot: 10, ox: -10 }, { rot: 22, ox: 20 }], impact: 'ground',
  },
  launcher: {
    name: 'UPPERCUT SLAM', dmg: 10, stun: 36, stop: 8, kbX: 100, kbY: 600, level: 'heavy', shake: [6, 9], knockdown: false,
    box: { x: 26, w: 190, y: 20, h: 290 }, startup: 9, active: 4, recovery: 24, lunge: 100, cooldown: 50,
    pose: ['combo_1', 'combo_3'], fx: [{ ox: -12 }, { oy: -10, rot: -6, ox: 16 }], impact: 'ground',
  },
  ground: {
    name: 'ELBOW DROP', dmg: 11, stun: 30, stop: 7, kbX: 0, kbY: 140, level: 'heavy', shake: [5, 8], knockdown: false,
    box: { x: 10, w: 220, y: 0, h: 90 }, startup: 10, active: 3, recovery: 16, lunge: 60,
    pose: ['combo_3', 'combo_5'], fx: [{ oy: -26, rot: -6 }, { oy: 6, rot: 24, ox: 16 }], impact: 'ground',
  },
  air: {
    a: {
      name: 'HAMMER FISTS', dmg: 9, stun: 26, stop: 6, kbX: 340, kbY: 0, level: 'heavy', shake: [4, 7], knockdown: false,
      box: { x: 20, w: 200, y: 50, h: 190 }, startup: 6, active: 5, recovery: 10, lunge: 0,
      pose: ['combo_3', 'combo_5'], fx: [{ rot: -8, oy: -10 }, { rot: 16, ox: 14 }],
    },
    dive: { name: 'BODY SLAM', dmg: 14, vz: -1000, box: { x: -70, w: 250, y: -20, h: 230 }, level: 'finisher', stun: 36, kbX: 260, kbY: 160, shake: [10, 12], landR: 330, landDmg: 10,
      pose: 'jump_4', poseLand: 'jump_5', rot: 0 },
  },
  grab: {
    reach: 130, dy: 50, heavy: true, hold: 190, reachFrames: 5, whiffFrames: 16,
    strike: null,
    slam: { name: 'SLAM', dmg: 18, vx: 120, vz: 0, power: 1.6, knockdown: true, dir: 'front', startup: 18, recovery: 24, pose: ['combo_3', 'combo_5'], fx: [{ oy: -34, rot: -10, ox: -6 }, { oy: 6, rot: 16, ox: 20 }], shake: [10, 14] },
    throwF: { name: 'THROW', dmg: 14, vx: 1020, vz: 360, power: 1.7, knockdown: true, dir: 'front', startup: 12, recovery: 22, pose: ['combo_2', 'combo_4'], fx: [{ rot: -10, ox: -14 }, { rot: 14, ox: 26 }], shake: [8, 12] },
    throwB: { name: 'THROW ATRÁS', dmg: 14, vx: -1020, vz: 360, power: 1.7, knockdown: true, dir: 'back', startup: 13, recovery: 24, pose: ['combo_2', 'combo_5'], fx: [{ rot: -12, ox: 12 }, { rot: -14, ox: -14, oy: -8 }], shake: [8, 12] },
    drag: false, holdPose: 'combo_2', holdFx: { ox: -6, oy: -22 }, holdDist: 98,
  },
  victory: { frames: 130, poses: ['combo_3', 'combo_5', 'combo_5'], fx: 'quake', rot: -3, oy: 0, ox: 0 },
  weapon: { dmg: 1.25, reach: 1.0, speed: 0.85 },
  grabCooldown: 20,
};
void FX0;
