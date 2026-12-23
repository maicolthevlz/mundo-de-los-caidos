import { RelBox } from './types';

// =====================================================================
//  ENEMIGOS (datos). Demon 01 = estándar equilibrado. Ash Stalker = alto, delgado,
//  rápido, frágil, de alcance largo y agresivo.
//  Cajas relativas a los pies, mirando a la derecha, en px de PANTALLA (ya a escala final).
//  Tiempos en frames de sim @60Hz. La animación (assets) sigue el timeline de ataque.
// =====================================================================

export type EnemyId = 'demon' | 'stalker' | 'beast' | 'acolyte' | 'brute' | 'warden' | 'hercules'
  | 'widow' | 'jailer' | 'siren'
  // NIVEL 2 · TIERRAS DE LA TORMENTA
  | 'raider' | 'hound' | 'nordRaider' | 'nordHound' | 'lancer' | 'oracle' | 'berserker' | 'sentinel' | 'herald' | 'thor'
  // NIVEL 3 · OLIMPO CAÍDO
  | 'legionary' | 'harpy' | 'archer' | 'guardian' | 'priest' | 'champion' | 'custodian' | 'zeus'
  // NIVEL 4 · INFIERNO
  | 'damned' | 'emberling' | 'chainwarden' | 'ashpriest' | 'hellknight' | 'infernal' | 'gatekeeper' | 'azael' | 'susanoo'
  // NIVEL 5 · VACÍO ETERNO
  | 'echo' | 'fragment' | 'voidGuardian' | 'oracleVoid' | 'shadow' | 'ascended' | 'buda'
  // MINI NIVEL 6 · EL ORIGEN ROTO
  | 'corrupted' | 'riftEcho' | 'azaelFinal'
  | 'glacialRaider' | 'crimsonWarlock' | 'voidHerald'
  | 'glacialJailer' | 'runesmith' | 'sphinx' | 'talos' | 'ceraunophore'
  | 'kitsune' | 'tengu' | 'fallenBodhisattva' | 'lotusWraith' | 'karmaWeaver';

export interface EnemyDef {
  tactics?:Partial<import('../ai/roles').EnemyTactics>;
  id: EnemyId;
  name: string;
  hp: number;
  speedX: number;
  speedY: number;
  accel: number; // px/s²
  shadowW: number;
  hurtbox: RelBox;
  /** Physical body height supplied by final-art calibration, independent of damage boxes. */
  bodyHeight?:number;
  walk: { frames: string[]; stride: number }; // stride = px recorridos por frame de animación
  idle: string;
  hit: { frames: string[] };
  attack: {
    /** [frame de inicio, pose]. */
    poses: [number, string][];
    startup: number; // primer frame con hitbox
    active: number;
    total: number; // incluye recovery
    hitbox: RelBox;
    damage: number; hitstun: number; hitstop: number; kbX: number;
    shake: [number, number];
    /** Impulso hacia delante en el primer frame activo (px/s). */
    lunge: number;
  };
  ai: {
    attackRange: number; // distancia horizontal desde la que ataca
    alignY: number; // tolerancia de profundidad
    cooldown: [number, number];
    slotDist: [number, number];
    positionTime: [number, number]; // cuánto rodea antes de decidir
    tokenAtFrame: number; // pide ficha de ataque cuando le queda menos de esto
    closeSpeedMul: number; // velocidad al cerrar distancia para atacar
    retreat?: { frames: number; speed: number }; // tras atacar se aleja (hit & run)
  };
  getUp: number;
  downTime: number;
  /** Puntos arcade al derrotarlo (básico bajo, rápido medio, élite alto, jefe muy alto). */
  scoreValue: number;
  /** Variante sin arte propio: tinte multiplicativo (placeholder declarado; la escala NO cambia). */
  tint?: number;
  /** Minijefe / jefe: muestra barra de vida en el HUD. */
  boss?: boolean;
  /** Super-armadura: los golpes light/medium durante su ataque dañan pero no lo interrumpen. */
  armor?: boolean;
  /** Tabla de loot que suelta al morir (config en arcade/loot.ts). */
  drop?: string;
  /** Estilo de IA: melee (por defecto), pounce (salto/embestida), ranged (proyectil), captain (melee + salto táctico). */
  style?: 'melee' | 'pounce' | 'ranged' | 'captain';
  /** Multiplicador FIJO de cuerpo del placeholder TEMP_ (constante por enemigo: no cambia con la pose). */
  bodyScale?: number;
  /** Agazapado visual constante (escala Y del cuerpo; TEMP de la Bestia). */
  crouch?: number;
  /** Salto/embestida (Bestia Abisal, Capitán). Rango horizontal desde el que salta. */
  pounce?: { range: [number, number]; windup: number; vx: number; vz: number; recover: number; damage: number; kbX: number; hitbox: RelBox };
  /** Proyectil (Acólito). */
  ranged?: { range: [number, number]; windup: number; speed: number; damage: number; recover: number; keep: number };
  /** Segundo golpe del ataque melee (frames tras el startup): presión del Capitán. */
  rehit?: number;
  /** Movimiento errático: probabilidad por frame de dar un paso lateral brusco mientras rodea. */
  erratic?: number;
  /** Rol (documentación / bestiario). */
  role?: string;
  /** Guardia: levanta el escudo/arma de frente. Los golpes se reducen y no aturden; tras `breakAt` bloqueos la guardia se rompe. `counter`: contraataca tras bloquear. */
  guard?: { chance: number; frames: number; breakAt: number; counter?: boolean; mul?: number; reflectProjectiles?:boolean };
  /** Embestida lineal (Sabueso, Lancero, escudazo del Campeón, desplazamiento del Centinela). */
  dash?: { range: [number, number]; windup: number; speed: number; dur: number; damage: number; kbX: number; recover: number; hitbox: RelBox; knockdown?: boolean; p?: number };
  /** Golpe al suelo radial (Berserker, Guardián de Mármol). */
  slam?: { range: number; windup: number; radius: number; damage: number; recover: number; p?: number };
  /** Picado (Arpía): vuela a `hover` px, avisa, se lanza hacia el jugador y aterriza expuesta. */
  swoop?: { hover: number; windup: number; speed: number; damage: number; kbX: number; recover: number; reach: number };
  /** Marca de rayo/zona en el suelo sobre la posición del jugador (Oráculo, Sacerdote, Centinela): aviso → impacto. */
  strike?: { range: [number, number]; windup: number; r: number; warn: number; dmg: number; recover: number; kind?: 'bolt' | 'aether'; p?: number };
  /** Apoyo: cada `every` frames potencia a un aliado cercano (+daño) durante `dur`. */
  support?: { every: number; dur: number; mul: number; range: number };
  /** Desplazamiento defensivo MUY limitado (Oráculo, Sacerdote). */
  blink?: { cooldown: number; dist: number };
  /** Multiplicador del empuje que recibe (resistencia al knockback). */
  kbMul?: number;
  /** Textura TEMP del proyectil y su tinte. */
  proj?: { tint: number; size?: number; blue?: boolean; label?: string;effect?:string;statuses?:import('../progression/types').StatusId[] };
  /** Nivel de pertenencia (documentación / bestiario). */
  tier?: 1 | 2 | 3 | 4 | 5 | 6;
  /** Final art, using native PNG poses without procedural body deformation. */
  visual?: {
    campaignKeyframes?:boolean;
    authoredAnimations?: Record<string,string[]>;
    authoredNormal?:boolean;
    knockdown: string[];
    backward?: string[];
    guardPose?: string;
    getup?: string[];
    special: string[];
    specialKind: 'pounce' | 'ranged_attack' | 'heavy_attack' | 'special_attack';
    preserveMotion?: boolean;
    impactFrame?: string;
  };
}

