import { ATTACKS, AttackDefinition, KIBA_ATTACKS } from './kibaMoves';
import { KIBA_HURTBOX, IDLE_FRAMES, IDLE_FRAME_DUR, KIBA_IDLE_DURS, KIBA_IDLE_FRAMES, Timeline, WALK_FRAMES } from './kibaFrames';
import { KIBA, BOX_SCALE } from './gameConfig';
import { KD, HUMAN } from './forms';
import { RelBox } from './types';
import { BRANN_TECHS, KIBA_TECHS, SOREN_TECHS, TechSet } from './techs';

// =====================================================================
//  CONFIGURACIÓN POR PERSONAJE
//  Arquitectura compartida: UNA entidad (CharacterController = Kiba.ts) + CombatSystem/HitboxSystem
//  (AttackDefinition + resolveHits) + AnimationController (SpriteRig + updateVisual) leen un
//  CharacterConfig. Cada personaje define stats, animaciones, ataques, hitboxes, hurtboxes,
//  especiales y movimiento aquí; no hay copias del Player.
// =====================================================================

export type CharId = 'KIBA' | 'SOREN' | 'BRANN' | 'LUNA' | 'AZAEL';
/** Familia de impacto por personaje. Los consumidores comparan por igualdad y
 *  recaen en 'plain', así que añadir familias nuevas no rompe a nadie. */
export type FxKind = 'electric' | 'metal' | 'fire' | 'void';

/** Poses de la cadena herido → derribo → suelo → levantarse. */
export interface KoSet {
  /** true = no hay arte propio de caída: se usan poses existentes + rotación procedural (declarado provisional). */
  procedural: boolean;
  light: string; heavy: string; stagger: string; launch: string; fall: string;
  impact: string; settle: string; lying: string; rise: string;
  /** Pose REAL de rodilla (arte dedicado) para el tramo medio de un GET_UP procedural; opcional. */
  kneel?: string;
  /** GET_UP por frames (no procedural). */
  getUp: { id: string; f: number }[];
  /** GET_UP procedural: duración total en frames. */
  getUpFrames: number;
  /** Secuencias con arte nuevo (líneas de tiempo por frame de estado). Si faltan: comportamiento anterior. */
  hitSeq?: Timeline;      // HIT ligero
  impactSeq?: Timeline;   // KNOCKDOWN (impacto → rebote)
  dyingSeq?: Timeline;    // KNOCKDOWN cuando es mortal (sustituye a impactSeq)
  deadSeq?: Timeline;     // DEAD (termina en el último frame y se queda)
}

export interface SpecialMap {
  neutral: string; up?: string; down?: string; air?: string; super1?: string; super2?: string;
}

export interface CharacterConfig {
  id: CharId;
  name: string;
  // --- movimiento
  speedMul: number; accelMul: number; jumpVzMul: number; gravityMul: number;
  shadowW: number;
  /** Radio horizontal de cuerpo (separación suave). */
  bodyR: number;
  // --- animaciones
  idle: { frames: string[]; durations: number[]; breathe: number };
  walk: { frames: string[]; stride: number };
  /** [preparación, subida-1, subida-2, caída-1, caída-2, aterrizaje] */
  jump: [string, string, string, string, string, string];
  ko: KoSet;
  // --- combate
  attacks: Record<string, AttackDefinition>;
  hurtbox(frameId: string): RelBox;
  specials: SpecialMap;
  fx: FxKind;
  hasForms: boolean;
  /** Microcinemáticas (clave de CINEMATICS): por movimiento (MoveId) o 'TRANSFORM_WOLF'. */
  cinematics?: Record<string, string>;
  /** Técnicas comunes (agarre, carrera, suelo, aéreos…): ver config/techs.ts. */
  techs: TechSet;
  /** Identidad de resistencia: vida máxima, daño/empuje/aturdimiento recibidos (1 = base). */
  maxHp?: number; dmgTakenMul?: number; knockMul?: number; stunMul?: number;
  /** Tinte multiplicativo del sprite (TEMP: Brann reutiliza el pack de Kiba hasta tener arte propio). */
  tint?: number;
}

// ----------------------------------------------------------------- KIBA
/** Cadena de daño con el arte NUEVO de Kiba (packs hit / kd / getup / death). Brann conserva la cadena anterior (LEGACY_KO). */
const tl = (pack: string, at: number[]): Timeline => at.map((f, i) => [`k_${pack}_${i + 1}`, f] as [string, number]);
const KIBA_GETUP: { id: string; f: number }[] = [1, 2, 3, 4, 5, 6].map((i) => ({ id: `k_getup_${i}`, f: 10 })); // manifest: 170 ms por frame
const KIBA_KO: KoSet = {
  procedural: false,
  light: 'k_hit_1', heavy: 'k_hit_3', stagger: 'k_hit_4', launch: 'k_kd_1', fall: 'k_kd_2',
  impact: 'k_kd_3', settle: 'k_kd_5', lying: 'k_kd_7', rise: 'k_getup_5',
  getUp: KIBA_GETUP, getUpFrames: KIBA_GETUP.reduce((n, k) => n + k.f, 0),
  hitSeq: tl('hit', [0, 2, 4, 8, 13]),
  impactSeq: [['k_kd_3', 0], ['k_kd_4', 4], ['k_kd_5', 7], ['k_kd_6', 12]],
  dyingSeq: [['k_kd_3', 0], ['k_death_4', 5], ['k_death_5', 9], ['k_death_6', 13]],
  deadSeq: [['k_death_6', 0], ['k_death_7', 6], ['k_death_8', 14]],
};
const LEGACY_KO: KoSet = {
  procedural: false, ...KD.human, rise: 'jump_1',
  getUp: KD.getUpHuman, getUpFrames: KD.getUpHuman.reduce((n, k) => n + k.f, 0),
};
export const KIBA_CONFIG: CharacterConfig = {
  id: 'KIBA', name: 'Kiba',
  speedMul: 1, accelMul: 1, jumpVzMul: 1, gravityMul: 1, shadowW: 195, bodyR: 44,
  idle: { frames: KIBA_IDLE_FRAMES, durations: KIBA_IDLE_DURS, breathe: 0 },
  walk: { frames: WALK_FRAMES, stride: KIBA.walkStride },
  jump: ['jump_1', 'jump_2', 'jump_3', 'jump_3', 'jump_4', 'jump_5'],
  ko: KIBA_KO,
  attacks: KIBA_ATTACKS,
  hurtbox: (id) => KIBA_HURTBOX[id] ?? KIBA_HURTBOX.default,
  specials: { neutral: 'FLASH_FANG', up: 'THUNDER_RISING', down: 'VOLT_BREAKER', air: 'RAIJIN_DIVE', super1: 'LIGHTNING_EXECUTION', super2: 'WRATH_OF_THE_STORM' },
  fx: 'electric', hasForms: true,
  cinematics: { WRATH_OF_THE_STORM: 'kiba_stare', TRANSFORM_WOLF: 'kiba_wolf_transform' },
  techs: KIBA_TECHS,
};
void HUMAN; void BOX_SCALE;

// ----------------------------------------------------------------- SOREN
// Sin assets de HIT/KNOCKDOWN/GET UP: poses existentes + rotación procedural (PROVISIONAL, declarado).
const SOREN_HURT: Record<string, RelBox> = {
  default: { x: -60, w: 120, y: 8, h: 352 },
  soren_attack_1: { x: -78, w: 150, y: 8, h: 300 }, soren_attack_2: { x: -92, w: 190, y: 8, h: 290 },
  soren_attack_3: { x: -95, w: 200, y: 8, h: 300 }, soren_attack_4: { x: -110, w: 220, y: 8, h: 230 },
  soren_attack_5: { x: -100, w: 200, y: 8, h: 290 }, soren_attack_6: { x: -110, w: 230, y: 8, h: 240 },
  soren_jump_1: { x: -90, w: 190, y: 8, h: 235 }, soren_jump_2: { x: -80, w: 160, y: 10, h: 300 },
  soren_jump_3: { x: -80, w: 170, y: 10, h: 330 }, soren_jump_4: { x: -80, w: 170, y: 10, h: 340 },
  soren_jump_5: { x: -80, w: 170, y: 10, h: 300 }, soren_jump_6: { x: -100, w: 210, y: 8, h: 230 },
};
for (let i = 1; i <= 8; i++) SOREN_HURT[`soren_pull_${i}`] = { x: -90, w: 190, y: 8, h: 275 };
for (let i = 1; i <= 10; i++) SOREN_HURT[`soren_mael_${i}`] = { x: -100, w: 200, y: 8, h: 250 };