/** Aplica una escala de cuerpo FIJA a cajas/sombra (placeholders TEMP_: el cuerpo no cambia entre poses). */
const sc = (d: EnemyDef, b: number): Partial<EnemyDef> => ({
  bodyScale: b, shadowW: Math.round(d.shadowW * b),
  hurtbox: { x: Math.round(d.hurtbox.x * b), w: Math.round(d.hurtbox.w * b), y: d.hurtbox.y, h: Math.round(d.hurtbox.h * b) },
});

export const DEMON: EnemyDef = {
  id: 'demon', name: 'Demonio Básico', role: 'soldado común', hp: 42,
  speedX: 205, speedY: 150, accel: 2600, shadowW: 215,
  hurtbox: { x: -56, w: 112, y: 6, h: 305 },
  walk: { frames: ['demon_walk_1', 'demon_walk_2', 'demon_walk_3', 'demon_walk_4', 'demon_walk_5'], stride: 36 },
  idle: 'demon_walk_1',
  hit: { frames: ['demon_hit_1', 'demon_hit_2', 'demon_hit_3', 'demon_hit_4', 'demon_hit_5'] },
  attack: {
    poses: [[0, 'demon_attack_1'], [6, 'demon_attack_2'], [18, 'demon_attack_3'], [22, 'demon_attack_4'], [28, 'demon_attack_5']],
    startup: 18, active: 4, total: 50,
    hitbox: { x: 24, w: 190, y: 90, h: 150 },
    damage: 9, hitstun: 20, hitstop: 5, kbX: 270, shake: [3, 6], lunge: 200,
  },
  ai: {
    attackRange: 175, alignY: 18, cooldown: [70, 130], slotDist: [230, 330], positionTime: [40, 90],
    tokenAtFrame: 25, closeSpeedMul: 1.15,
  },
  getUp: 34, downTime: 40, scoreValue: 100,
};

export const STALKER: EnemyDef = {
  id: 'stalker', name: 'Ash Stalker', role: 'hostigador rápido', erratic: 0.012, hp: 26,
  speedX: 340, speedY: 230, accel: 5200, shadowW: 200,
  hurtbox: { x: -46, w: 92, y: 6, h: 395 },
  walk: { frames: ['stalker_walk_1', 'stalker_walk_2', 'stalker_walk_3', 'stalker_walk_4', 'stalker_walk_5'], stride: 52 },
  idle: 'stalker_walk_1',
  hit: { frames: ['stalker_hit_1', 'stalker_hit_2', 'stalker_hit_3', 'stalker_hit_4', 'stalker_hit_5'] },
  attack: {
    poses: [[0, 'stalker_attack_1'], [4, 'stalker_attack_2'], [9, 'stalker_attack_3'], [13, 'stalker_attack_4'], [19, 'stalker_attack_5']],
    startup: 13, active: 4, total: 34,
    hitbox: { x: 30, w: 330, y: 110, h: 170 }, // alcance largo (garra)
    damage: 7, hitstun: 18, hitstop: 4, kbX: 210, shake: [2, 5], lunge: 420,
  },
  ai: {
    attackRange: 310, alignY: 22, cooldown: [30, 75], slotDist: [260, 420], positionTime: [18, 45],
    tokenAtFrame: 45, closeSpeedMul: 1.3,
    retreat: { frames: 26, speed: 300 },
  },
  getUp: 26, downTime: 30, scoreValue: 200,
};

export const BEAST: EnemyDef = {
  ...DEMON, id: 'beast', name: 'Bestia Abisal', hp: 50, speedX: 255, speedY: 190, accel: 4200,
  hurtbox: { x: -70, w: 140, y: 6, h: 210 }, shadowW: 230,
  style: 'pounce', crouch: 0.74, tint: 0x8fc9b0, role: 'feral / rushdown',
  walk: { ...DEMON.walk, stride: 44 },
  attack: { ...DEMON.attack, poses: [[0, 'demon_attack_1'], [5, 'demon_attack_2'], [12, 'demon_attack_3'], [16, 'demon_attack_4'], [24, 'demon_attack_5']],
    startup: 12, active: 4, total: 34, hitbox: { x: 20, w: 150, y: 40, h: 120 }, damage: 8, hitstun: 18, kbX: 230, lunge: 380 },
  pounce: { range: [300, 620], windup: 20, vx: 820, vz: 560, recover: 34, damage: 11, kbX: 360, hitbox: { x: -10, w: 200, y: 10, h: 190 } },
  ai: { attackRange: 140, alignY: 20, cooldown: [60, 120], slotDist: [300, 480], positionTime: [18, 40], tokenAtFrame: 45, closeSpeedMul: 1.5, retreat: { frames: 14, speed: 220 } },
  getUp: 26, downTime: 34, scoreValue: 250, drop: undefined,
};

export const ACOLYTE: EnemyDef = {
  ...DEMON, id: 'acolyte', name: 'Acólito del Cenit', hp: 24, speedX: 170, speedY: 130, tint: 0xc7a6ff, style: 'ranged', role: 'rango / soporte',
  attack: { ...DEMON.attack, poses: [[0, 'demon_attack_1'], [10, 'demon_attack_2'], [30, 'demon_attack_2'], [34, 'demon_attack_3']], startup: 30, active: 1, total: 54, damage: 0, hitbox: { x: 0, w: 1, y: 0, h: 1 } },
  ranged: { range: [380, 900], windup: 30, speed: 560, damage: 8, recover: 24, keep: 330 },
  ai: { attackRange: 560, alignY: 30, cooldown: [80, 150], slotDist: [520, 700], positionTime: [30, 70], tokenAtFrame: 60, closeSpeedMul: 0.9 },
  scoreValue: 220, getUp: 30, downTime: 36,
};