/** Combo de 4 golpes con la cadena: alcance largo, ataques amplios, más pesado que Kiba. Cajas en px de juego. */
const SOREN_ATTACKS: Record<string, AttackDefinition> = {
  ATTACK_1: { // estocada recta de cadena
    id: 'ATTACK_1', animation: 'soren_attack_2', poses: ['soren_attack_1', 'soren_attack_2'],
    startup: 7, active: 3, recovery: 14, damage: 6, hitstun: 18, hitstop: 4,
    knockbackX: 210, knockbackY: 0, knockdown: false, level: 'medium', shake: { amp: 2, frames: 5 },
    comboWindow: [8, 19], cancelInto: ['ATTACK_2'], moveCancelAt: 15,
    lunge: { speed: 120, frames: 4 }, hitbox: { x: 40, w: 370, y: 120, h: 95 },
    visual: { anticipX: -10, anticipSquashY: 0.99, strikeX: 14, strikeStretchX: 1.02, strikeRot: 0, strikeLift: 0, blend: 2 },
    sfx: 'chain_light',
  },
  ATTACK_2: { // latigazo en arco desde arriba
    id: 'ATTACK_2', animation: 'soren_attack_3', poses: ['soren_attack_1', 'soren_attack_3'],
    startup: 8, active: 4, recovery: 16, damage: 7, hitstun: 20, hitstop: 5,
    knockbackX: 270, knockbackY: 0, knockdown: false, level: 'medium', shake: { amp: 3, frames: 6 },
    comboWindow: [9, 21], cancelInto: ['ATTACK_3'], moveCancelAt: 17,
    lunge: { speed: 130, frames: 5 }, hitbox: { x: 10, w: 225, y: 90, h: 175 },
    visual: { anticipX: -12, anticipSquashY: 0.985, strikeX: 16, strikeStretchX: 1.03, strikeRot: 0, strikeLift: 0, blend: 2 },
    sfx: 'chain_mid',
  },
  ATTACK_3: { // remolino: cadena en círculo, golpea a ambos lados (control de grupos)
    id: 'ATTACK_3', animation: 'soren_attack_5', poses: ['soren_attack_4', 'soren_attack_5'],
    startup: 9, active: 5, recovery: 17, damage: 8, hitstun: 24, hitstop: 6,
    knockbackX: 320, knockbackY: 0, knockdown: false, level: 'heavy', shake: { amp: 4, frames: 7 },
    comboWindow: [10, 22], cancelInto: ['ATTACK_4'], moveCancelAt: 18,
    lunge: { speed: 70, frames: 4 }, hitbox: { x: -230, w: 460, y: 30, h: 200 },
    visual: { anticipX: -14, anticipSquashY: 0.98, strikeX: 8, strikeStretchX: 1.02, strikeRot: 0, strikeLift: 0, blend: 2 },
    sfx: 'chain_spin',
  },
  ATTACK_4: { // remate: estocada larga con derribo
    id: 'ATTACK_4', animation: 'soren_attack_6', poses: ['soren_attack_4', 'soren_attack_6'],
    startup: 11, active: 5, recovery: 27, damage: 13, hitstun: 38, hitstop: 11,
    knockbackX: 620, knockbackY: 440, knockdown: true, level: 'finisher', shake: { amp: 10, frames: 14 },
    comboWindow: [99, 99], cancelInto: [], moveCancelAt: 31,
    lunge: { speed: 150, frames: 5 }, hitbox: { x: 30, w: 400, y: 20, h: 170 },
    visual: { anticipX: -22, anticipSquashY: 0.97, strikeX: 26, strikeStretchX: 1.04, strikeRot: 0, strikeLift: 0, blend: 3 },
    sfx: 'chain_finisher',
  },
};