/** ÉLITE (placeholder TEMP_: arte de Demon con tinte; lento, mucha vida, golpes pesados que derriban). */
export const BRUTE: EnemyDef = {
  ...DEMON, id: 'brute', name: 'Demonio Élite', hp: 130, speedX: 135, speedY: 100, accel: 1800, bodyScale: 1.12,
  hurtbox: { x: -64, w: 128, y: 6, h: 340 }, shadowW: 250, role: 'brute / tank',
  attack: { ...DEMON.attack, damage: 15, hitstun: 26, kbX: 380, startup: 24, active: 5, total: 64, hitbox: { x: 24, w: 215, y: 90, h: 170 }, shake: [5, 9], lunge: 150, hitstop: 7 },
  ai: { ...DEMON.ai, attackRange: 195, cooldown: [60, 110], positionTime: [30, 70], closeSpeedMul: 1.0 },
  scoreValue: 600, tint: 0xffa58a, drop: 'elite', armor: true, getUp: 44, downTime: 46,
};

/** CAPITÁN CENIZA (placeholder TEMP_: arte del Ash Stalker tintado): combo de 2 golpes + salto táctico; presión alta. */
export const WARDEN: EnemyDef = {
  ...STALKER, id: 'warden', name: 'CAPITÁN CENIZA', hp: 360, speedX: 310, speedY: 210, style: 'captain', rehit: 15, role: 'élite / miniboss',
  attack: { ...STALKER.attack, damage: 12, hitstun: 22, hitstop: 6, kbX: 330, shake: [4, 8], total: 52, startup: 14, lunge: 460 },
  pounce: { range: [420, 760], windup: 14, vx: 1000, vz: 480, recover: 22, damage: 13, kbX: 420, hitbox: { x: 0, w: 260, y: 40, h: 230 } },
  ai: { ...STALKER.ai, cooldown: [20, 52], positionTime: [12, 30], retreat: { frames: 18, speed: 260 } },
  scoreValue: 5000, tint: 0xc9a0ff, boss: true, drop: 'elite', armor: true,
};

/** HÉRCULES — boss final (TEMP_hercules_placeholder: arte de Demon ×1.42 tinte dorado; escala constante). Lógica: entities/Hercules.ts. */
export const HERCULES: EnemyDef = {
  ...DEMON, id: 'hercules', name: 'HÉRCULES', hp: 900, speedX: 150, speedY: 90, accel: 1600, bodyScale: 1.42, shadowW: 330,
  hurtbox: { x: -84, w: 168, y: 6, h: 430 }, tint: 0xe8c46a, boss: true, role: 'boss final',
  attack: { ...DEMON.attack, damage: 14, hitbox: { x: 30, w: 270, y: 90, h: 260 } },
  scoreValue: 10000, drop: 'elite',
};




// =====================================================================
//  NIVEL 2 — TIERRAS DE LA TORMENTA (TEMP_LEVEL2_*: arte del Demonio/Stalker con tinte y escala FIJA; la lógica ya es la definitiva)
// =====================================================================
const D2 = { ...DEMON, tier: 2 as const };
const mkAtk = (base: EnemyDef['attack'], o: Partial<EnemyDef['attack']>): EnemyDef['attack'] => ({ ...base, ...o });

/** SAQUEADOR DE LA TORMENTA — soldado básico: combo sencillo de 2 golpes y bloqueo ocasional. */
export const RAIDER: EnemyDef = {
  ...D2, id: 'raider', name: 'Saqueador de la Tormenta', role: 'soldado básico', hp: 50, speedX: 215, tint: 0x9aa684,
  attack: mkAtk(DEMON.attack, { damage: 8, total: 56, startup: 16 }), rehit: 15,
  guard: { chance: 0.004, frames: 34, breakAt: 3 }, scoreValue: 130,
};
/** SABUESO DEL TRUENO — rushdown bajo y animal: carrera + embestida baja + mordida (no es la Bestia Abisal). */
export const HOUND: EnemyDef = {
  ...D2, id: 'hound', name: 'Sabueso del Trueno', role: 'rushdown / feral', hp: 42, speedX: 310, speedY: 210, accel: 5200, tint: 0x7f93b8,
  ...sc(DEMON, 0.96), crouch: 0.6, style: 'pounce', erratic: 0.008,
  hurtbox: { x: -64, w: 128, y: 6, h: 176 }, shadowW: 220,
  attack: mkAtk(DEMON.attack, { poses: [[0, 'demon_attack_1'], [4, 'demon_attack_2'], [10, 'demon_attack_3'], [14, 'demon_attack_4'], [22, 'demon_attack_5']], startup: 10, active: 4, total: 30, hitbox: { x: 18, w: 130, y: 30, h: 110 }, damage: 7, hitstun: 16, kbX: 200, lunge: 340 }),
  pounce: { range: [330, 600], windup: 14, vx: 960, vz: 330, recover: 26, damage: 10, kbX: 330, hitbox: { x: -10, w: 190, y: 8, h: 150 } },
  dash: { range: [420, 800], windup: 16, speed: 820, dur: 26, damage: 9, kbX: 300, recover: 22, hitbox: { x: -20, w: 200, y: 10, h: 120 }, p: 0.5 },
  ai: { ...DEMON.ai, attackRange: 125, cooldown: [30, 80], positionTime: [14, 34], tokenAtFrame: 50, closeSpeedMul: 1.5, slotDist: [260, 440], retreat: { frames: 16, speed: 240 } },
  scoreValue: 190, getUp: 24, downTime: 30,
};
/** Arte anterior (roster/): nórdico de hacha y escudo y sabueso. Conviven con los de campaign_enemies;
 *  enemyArt.restoreNordicLegacy() les copia la configuración previa a ese pack durante el arranque. */