export const SOREN_CONFIG: CharacterConfig = {
  id: 'SOREN', name: 'Soren',
  speedMul: 0.9, accelMul: 0.82, jumpVzMul: 0.94, gravityMul: 1.12, shadowW: 230, bodyR: 54,
  idle: { frames: [1, 2, 3, 4, 5, 6].map((i) => `soren_idle_${i}`), durations: [14, 14, 16, 14, 14, 15], breathe: 0 },
  walk: { frames: [1, 2, 3, 4, 5, 6].map((i) => `soren_walk_${i}`), stride: 340 },
  jump: ['soren_jump_1', 'soren_jump_2', 'soren_jump_3', 'soren_jump_4', 'soren_jump_5', 'soren_jump_6'],
  ko: {
    procedural: true, light: 'soren_idle_1', heavy: 'soren_idle_3', stagger: 'soren_idle_3',
    launch: 'soren_jump_3', fall: 'soren_jump_5', impact: 'soren_jump_6', settle: 'soren_jump_6',
    lying: 'soren_jump_1', rise: 'soren_jump_1', kneel: 'soren_dmg_1', getUp: [], getUpFrames: 28,
  },
  attacks: SOREN_ATTACKS,
  hurtbox: (id) => SOREN_HURT[id] ?? SOREN_HURT.default,
  specials: { neutral: 'VOID_CHAIN_PULL', down: 'CRIMSON_MAELSTROM' },
  fx: 'metal', hasForms: false,
  techs: SOREN_TECHS,
};

/** Lobo: sin assets de caída → poses `wolf_*` + rotación procedural (provisional). */
export const WOLF_KO: KoSet = {
  procedural: true, light: KD.wolf.hit, heavy: KD.wolf.hit, stagger: KD.wolf.hit, launch: KD.wolf.launch, fall: KD.wolf.fall,
  impact: KD.wolf.lying, settle: KD.wolf.lying, lying: KD.wolf.lying, rise: KD.wolf.rise, getUp: [], getUpFrames: KD.getUpWolfFrames,
};

// ----------------------------------------------------------------- BRANN (TEMP_brann_*: pack de Kiba teñido; sprites HD pendientes)
const slow = (a: AttackDefinition, o: Partial<AttackDefinition>): AttackDefinition => ({ ...a, ...o });
const BRANN_ATTACKS: Record<string, AttackDefinition> = {
  ATTACK_1: slow(ATTACKS.ATTACK_1, { startup: 6, active: 3, recovery: 14, damage: 7, hitstun: 20, hitstop: 5, knockbackX: 230, level: 'medium', comboWindow: [8, 17], cancelInto: ['ATTACK_2'], moveCancelAt: 15, lunge: { speed: 150, frames: 4 }, hitbox: { x: 36, w: 150, y: 100, h: 120 } }),
  ATTACK_2: slow(ATTACKS.ATTACK_2, { startup: 7, active: 3, recovery: 15, damage: 8, hitstun: 22, hitstop: 6, knockbackX: 280, level: 'heavy', comboWindow: [9, 19], cancelInto: ['ATTACK_3'], moveCancelAt: 17, lunge: { speed: 160, frames: 4 }, hitbox: { x: 36, w: 170, y: 90, h: 140 }, shake: { amp: 3, frames: 6 } }),
  ATTACK_3: slow(ATTACKS.ATTACK_3, { startup: 8, active: 4, recovery: 17, damage: 10, hitstun: 26, hitstop: 7, knockbackX: 340, level: 'heavy', comboWindow: [10, 21], cancelInto: ['ATTACK_4'], moveCancelAt: 19, lunge: { speed: 170, frames: 5 }, hitbox: { x: 30, w: 200, y: 80, h: 160 }, shake: { amp: 4, frames: 7 } }),
  ATTACK_4: slow(ATTACKS.ATTACK_5, { id: 'ATTACK_4', startup: 13, active: 5, recovery: 30, damage: 17, hitstun: 40, hitstop: 12, knockbackX: 640, knockbackY: 380, knockdown: true, level: 'finisher', comboWindow: [99, 99], cancelInto: [], moveCancelAt: 34, lunge: { speed: 190, frames: 5 }, hitbox: { x: 24, w: 240, y: 40, h: 240 }, shake: { amp: 10, frames: 14 } }),
};
export const BRANN_CONFIG: CharacterConfig = {
  ...KIBA_CONFIG, id: 'BRANN', name: 'Brann',
  // Brann conserva el arte ANTERIOR de Kiba (idle/KO/get-up) hasta tener el suyo propio.
  idle: { frames: IDLE_FRAMES, durations: IDLE_FRAMES.map(() => IDLE_FRAME_DUR), breathe: 0 }, ko: LEGACY_KO,
  speedMul: 0.8, accelMul: 0.7, jumpVzMul: 0.9, gravityMul: 1.18, shadowW: 250, bodyR: 66,
  attacks: BRANN_ATTACKS,
  specials: { neutral: 'SEISMIC_SLAM' },
  fx: 'metal', hasForms: false, cinematics: undefined,
  techs: BRANN_TECHS, maxHp: 135, dmgTakenMul: 0.8, knockMul: 0.7, stunMul: 0.8, tint: 0xf0c8a0,
};

// ----------------------------------------------------------------- LUNA LUNA
//  14 animaciones x 4 poses propias. productionPlayables.ts registra el paquete
//  revisado: altura oficial 330 px, una sola densidad para sus 56 PNG nativos.
//
//  Rol: control a media distancia. Es la más frágil y la más móvil en el aire;
//  no gana cambiando golpes de cerca, gana eligiendo dónde se puede estar.
const L = (anim: string, n: number) => `luna_${anim}_0${n}`;
const LUNA_HURT: Record<string, RelBox> = { default: { x: -56, w: 112, y: 6, h: 300 } };
for (let i = 1; i <= 4; i++) {
  LUNA_HURT[L('knockdown', i)] = { x: -120, w: 240, y: 6, h: 140 };
  LUNA_HURT[L('get_up', i)] = { x: -90, w: 180, y: 6, h: 200 };
  LUNA_HURT[L('jump', i)] = { x: -54, w: 108, y: 20, h: 270 };
}
/** Su combo son las 4 poses de `combo`; el 4º golpe usa `heavy` y derriba. */
const LUNA_ATTACKS: Record<string, AttackDefinition> = {
  ATTACK_1: slow(ATTACKS.ATTACK_1, { startup: 5, active: 3, recovery: 11, damage: 6, hitstun: 18, hitstop: 4, knockbackX: 200, level: 'light', comboWindow: [6, 15], cancelInto: ['ATTACK_2'], moveCancelAt: 13, lunge: { speed: 160, frames: 4 }, hitbox: { x: 32, w: 150, y: 100, h: 120 }, anim: [[L('combo', 1), 0], [L('combo', 2), 5]] }),
  ATTACK_2: slow(ATTACKS.ATTACK_2, { startup: 6, active: 3, recovery: 12, damage: 7, hitstun: 20, hitstop: 5, knockbackX: 250, level: 'medium', comboWindow: [7, 17], cancelInto: ['ATTACK_3'], moveCancelAt: 15, lunge: { speed: 170, frames: 4 }, hitbox: { x: 32, w: 165, y: 95, h: 135 }, anim: [[L('combo', 2), 0], [L('combo', 3), 6]] }),
  ATTACK_3: slow(ATTACKS.ATTACK_3, { startup: 7, active: 4, recovery: 15, damage: 9, hitstun: 24, hitstop: 6, knockbackX: 320, level: 'heavy', comboWindow: [9, 20], cancelInto: ['ATTACK_4'], moveCancelAt: 18, lunge: { speed: 180, frames: 5 }, hitbox: { x: 28, w: 190, y: 85, h: 155 }, anim: [[L('combo', 3), 0], [L('combo', 4), 7]] }),
  ATTACK_4: slow(ATTACKS.ATTACK_5, { id: 'ATTACK_4', startup: 10, active: 5, recovery: 26, damage: 15, hitstun: 38, hitstop: 11, knockbackX: 600, knockbackY: 340, knockdown: true, level: 'finisher', comboWindow: [99, 99], cancelInto: [], moveCancelAt: 30, lunge: { speed: 200, frames: 5 }, hitbox: { x: 24, w: 235, y: 45, h: 230 }, shake: { amp: 9, frames: 13 }, anim: [[L('heavy', 1), 0], [L('heavy', 2), 5], [L('heavy', 3), 10], [L('heavy', 4), 18]] }),
};
export const LUNA_CONFIG: CharacterConfig = {
  ...KIBA_CONFIG, id: 'LUNA', name: 'Luna Luna',
  // más ágil y con mejor salto que Kiba, pero aguanta menos.
  speedMul: 1.04, accelMul: 1.05, jumpVzMul: 1.08, gravityMul: 0.94, shadowW: 205, bodyR: 46,
  idle: { frames: [1, 2, 3, 4].map((i) => L('idle', i)), durations: [18, 16, 18, 16], breathe: 0 },
  walk: { frames: [1, 2, 3, 4].map((i) => L('walk', i)), stride: 330 },
  jump: [L('jump', 1), L('jump', 2), L('jump', 3), L('jump', 4), L('land', 2), L('land', 4)],
  ko: {
    procedural: false, light: L('hit', 1), heavy: L('hit', 3), stagger: L('hit', 2),
    launch: L('knockdown', 1), fall: L('knockdown', 2), impact: L('knockdown', 3), settle: L('knockdown', 4),
    lying: L('knockdown', 4), rise: L('get_up', 4), kneel: L('get_up', 2),
    getUp: [1, 2, 3, 4].map((i) => ({ id: L('get_up', i), f: 7 })), getUpFrames: 28,
  },
  attacks: LUNA_ATTACKS,
  hurtbox: (id) => LUNA_HURT[id] ?? LUNA_HURT.default,
  specials: { neutral: 'LUNA_EMBER', down: 'LUNA_CHRONO', super1: 'LUNA_INFERNO' },
  fx: 'fire', hasForms: false, cinematics: undefined,
  maxHp: 92, dmgTakenMul: 1.1, knockMul: 1.1, stunMul: 1.05,
};