export const NORD_RAIDER: EnemyDef = { ...RAIDER, id: 'nordRaider', name: 'Saqueador Nórdico' };
export const NORD_HOUND: EnemyDef = { ...HOUND, id: 'nordHound', name: 'Sabueso Nórdico' };
/** LANCERO RÚNICO — alcance medio: thrust largo, segundo poke y pequeña carga. */
export const LANCER: EnemyDef = {
  ...STALKER, tier: 2, id: 'lancer', name: 'Lancero Rúnico', role: 'alcance medio', hp: 46, speedX: 190, speedY: 140, accel: 3000, tint: 0xc9b27a, erratic: undefined, shadowW: 205,
  attack: mkAtk(STALKER.attack, { damage: 9, hitbox: { x: 40, w: 440, y: 120, h: 120 }, startup: 17, active: 4, total: 52, lunge: 260, hitstun: 20, kbX: 260 }), rehit: 20,
  dash: { range: [380, 560], windup: 18, speed: 700, dur: 18, damage: 9, kbX: 280, recover: 26, hitbox: { x: 20, w: 440, y: 110, h: 130 }, p: 0.35 },
  ai: { attackRange: 390, alignY: 20, cooldown: [60, 110], slotDist: [380, 520], positionTime: [30, 70], tokenAtFrame: 45, closeSpeedMul: 1.0, retreat: { frames: 20, speed: 220 } },
  scoreValue: 180, getUp: 30, downTime: 36,
};
/** ORÁCULO DE LA TORMENTA — rango/soporte: marca rayos pequeños sobre el jugador, potencia aliados y se desplaza para huir. */
export const ORACLE: EnemyDef = {
  ...ACOLYTE, tier: 2, id: 'oracle', name: 'Oráculo de la Tormenta', role: 'rango / soporte', hp: 26, tint: 0x9fd0ff, speedX: 175,
  ranged: { range: [380, 900], windup: 34, speed: 600, damage: 8, recover: 22, keep: 360 },
  strike: { range: [380, 880], windup: 40, r: 110, warn: 58, dmg: 11, recover: 26, kind: 'bolt', p: 0.55 },
  support: { every: 420, dur: 480, mul: 1.3, range: 640 }, blink: { cooldown: 360, dist: 380 },
  proj: { tint: 0x8fd0ff, blue: true, label: 'DISIPADO' }, scoreValue: 260,
};
/** BERSERKER DE PIEDRA — tank: lento, mucha vida, armadura limitada y golpe al suelo pequeño. */
export const BERSERKER: EnemyDef = {
  ...BRUTE, tier: 2, id: 'berserker', name: 'Berserker de Piedra', role: 'tank / brute', hp: 175, tint: 0xa89a86, ...sc(BRUTE, 1.12 * 1.1),
  attack: mkAtk(BRUTE.attack, { damage: 17, total: 70, startup: 26, hitbox: { x: 30, w: 250, y: 80, h: 190 }, kbX: 420 }),
  slam: { range: 230, windup: 40, radius: 240, damage: 14, recover: 42, p: 0.45 }, kbMul: 0.45,
  scoreValue: 650, drop: 'elite', armor: true,
};
/** CENTINELA DEL RAYO — élite recurrente: guardia con contraataque, desplazamiento corto, rayo cargado. */
export const SENTINEL: EnemyDef = {
  ...DEMON, tier: 2, id: 'sentinel', name: 'Centinela del Rayo', role: 'élite recurrente', hp: 155, speedX: 230, tint: 0x8fb8ff, ...sc(DEMON, 1.12),
  attack: mkAtk(DEMON.attack, { damage: 11, total: 52, startup: 14, hitbox: { x: 24, w: 215, y: 90, h: 170 }, hitstun: 22, kbX: 300 }), rehit: 14,
  guard: { chance: 0.006, frames: 48, breakAt: 5, counter: true },
  dash: { range: [260, 520], windup: 10, speed: 940, dur: 14, damage: 11, kbX: 380, recover: 20, hitbox: { x: 10, w: 230, y: 70, h: 190 }, p: 0.4 },
  strike: { range: [200, 640], windup: 36, r: 120, warn: 52, dmg: 12, recover: 30, kind: 'bolt', p: 0.35 },
  proj: { tint: 0x8fd0ff, blue: true }, scoreValue: 700, drop: 'elite', armor: true, getUp: 40, downTime: 42,
};
/** HERALDO DE THOR — miniboss del sector G (lógica: entities/Boss.ts + data/bosses.ts). */
export const HERALD: EnemyDef = {
  ...DEMON, tier: 2, id: 'herald', name: 'HERALDO DE THOR', role: 'miniboss', hp: 900, speedX: 175, speedY: 100, accel: 1800, tint: 0x7f9fd8, boss: true, ...sc(DEMON, 1.36),
  attack: mkAtk(DEMON.attack, { damage: 14, hitbox: { x: 30, w: 290, y: 90, h: 240 } }), scoreValue: 6000, drop: 'elite',
};
/** THOR — boss final del Nivel 2. */
export const THOR: EnemyDef = {
  ...DEMON, tier: 2, id: 'thor', name: 'THOR', role: 'boss final', hp: 900, speedX: 190, speedY: 100, accel: 2000, tint: 0xa8c4f0, boss: true, ...sc(DEMON, 1.52),
  attack: mkAtk(DEMON.attack, { damage: 16, hitbox: { x: 30, w: 330, y: 90, h: 270 } }), scoreValue: 12000, drop: 'elite',
};

// =====================================================================
//  NIVEL 3 — OLIMPO CAÍDO (TEMP_LEVEL3_*)
// =====================================================================
const D3 = { ...DEMON, tier: 3 as const };
/** LEGIONARIO OLÍMPICO — melee equilibrado, disciplinado: combo corto y guardia ocasional. */
export const LEGIONARY: EnemyDef = {
  ...D3, id: 'legionary', name: 'Legionario Olímpico', role: 'melee equilibrado', hp: 60, speedX: 200, tint: 0xe0d6b4, ...sc(DEMON, 1.04),
  attack: mkAtk(DEMON.attack, { damage: 9, total: 54, startup: 17, hitbox: { x: 24, w: 205, y: 90, h: 160 } }), rehit: 16,
  guard: { chance: 0.006, frames: 40, breakAt: 3 }, ai: { ...DEMON.ai, cooldown: [60, 110], positionTime: [34, 70] }, scoreValue: 150,
};
/** ARPÍA DE BRONCE — hostigadora aérea: vuela bajo, avisa y pica; aterriza expuesta. */
export const HARPY: EnemyDef = {
  ...STALKER, tier: 3, id: 'harpy', name: 'Arpía de Bronce', role: 'hostigadora aérea', hp: 32, speedX: 300, speedY: 220, accel: 4200, tint: 0xd09a5a, erratic: 0.014, ...sc(STALKER, 0.88),
  swoop: { hover: 150, windup: 24, speed: 820, damage: 9, kbX: 300, recover: 42, reach: 170 },
  attack: mkAtk(STALKER.attack, { damage: 7, hitbox: { x: 20, w: 220, y: 90, h: 140 } }),
  ai: { ...STALKER.ai, cooldown: [40, 90], positionTime: [18, 40], slotDist: [260, 420] }, scoreValue: 210,
};
/** ARQUERO DE ÉTER — rango: flecha rápida o disparo cargado; retrocede si lo presionan. */
export const ARCHER: EnemyDef = {
  ...ACOLYTE, tier: 3, id: 'archer', name: 'Arquero de Éter', role: 'rango', hp: 26, tint: 0xbfe6ff, speedX: 185,
  ranged: { range: [420, 1000], windup: 28, speed: 1000, damage: 8, recover: 20, keep: 420 },
  strike: undefined, ai: { ...ACOLYTE.ai, attackRange: 620, slotDist: [560, 760], cooldown: [60, 120], retreat: { frames: 26, speed: 260 } },
  proj: { tint: 0xcfeaff, size: 0.7, blue: false, label: 'FLECHA' }, scoreValue: 240,
};
/** GUARDIÁN DE MÁRMOL — constructo pesado: golpes lentos, golpe al suelo, casi inmune al empuje. */
export const GUARDIAN: EnemyDef = {
  ...BRUTE, tier: 3, id: 'guardian', name: 'Guardián de Mármol', role: 'tank / constructo', hp: 230, tint: 0xd2d4de, speedX: 118, ...sc(BRUTE, 1.12 * 1.18),
  attack: mkAtk(BRUTE.attack, { damage: 16, total: 74, startup: 30, hitbox: { x: 30, w: 260, y: 80, h: 200 }, kbX: 440 }),
  slam: { range: 280, windup: 46, radius: 290, damage: 16, recover: 46, p: 0.5 }, kbMul: 0.2, scoreValue: 800, drop: 'elite', armor: true, getUp: 50, downTime: 50,
};
/** SACERDOTE CELESTIAL — soporte/control: orbe lento, zonas de luz, buff y destello corto. */
export const PRIEST: EnemyDef = {
  ...ACOLYTE, tier: 3, id: 'priest', name: 'Sacerdote Celestial', role: 'soporte / control', hp: 28, tint: 0xfff0b0, speedX: 170,
  ranged: { range: [380, 900], windup: 36, speed: 300, damage: 8, recover: 26, keep: 340 },
  strike: { range: [340, 760], windup: 40, r: 95, warn: 62, dmg: 8, recover: 24, kind: 'aether', p: 0.5 },
  support: { every: 480, dur: 480, mul: 1.3, range: 640 }, blink: { cooldown: 520, dist: 240 },
  proj: { tint: 0xffe49a, size: 1.1, label: 'DISIPADO' }, scoreValue: 270,
};
/** CAMPEÓN DEL AEGIS — élite recurrente: escudo grande, bloqueo, contraataque y escudazo; la guardia se rompe. */
export const CHAMPION: EnemyDef = {
  ...DEMON, tier: 3, id: 'champion', name: 'Campeón del Aegis', role: 'duelista defensivo', hp: 200, speedX: 215, tint: 0xe8c878, ...sc(DEMON, 1.16),
  attack: mkAtk(DEMON.attack, { damage: 11, total: 50, startup: 14, hitbox: { x: 24, w: 225, y: 90, h: 170 }, hitstun: 22, kbX: 300 }), rehit: 14,
  guard: { chance: 0.009, frames: 60, breakAt: 5, counter: true, mul: 0.1 },
  dash: { range: [200, 420], windup: 14, speed: 640, dur: 14, damage: 9, kbX: 560, recover: 24, hitbox: { x: 10, w: 220, y: 60, h: 200 }, knockdown: true, p: 0.4 },
  scoreValue: 750, drop: 'elite', armor: true, getUp: 40, downTime: 44,
};
/** CUSTODIO DEL OLIMPO — miniboss del sector G (lanza ceremonial, escudo, energía celestial). */
export const CUSTODIAN: EnemyDef = {
  ...DEMON, tier: 3, id: 'custodian', name: 'CUSTODIO DEL OLIMPO', role: 'miniboss', hp: 1000, speedX: 165, speedY: 95, accel: 1700, tint: 0xf0dca0, boss: true, ...sc(DEMON, 1.5),
  attack: mkAtk(DEMON.attack, { damage: 15, hitbox: { x: 30, w: 330, y: 90, h: 270 } }), scoreValue: 7000, drop: 'elite',
};
/** ZEUS — boss final del Nivel 3. */
export const ZEUS: EnemyDef = {
  ...DEMON, tier: 3, id: 'zeus', name: 'ZEUS', role: 'boss final', hp: 1200, speedX: 210, speedY: 110, accel: 2200, tint: 0xfff3c8, boss: true, ...sc(DEMON, 1.58),
  attack: mkAtk(DEMON.attack, { damage: 18, hitbox: { x: 30, w: 350, y: 90, h: 280 } }), scoreValue: 15000, drop: 'elite',
};

export const WIDOW: EnemyDef = {
  ...BEAST,id:'widow',name:'Viuda Abisal',role:'feral arácnida',hp:38,speedX:265,speedY:180,
  tint:undefined,crouch:undefined,bodyScale:undefined,shadowW:250,
  hurtbox:{x:-78,w:156,y:6,h:190},
  pounce:{...BEAST.pounce!,windup:26,vx:740,vz:420,damage:9,recover:32},
  scoreValue:280,
};
export const JAILER: EnemyDef = {
  ...DEMON,id:'jailer',name:'Carcelero del Umbral',role:'guardia / contraataque',hp:80,speedX:180,speedY:130,
  attack:{...DEMON.attack,startup:22,active:4,total:52,damage:10,lunge:160,hitbox:{x:24,w:200,y:75,h:170}},
  guard:{chance:.008,frames:36,breakAt:3,counter:true},
  dash:{range:[280,480],windup:20,speed:650,dur:16,damage:9,kbX:320,recover:24,hitbox:{x:15,w:195,y:30,h:230},p:.4},
  ai:{...DEMON.ai,attackRange:185,cooldown:[65,115]},scoreValue:420,
};
export const SIREN: EnemyDef = {
  ...STALKER,id:'siren',name:'Sirena de Ceniza',role:'hostigadora aérea',hp:34,speedX:255,speedY:190,erratic:.008,
  hurtbox:{x:-48,w:96,y:6,h:280},shadowW:205,
  attack:{...STALKER.attack,startup:16,active:4,total:42,damage:7,hitbox:{x:20,w:210,y:45,h:200}},
  swoop:{hover:110,windup:26,speed:750,damage:9,kbX:290,recover:34,reach:160},
  ai:{...STALKER.ai,attackRange:190,slotDist:[300,480],cooldown:[55,100]},scoreValue:320,
};