// ----------------------------------------------------------------- AZAEL
//  14 animaciones x 4 poses con su guadaña. La entrega revisada registra altura
//  oficial 380 px y una sola densidad para sus 56 PNG, incluidos salto e intro.
//
//  No tiene hojas de salto: se compone con poses suyas (agachado al preparar,
//  cuerpo tendido al caer) en vez de meter frames de otro personaje.
const A = (anim: string, n: number) => `azael_${anim}_0${n}`;
const AZAEL_HURT: Record<string, RelBox> = { default: { x: -62, w: 124, y: 6, h: 330 } };
for (let i = 1; i <= 4; i++) {
  AZAEL_HURT[A('knockdown', i)] = { x: -140, w: 280, y: 6, h: 150 };
  AZAEL_HURT[A('death', i)] = { x: -150, w: 300, y: 6, h: 140 };
  AZAEL_HURT[A('get_up', i)] = { x: -100, w: 200, y: 6, h: 220 };
  // la guadaña es larguísima: la hurtbox NO la incluye, o sería imposible fallarle
  AZAEL_HURT[A('combo', i)] = { x: -70, w: 140, y: 6, h: 320 };
  AZAEL_HURT[A('heavy', i)] = { x: -70, w: 140, y: 6, h: 320 };
}
/** Combo con guadaña: más lento que Kiba y con mucho más alcance. */
const AZAEL_ATTACKS: Record<string, AttackDefinition> = {
  ATTACK_1: slow(ATTACKS.ATTACK_1, { startup: 7, active: 3, recovery: 14, damage: 8, hitstun: 20, hitstop: 5, knockbackX: 240, level: 'medium', comboWindow: [8, 18], cancelInto: ['ATTACK_2'], moveCancelAt: 16, lunge: { speed: 150, frames: 4 }, hitbox: { x: 40, w: 250, y: 90, h: 150 }, anim: [[A('combo', 1), 0], [A('combo', 2), 7]] }),
  ATTACK_2: slow(ATTACKS.ATTACK_2, { startup: 8, active: 4, recovery: 16, damage: 9, hitstun: 22, hitstop: 6, knockbackX: 300, level: 'heavy', comboWindow: [10, 21], cancelInto: ['ATTACK_3'], moveCancelAt: 18, lunge: { speed: 160, frames: 4 }, hitbox: { x: 40, w: 285, y: 85, h: 165 }, anim: [[A('combo', 2), 0], [A('combo', 3), 8]] }),
  ATTACK_3: slow(ATTACKS.ATTACK_3, { startup: 9, active: 4, recovery: 18, damage: 11, hitstun: 26, hitstop: 7, knockbackX: 360, level: 'heavy', comboWindow: [11, 23], cancelInto: ['ATTACK_4'], moveCancelAt: 20, lunge: { speed: 170, frames: 5 }, hitbox: { x: 36, w: 320, y: 80, h: 180 }, anim: [[A('combo', 3), 0], [A('combo', 4), 9]] }),
  ATTACK_4: slow(ATTACKS.ATTACK_5, { id: 'ATTACK_4', startup: 13, active: 5, recovery: 30, damage: 18, hitstun: 42, hitstop: 12, knockbackX: 660, knockbackY: 360, knockdown: true, level: 'finisher', comboWindow: [99, 99], cancelInto: [], moveCancelAt: 34, lunge: { speed: 190, frames: 5 }, hitbox: { x: 30, w: 370, y: 40, h: 250 }, shake: { amp: 11, frames: 15 }, anim: [[A('heavy', 1), 0], [A('heavy', 2), 6], [A('heavy', 3), 13], [A('heavy', 4), 22]] }),
};
//  ARTE TEMP: sólo existe su hoja de personaje (no hay masters de animación),
//  así que el cuerpo reutiliza el rig de Kiba teñido. Sus PODERES y su retrato
//  sí son definitivos. Cuando lleguen sus PNG, basta sustituir idle/walk/ko.
//
//  Rol: alcance y peso. 2,01 m en ficha → el más lento y el que más aguanta,
//  con el especial de mayor alcance del reparto (guadaña).
export const AZAEL_CONFIG: CharacterConfig = {
  ...KIBA_CONFIG, id: 'AZAEL', name: 'Azael',
  idle: { frames: [1, 2, 3, 4].map((i) => A('idle', i)), durations: [22, 20, 22, 20], breathe: 0 },
  walk: { frames: [1, 2, 3, 4].map((i) => A('walk', i)), stride: 360 },
  // Sin hojas de salto propias: se compone con SUS poses (agachado → tendido).
  jump: [A('get_up', 3), A('victory', 3), A('victory', 4), A('knockdown', 1), A('knockdown', 2), A('get_up', 3)],
  ko: {
    procedural: false, light: A('hit', 1), heavy: A('hit', 3), stagger: A('hit', 2),
    launch: A('knockdown', 1), fall: A('knockdown', 2), impact: A('knockdown', 3), settle: A('knockdown', 4),
    lying: A('knockdown', 4), rise: A('get_up', 4), kneel: A('get_up', 2),
    getUp: [1, 2, 3, 4].map((i) => ({ id: A('get_up', i), f: 8 })), getUpFrames: 32,
    hitSeq: [[A('hit', 1), 0], [A('hit', 2), 3], [A('hit', 3), 7], [A('hit', 4), 12]],
    impactSeq: [[A('knockdown', 1), 0], [A('knockdown', 2), 4], [A('knockdown', 3), 8], [A('knockdown', 4), 13]],
    dyingSeq: [[A('death', 1), 0], [A('death', 2), 5], [A('death', 3), 10], [A('death', 4), 16]],
    deadSeq: [[A('death', 4), 0]],
  },
  hurtbox: (id) => AZAEL_HURT[id] ?? AZAEL_HURT.default,
  speedMul: 0.88, accelMul: 0.8, jumpVzMul: 0.92, gravityMul: 1.14, shadowW: 258, bodyR: 60,
  attacks: AZAEL_ATTACKS,
  specials: { neutral: 'AZAEL_VOID_SLASH', down: 'AZAEL_RIFT', super1: 'AZAEL_JUDGMENT' },
  fx: 'void', hasForms: false, cinematics: undefined,
  maxHp: 128, dmgTakenMul: 0.86, knockMul: 0.78, stunMul: 0.88,
};

export const CHARACTERS: Record<CharId, CharacterConfig> = {
  KIBA: KIBA_CONFIG, SOREN: SOREN_CONFIG, BRANN: BRANN_CONFIG, LUNA: LUNA_CONFIG, AZAEL: AZAEL_CONFIG,
};