// =====================================================================
//  NIVEL 4 · INFIERNO — arte TEMP_LEVEL4_*.
//  Identidad de la familia: NO son "demonios genéricos". Son los restos de un
//  ejército que lleva eras ahí abajo: condenados en masa, carceleros con
//  cadena y caballeros que aún recuerdan cómo se formaba una línea.
//  Paleta: negro basalto, hierro oxidado, brasa naranja. El rojo NUNCA en el
//  cuerpo entero (se perdería contra el fondo): sólo en bordes y energía.
// =====================================================================
const D4 = { ...DEMON, tier: 4 as const };
/** CONDENADO — carne de cañón: lento, torpe, pero nunca viene solo. */
export const DAMNED: EnemyDef = {
  ...D4, id: 'damned', name: 'Condenado', role: 'melee básico', hp: 52, speedX: 178, tint: 0x9a8478, ...sc(DEMON, 0.98),
  attack: mkAtk(DEMON.attack, { damage: 8, total: 58, startup: 19, hitbox: { x: 22, w: 195, y: 90, h: 155 } }), rehit: 17,
  ai: { ...DEMON.ai, cooldown: [70, 125], positionTime: [38, 78] }, scoreValue: 160,
};
/** PAVESA — rápida y molesta: entra, pica y se va. Castiga quedarse quieto. */
export const EMBERLING: EnemyDef = {
  ...STALKER, tier: 4, id: 'emberling', name: 'Pavesa', role: 'hostigador rápido', hp: 28, speedX: 315, speedY: 225, accel: 4400,
  tint: 0xff9a4a, erratic: 0.016, ...sc(STALKER, 0.86),
  attack: mkAtk(STALKER.attack, { damage: 7, total: 28, startup: 9, hitbox: { x: 18, w: 190, y: 60, h: 130 }, kbX: 220 }),
  ai: { ...STALKER.ai, cooldown: [34, 78], positionTime: [14, 34], slotDist: [240, 400], retreat: { frames: 22, speed: 300 } }, scoreValue: 230,
};
/** CARCELERO DE CADENAS — tira de ti. Es el que rompe tu posicionamiento. */
export const CHAINWARDEN: EnemyDef = {
  ...BRUTE, tier: 4, id: 'chainwarden', name: 'Carcelero de Cadenas', role: 'tank / control', hp: 215, tint: 0x8a7a66, speedX: 124, ...sc(BRUTE, 1.10),
  attack: mkAtk(BRUTE.attack, { damage: 15, total: 72, startup: 28, hitbox: { x: 34, w: 330, y: 70, h: 190 }, kbX: 400 }),
  slam: { range: 300, windup: 44, radius: 280, damage: 15, recover: 44, p: 0.45 }, kbMul: 0.25,
  scoreValue: 760, drop: 'elite', armor: true, getUp: 50, downTime: 50,
};
/** SACERDOTE DE CENIZA — zonas de brasa a distancia: te mueve, no te mata. */
export const ASHPRIEST: EnemyDef = {
  ...ACOLYTE, tier: 4, id: 'ashpriest', name: 'Sacerdote de Ceniza', role: 'soporte / control', hp: 27, tint: 0xd8a070, speedX: 172,
  ranged: { range: [380, 900], windup: 34, speed: 330, damage: 8, recover: 26, keep: 350 },
  strike: { range: [340, 780], windup: 42, r: 100, warn: 64, dmg: 8, recover: 24, kind: 'aether', p: 0.5 },
  support: { every: 500, dur: 460, mul: 1.28, range: 620 }, blink: { cooldown: 540, dist: 230 },
  proj: { tint: 0xff9a4a, size: 1.05, label: 'CENIZA' }, scoreValue: 280,
};
/** CABALLERO INFERNAL — duelista con guardia: el que enseña a no machacar el botón. */
export const HELLKNIGHT: EnemyDef = {
  ...DEMON, tier: 4, id: 'hellknight', name: 'Caballero Infernal', role: 'duelista defensivo', hp: 210, speedX: 220, tint: 0xb4603c, ...sc(DEMON, 1.18),
  attack: mkAtk(DEMON.attack, { damage: 12, total: 50, startup: 14, hitbox: { x: 24, w: 235, y: 90, h: 175 }, hitstun: 22, kbX: 310 }), rehit: 14,
  guard: { chance: 0.010, frames: 62, breakAt: 5, counter: true, mul: 0.1 },
  dash: { range: [210, 440], windup: 13, speed: 660, dur: 14, damage: 10, kbX: 580, recover: 24, hitbox: { x: 10, w: 230, y: 60, h: 200 }, knockdown: true, p: 0.42 },
  scoreValue: 820, drop: 'elite', armor: true, getUp: 40, downTime: 44,
};
/** INFERNAL — élite: el que obliga a usar especiales. */
export const INFERNAL: EnemyDef = {
  ...DEMON, tier: 4, id: 'infernal', name: 'Infernal', role: 'élite pesado', hp: 330, speedX: 190, speedY: 100, accel: 1900, tint: 0xff7a4a, ...sc(DEMON, 1.34),
  attack: mkAtk(DEMON.attack, { damage: 17, total: 62, startup: 22, hitbox: { x: 30, w: 310, y: 90, h: 250 }, kbX: 460 }),
  kbMul: 0.35, scoreValue: 1800, drop: 'elite', armor: true,
};
/** GUARDIÁN DE LA PUERTA — miniboss del Umbral: el portero del Infierno. */
export const GATEKEEPER: EnemyDef = {
  ...DEMON, tier: 4, id: 'gatekeeper', name: 'GUARDIÁN DE LA PUERTA', role: 'miniboss', hp: 1050, speedX: 160, speedY: 92, accel: 1700, tint: 0xc07a4a, boss: true, ...sc(DEMON, 1.5),
  attack: mkAtk(DEMON.attack, { damage: 15, hitbox: { x: 30, w: 335, y: 90, h: 270 } }), scoreValue: 7500, drop: 'elite',
};
/** AZAEL — PREBOSS. No muere: al caer se retira por una grieta (ver data/bosses.ts). */
export const AZAEL: EnemyDef = {
  ...DEMON, tier: 4, id: 'azael', name: 'AZAEL', role: 'preboss', hp: 1150, speedX: 250, speedY: 125, accel: 2500, tint: 0xf4ece0, boss: true, ...sc(DEMON, 1.42),
  attack: mkAtk(DEMON.attack, { damage: 14, total: 46, startup: 13, hitbox: { x: 28, w: 300, y: 80, h: 250 }, kbX: 380 }), scoreValue: 9000, drop: 'elite',
};
/** SUSANOO — boss final del Nivel 4: velocidad, espada y tormenta. */
export const SUSANOO: EnemyDef = {
  ...DEMON, tier: 4, id: 'susanoo', name: 'SUSANOO', role: 'boss final', hp: 1400, speedX: 265, speedY: 130, accel: 2600, tint: 0x9fe6d8, boss: true, ...sc(DEMON, 1.56),
  attack: mkAtk(DEMON.attack, { damage: 18, total: 44, startup: 12, hitbox: { x: 30, w: 360, y: 90, h: 280 } }), scoreValue: 16000, drop: 'elite',
};

// =====================================================================
//  NIVEL 5 · VACÍO ETERNO — arte TEMP_LEVEL5_*.
//  Identidad: nada de aquí es "carne". Son formas que RECUERDAN haber sido
//  algo. Paleta clara y fría sobre un escenario también claro, así que la
//  legibilidad la dan el contorno oscuro y el tamaño, no el color.
// =====================================================================
const D5 = { ...DEMON, tier: 5 as const };
/** ECO — básico. Se mueve como alguien que ya hizo este camino antes. */
export const ECHO: EnemyDef = {
  ...D5, id: 'echo', name: 'Eco', role: 'melee básico', hp: 58, speedX: 195, tint: 0xc6cde6, ...sc(DEMON, 1.0),
  attack: mkAtk(DEMON.attack, { damage: 9, total: 54, startup: 17, hitbox: { x: 24, w: 205, y: 90, h: 160 } }), rehit: 16,
  ai: { ...DEMON.ai, cooldown: [62, 112] }, scoreValue: 190,
};
/** FRAGMENTO — rápido y errático: no camina, se reubica. */
export const FRAGMENT: EnemyDef = {
  ...STALKER, tier: 5, id: 'fragment', name: 'Fragmento', role: 'hostigador rápido', hp: 30, speedX: 330, speedY: 235, accel: 4600,
  tint: 0xe8f0ff, erratic: 0.018, ...sc(STALKER, 0.84),
  attack: mkAtk(STALKER.attack, { damage: 7, total: 26, startup: 8, hitbox: { x: 18, w: 185, y: 60, h: 130 }, kbX: 230 }),
  blink: { cooldown: 300, dist: 300 },
  ai: { ...STALKER.ai, cooldown: [30, 70], positionTime: [12, 30], slotDist: [230, 390] }, scoreValue: 260,
};
/** GUARDIÁN DEL VACÍO — pesado e imperturbable: hay que rodearlo, no empujarlo. */
export const VOID_GUARDIAN: EnemyDef = {
  ...BRUTE, tier: 5, id: 'voidGuardian', name: 'Guardián del Vacío', role: 'tank', hp: 265, tint: 0x9aa8cc, speedX: 112, ...sc(BRUTE, 1.16),
  attack: mkAtk(BRUTE.attack, { damage: 17, total: 78, startup: 32, hitbox: { x: 30, w: 270, y: 80, h: 205 }, kbX: 450 }),
  slam: { range: 290, windup: 48, radius: 300, damage: 17, recover: 48, p: 0.5 }, kbMul: 0.18,
  scoreValue: 900, drop: 'elite', armor: true, getUp: 52, downTime: 52,
};
/** ORÁCULO DEL VACÍO — rango puro: te obliga a cerrar distancia por el camino malo. */
export const ORACLE_VOID: EnemyDef = {
  ...ACOLYTE, tier: 5, id: 'oracleVoid', name: 'Oráculo del Vacío', role: 'rango / soporte', hp: 29, tint: 0xbfe4ff, speedX: 176,
  ranged: { range: [420, 980], windup: 32, speed: 360, damage: 9, recover: 24, keep: 400 },
  strike: { range: [360, 820], windup: 44, r: 105, warn: 66, dmg: 9, recover: 24, kind: 'aether', p: 0.5 },
  support: { every: 470, dur: 470, mul: 1.3, range: 660 }, blink: { cooldown: 500, dist: 250 },
  proj: { tint: 0xd8e8ff, size: 1.0, blue: true, label: 'VISIÓN' }, scoreValue: 300,
};
/** SOMBRA — flanqueadora: su gracia es aparecer por donde no miras. */
export const SHADOW: EnemyDef = {
  ...STALKER, tier: 5, id: 'shadow', name: 'Sombra', role: 'flanqueadora', hp: 46, speedX: 290, speedY: 240, accel: 4000,
  tint: 0x5a6080, erratic: 0.010, ...sc(STALKER, 1.0),
  attack: mkAtk(STALKER.attack, { damage: 10, total: 34, startup: 11, hitbox: { x: 20, w: 215, y: 70, h: 160 }, kbX: 280 }),
  blink: { cooldown: 380, dist: 420 },
  ai: { ...STALKER.ai, cooldown: [48, 96], positionTime: [20, 44], slotDist: [300, 520], retreat: { frames: 20, speed: 320 } }, scoreValue: 340,
};
/** ASCENDIDO — élite y miniboss del nivel: lo que queda de alguien que lo logró. */
export const ASCENDED: EnemyDef = {
  ...DEMON, tier: 5, id: 'ascended', name: 'ASCENDIDO', role: 'élite / miniboss', hp: 1100, speedX: 215, speedY: 110, accel: 2100, tint: 0xffeec8, boss: true, ...sc(DEMON, 1.46),
  attack: mkAtk(DEMON.attack, { damage: 16, total: 52, startup: 16, hitbox: { x: 30, w: 330, y: 90, h: 265 } }), scoreValue: 8000, drop: 'elite',
};
/** BUDA — boss del Nivel 5: precisión, contragolpe y control. */
export const BUDA: EnemyDef = {
  ...DEMON, tier: 5, id: 'buda', name: 'BUDA', role: 'boss final', hp: 1500, speedX: 180, speedY: 105, accel: 1900, tint: 0xffe6b8, boss: true, ...sc(DEMON, 1.6),
  attack: mkAtk(DEMON.attack, { damage: 17, total: 56, startup: 18, hitbox: { x: 30, w: 340, y: 90, h: 280 } }), scoreValue: 18000, drop: 'elite',
};

// =====================================================================
//  MINI NIVEL 6 · EL ORIGEN ROTO — arte TEMP_LEVEL6_*.
//  Pocos enemigos a propósito: el mini nivel es un camino, no una criba.
// =====================================================================
/** CORRUPTO — enemigo de cualquier nivel anterior, ya roto por la grieta. */
export const CORRUPTED: EnemyDef = {
  ...DEMON, tier: 6, id: 'corrupted', name: 'Corrupto', role: 'melee corrompido', hp: 72, speedX: 215, tint: 0xc8a0d8, ...sc(DEMON, 1.06),
  attack: mkAtk(DEMON.attack, { damage: 11, total: 50, startup: 15, hitbox: { x: 24, w: 220, y: 90, h: 170 } }), rehit: 15,
  scoreValue: 320,
};
/** ECO DE GRIETA — aparece, golpea y se deshace. No persigue: interrumpe. */
export const RIFT_ECHO: EnemyDef = {
  ...STALKER, tier: 6, id: 'riftEcho', name: 'Eco de Grieta', role: 'interruptor', hp: 34, speedX: 320, speedY: 230, accel: 4500,
  tint: 0xffd0a0, erratic: 0.014, ...sc(STALKER, 0.9),
  attack: mkAtk(STALKER.attack, { damage: 9, total: 30, startup: 10, hitbox: { x: 18, w: 200, y: 60, h: 140 }, kbX: 250 }),
  blink: { cooldown: 260, dist: 380 }, scoreValue: 360,
};
/** AZAEL — FORMA DEL ORIGEN. Boss final de la campaña. */
export const AZAEL_FINAL: EnemyDef = {
  ...DEMON, tier: 6, id: 'azaelFinal', name: 'AZAEL — FORMA DEL ORIGEN', role: 'boss final de campaña', hp: 1800,
  speedX: 270, speedY: 135, accel: 2700, tint: 0xfff0d0, boss: true, ...sc(DEMON, 1.62),
  attack: mkAtk(DEMON.attack, { damage: 19, total: 44, startup: 12, hitbox: { x: 30, w: 370, y: 90, h: 290 } }), scoreValue: 25000, drop: 'elite',
};

export const GLACIAL_RAIDER:EnemyDef={
 ...STALKER,id:'glacialRaider',name:'Saqueador Glacial',tier:2,role:'rusher glacial',hp:64,speedX:280,speedY:195,accel:3900,
 tint:undefined,bodyScale:undefined,crouch:undefined,visual:undefined,boss:false,bodyHeight:335,shadowW:220,hurtbox:{x:-55,w:110,y:8,h:300},
 attack:mkAtk(STALKER.attack,{startup:24,active:5,total:64,damage:9,lunge:220,hitbox:{x:18,w:245,y:55,h:220}}),
 ai:{...STALKER.ai,attackRange:230,cooldown:[58,100],positionTime:[22,44],slotDist:[280,460],retreat:{frames:28,speed:310}},erratic:undefined,scoreValue:380,downTime:38,getUp:32,
};
export const CRIMSON_WARLOCK:EnemyDef={
 ...ACOLYTE,id:'crimsonWarlock',name:'Brujo Carmesí',tier:4,role:'caster / support',hp:62,speedX:155,speedY:115,accel:2200,
 tint:undefined,bodyScale:undefined,crouch:undefined,visual:undefined,boss:false,bodyHeight:365,shadowW:230,hurtbox:{x:-60,w:120,y:8,h:330},
 attack:mkAtk(ACOLYTE.attack,{startup:40,active:1,total:78,damage:0}),ranged:{range:[400,900],windup:40,speed:360,damage:6,recover:38,keep:390},
 proj:{tint:0xd94468,size:1,effect:'cursedfire',statuses:['burning','cursed'],label:'FUEGO MALDITO'},ai:{...ACOLYTE.ai,cooldown:[85,140],positionTime:[36,70]},scoreValue:480,downTime:38,getUp:34,
};
export const VOID_HERALD:EnemyDef={
 ...ACOLYTE,id:'voidHerald',name:'Heraldo del Vacío',tier:5,role:'summoner / control',hp:96,speedX:135,speedY:105,accel:2000,
 tint:undefined,bodyScale:undefined,crouch:undefined,visual:undefined,boss:false,bodyHeight:390,shadowW:240,hurtbox:{x:-65,w:130,y:8,h:355},
 attack:mkAtk(ACOLYTE.attack,{startup:44,active:1,total:86,damage:0}),ranged:{range:[400,940],windup:44,speed:340,damage:7,recover:42,keep:420},
 proj:{tint:0xa575d8,size:1,effect:'voidmark',statuses:['timeMarked'],label:'MARCA DEL VACÍO'},ai:{...ACOLYTE.ai,cooldown:[100,155],positionTime:[40,76]},scoreValue:620,downTime:42,getUp:36,
};

export const ENEMY_DEFS: Record<EnemyId, EnemyDef> = {
  glacialJailer:{...BERSERKER,id:'glacialJailer',name:'Carcelero Glacial',tier:2},
  runesmith:{...ORACLE,id:'runesmith',name:'Forjador de la Tormenta',tier:2},
  sphinx:{...HOUND,id:'sphinx',name:'Esfinge Caída',tier:3},
  talos:{...GUARDIAN,id:'talos',name:'Autómata de Talos',tier:3},
  ceraunophore:{...ARCHER,id:'ceraunophore',name:'Portador del Cerauno',tier:3},
  kitsune:{...SHADOW,id:'kitsune',name:'Kitsune Umbría',tier:4},
  tengu:{...HARPY,id:'tengu',name:'Tengu del Viento',tier:4},
  fallenBodhisattva:{...VOID_GUARDIAN,id:'fallenBodhisattva',name:'Bodhisattva Caído',tier:5},
  lotusWraith:{...HARPY,id:'lotusWraith',name:'Espectro del Loto',tier:5},
  karmaWeaver:{...ORACLE_VOID,id:'karmaWeaver',name:'Tejedor del Karma',tier:5},
  glacialRaider:GLACIAL_RAIDER,crimsonWarlock:CRIMSON_WARLOCK,voidHerald:VOID_HERALD,
  demon: DEMON, stalker: STALKER, beast: BEAST, acolyte: ACOLYTE, brute: BRUTE, warden: WARDEN, hercules: HERCULES,
  raider: RAIDER, hound: HOUND, nordRaider: NORD_RAIDER, nordHound: NORD_HOUND, lancer: LANCER, oracle: ORACLE, berserker: BERSERKER, sentinel: SENTINEL, herald: HERALD, thor: THOR,
  legionary: LEGIONARY, harpy: HARPY, archer: ARCHER, guardian: GUARDIAN, priest: PRIEST, champion: CHAMPION, custodian: CUSTODIAN, zeus: ZEUS,
  widow:WIDOW,jailer:JAILER,siren:SIREN,
  // NIVEL 4 · INFIERNO
  damned: DAMNED, emberling: EMBERLING, chainwarden: CHAINWARDEN, ashpriest: ASHPRIEST, hellknight: HELLKNIGHT, infernal: INFERNAL,
  gatekeeper: GATEKEEPER, azael: AZAEL, susanoo: SUSANOO,
  // NIVEL 5 · VACÍO ETERNO
  echo: ECHO, fragment: FRAGMENT, voidGuardian: VOID_GUARDIAN, oracleVoid: ORACLE_VOID, shadow: SHADOW, ascended: ASCENDED, buda: BUDA,
  // MINI NIVEL 6 · EL ORIGEN ROTO
  corrupted: CORRUPTED, riftEcho: RIFT_ECHO, azaelFinal: AZAEL_FINAL,
};
