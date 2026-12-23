import type { AmbientKind } from '../core/Sfx';
import type { LightMode } from './ambient/FlickeringLight';
import type { HazardDef } from './ambient/Hazard';
import type { EnvAnimKind } from './ambient/EnvironmentalAnimation';
import { L1 } from './level1';
import { ASH_STREET_END, ASH_STREET_STEAM_DRAIN } from './envConfig';

// =====================================================================
//  NIVEL 1 — DEFINICIÓN POR DATOS DE LOS 8 SECTORES (ambiente vivo).
//  Nada de listas gigantes en las escenas: LevelScene sólo crea un SectorRuntime con SECTORS_L1.
//  Cada sector declara: ambiente sonoro, luces (con modo de parpadeo propio), objetos animados, partículas,
//  hazards, eventos ambientales y primer plano. El arte es TEMP_ (placeholders declarados en el README).
//  Para un NIVEL 2: crear otro array de SectorDef y pasarlo al runtime; no hay que tocar el código de sistemas.
// =====================================================================

// ---------------------------------------------------------------- tipos
export type LightKind = 'post' | 'hang' | 'beacon' | 'neon' | 'glow';
export interface LightDef {
  id?: string;
  kind: LightKind;
  x: number; y: number;
  mode: LightMode;
  color?: number;
  size?: number;
  seed?: number;
  /** Textura para 'neon'. */
  img?: string;
  speed?: number;
  depth?: number;
}

export type AnimKind = 'fan' | 'valve' | 'gauge' | 'generator' | 'monitor' | 'panel' | 'hangSign' | 'chain' | 'cable' | 'shakeDoor' | 'dumpster' | 'flag';
export interface AnimDef {
  id?: string;
  kind: AnimKind;
  x: number; y: number;
  s?: number; amp?: number; speed?: number; flip?: boolean; tint?: number;
  depth?: number;
  /** Etiqueta de grupo: 'machine' = sólo se mueve cuando arranca la maquinaria. */
  tag?: string;
  /** Empieza apagada hasta que un evento la active. */
  off?: boolean;
}

export type PartPreset = 'papers' | 'drips' | 'ripples' | 'steamLow' | 'sparks' | 'dust' | 'embers' | 'smokeLow' | 'mist' | 'ash' | 'rubble' | 'leaves' | 'gold' | 'wisps' | 'petals' | 'marble' | 'spray';
export interface PartDef { preset: PartPreset; x0: number; x1: number; y?: number; h?: number; rate?: number; id?: string; depth?: number; }

export interface FgDef { x: number; y: number; key: string; sf?: number; s?: number; a?: number; flip?: boolean; tint?: number; sway?: number; origin?: [number, number] }

/** Acción de evento: ver SectorRuntime.actions. */
export interface EventDef {
  id: string;
  /** Se dispara la primera vez que el jugador pasa por esta x. */
  atX?: number;
  /** Recurrente cada [min,max] ms mientras el jugador está en `range`. */
  every?: [number, number]; range?: [number, number];
  /** Sólo por señal (Stage.events → trigger). */
  action: string;
  args?: Record<string, unknown>;
}

export interface SectorDef {
  id: string; name: string; x0: number; x1: number;
  ambient: AmbientKind;
  lights: LightDef[];
  anim: AnimDef[];
  parts: PartDef[];
  hazards: HazardDef[];
  events: EventDef[];
  foreground: FgDef[];
}

export interface FactoryPiece { k: 'pipeH' | 'pipeV' | 'boiler' | 'tank' | 'catwalk' | 'stripe' | 'drain' | 'puddle' | 'crate' | 'plate'; dx: number; y?: number; w?: number; h?: number; s?: number; tint?: number; a?: number }

/** Capa lejana de la ciudad (sector A y G): torres con antenas, ventanas titilantes, balizas, humo, voladores. */
export interface FarLifeDef { x0: number; x1: number; towers: number; flyers: number; smoke: number; flashEvery: [number, number]; burn?: boolean }
export const FARLIFE_L1: FarLifeDef[] = [
  { x0: 0, x1: L1.alley[0] + 800, towers: 15, flyers: 4, smoke: 4, flashEvery: [7000, 14000] },
  { x0: L1.ruins[0] - 800, x1: L1.worldW, towers: 15, flyers: 5, smoke: 7, flashEvery: [4000, 9000], burn: true },
];

// ---------------------------------------------------------------- piezas estáticas de la planta industrial (dx relativo a L1.factory[0])
export const FACTORY_PIECES: FactoryPiece[] = [
  // tuberías maestras y risers
  { k: 'pipeH', dx: 0, y: 40, w: 3200, h: 64, tint: 0x6a7a8a }, { k: 'pipeH', dx: 0, y: 112, w: 1900, h: 40, tint: 0x8a5a48 }, { k: 'pipeH', dx: 1300, y: 112, w: 1900, h: 40, tint: 0x5a7a74 },
  { k: 'pipeH', dx: 200, y: 190, w: 2600, h: 34, tint: 0x6a6a72 },
  { k: 'pipeV', dx: 440, y: 40, h: 560 }, { k: 'pipeV', dx: 1110, y: 40, h: 520, w: 44 }, { k: 'pipeV', dx: 1980, y: 40, h: 540 }, { k: 'pipeV', dx: 2760, y: 40, h: 520, w: 44 },
  { k: 'pipeV', dx: 2130, y: 40, h: 510, w: 34 },
  // pasarelas (catwalks) a media altura
  { k: 'catwalk', dx: 220, y: 300, w: 1280, s: 1 }, { k: 'catwalk', dx: 1760, y: 270, w: 1280, s: 1 },
  // calderas y depósitos
  { k: 'boiler', dx: 800, s: 1.2 }, { k: 'tank', dx: 1800, s: 1.05 }, { k: 'tank', dx: 2950, s: 1.0 },
  // suelo: franjas de peligro bajo la prensa, desagües, charcos, cajas
  { k: 'stripe', dx: 1530, y: 905, w: 360, h: 26 }, { k: 'stripe', dx: 1530, y: 1002, w: 360, h: 26 },
  { k: 'drain', dx: 700, y: 960 }, { k: 'drain', dx: 2250, y: 900 },
  { k: 'puddle', dx: 380, y: 940, w: 240 }, { k: 'puddle', dx: 1250, y: 990, w: 300 }, { k: 'puddle', dx: 2100, y: 930, w: 260 }, { k: 'puddle', dx: 2800, y: 985, w: 220 },
  { k: 'crate', dx: 100, y: 756 }, { k: 'crate', dx: 3060, y: 754, s: 0.9, a: 3 },
];

const F = L1.factory[0], S = L1.sewer[0], A = L1.alley[0], C = L1.descent[0], E = L1.exitStairs[0], G = L1.ruins[0], H = L1.arena[0];
const AMBER = 0xffb060, COLD = 0xe8f2ff, RED = 0xff3a2a;

// ---------------------------------------------------------------- SECTORES
export const SECTORS_L1: SectorDef[] = [
  // ============================================================ A · CALLE PRINCIPAL
  {
    id: 'street', name: 'CALLE PRINCIPAL', x0: 0, x1: L1.alley[0], ambient: 'city',
    lights: [
      { kind: 'post', x: 4300, y: 706, mode: 'steady', color: AMBER, seed: 5 },
      { kind: 'post', x: 5150, y: 706, mode: 'fail', color: COLD, seed: 27 },
      { kind: 'neon', x: 3700, y: 400, mode: 'buzz', img: 'l1_sign_pharm', color: 0x3aff8a, size: 330, seed: 29 },
    ],
    anim: [
      { kind: 'hangSign', x: 4700, y: 460, s: 0.8, amp: 3, speed: 0.8, depth: 706 },
      { kind: 'cable', x: 4500, y: 110, amp: 2, depth: 690 },
    ],
    parts: [
      { preset: 'papers', x0: 1770, x1: 2010, y: 720, h: 22, rate: .25 },
      { preset: 'steamLow', x0: ASH_STREET_STEAM_DRAIN.x - 10, x1: ASH_STREET_STEAM_DRAIN.x + 12,
        y: ASH_STREET_STEAM_DRAIN.y, h: 9, rate: .65, depth: 740 },
      { preset: 'papers', x0: ASH_STREET_END, x1: L1.alley[0], y: 780, h: 220, rate: 1.1 },
      { preset: 'smokeLow', x0: ASH_STREET_END, x1: 4500, y: 760, h: 20, rate: 0.8 },
    ],
    hazards: [],
    events: [
      { id: 'streetBlast', every: [11000, 19000], range: [0, L1.alley[0]], action: 'distantBlast', args: { power: 0.6 } },
    ],
    foreground: [],
  },
  // ============================================================ B · CALLEJÓN
  {
    id: 'alley', name: 'CALLEJÓN', x0: A, x1: L1.alley[1], ambient: 'city',
    lights: [
      { kind: 'hang', x: A + 600, y: 20, mode: 'buzz', color: AMBER, seed: 71 }, { kind: 'hang', x: A + 1330, y: 20, mode: 'fail', color: AMBER, seed: 74 },
      { kind: 'hang', x: A + 2050, y: 20, mode: 'broken', color: AMBER, seed: 77, id: 'alleyBroken' },
      { kind: 'beacon', x: L1.door - 60, y: 330, mode: 'pulse', color: RED, seed: 4 },
      { kind: 'neon', x: A + 1200, y: 560, mode: 'fail', img: 'l1_sign_bar', color: 0xff3aa0, size: 280, seed: 33 },
    ],
    anim: [
      { id: 'dump1', kind: 'dumpster', x: A + 1300, y: 758, s: 1, depth: 758 },
      { kind: 'shakeDoor', x: A + 800, y: 700, s: 0.62, amp: 3.5, depth: -71, tint: 0x8a8090 },
      { kind: 'hangSign', x: A + 1750, y: 440, s: 0.85, amp: 4, depth: 700 },
      { kind: 'cable', x: A + 350, y: 90, amp: 3, depth: -73 }, { kind: 'cable', x: A + 1650, y: 80, amp: 3, depth: -73 }, { kind: 'cable', x: A + 2250, y: 80, amp: 3, depth: -73 },
    ],
    parts: [
      { preset: 'drips', x0: A + 200, x1: A + 2500, y: 110, h: 10, rate: 3.2 },
      { preset: 'ripples', x0: A + 200, x1: A + 2500, y: 800, h: 230, rate: 3 },
      { preset: 'steamLow', x0: A + 500, x1: A + 700, y: 740, h: 10, rate: 2.2, id: 'alleyGrate1' },
      { preset: 'steamLow', x0: A + 1900, x1: A + 2100, y: 740, h: 10, rate: 2.2, id: 'alleyGrate2' },
      { preset: 'papers', x0: A, x1: L1.alley[1], y: 800, h: 200, rate: 0.6 },
    ],
    hazards: [{ id: 'alleyPipe', kind: 'pipe', x: A + 1650, y: 900, w: 130, d: 50, cycle: [650, 1000, 3200], damage: 5, phase: 900 }],
    events: [
      { id: 'dumpShove', atX: A + 700, action: 'dumpsterShove', args: { id: 'dump1', dx: -90 } },
      { id: 'alleyAmbush', action: 'dumpsterShove', args: { id: 'dump1', dx: 60 } },
    ],
    foreground: [{ x: A + 1000, y: -10, key: 'TEMP_cable', sf: 1.25, s: 1.5, a: 0.95, sway: 2, origin: [0.5, 0] }],
  },
  // ============================================================ C · DESCENSO
  {
    id: 'descent', name: 'DESCENSO', x0: C, x1: L1.descent[1], ambient: 'sewer',
    lights: [
      { id: 'c1', kind: 'beacon', x: C + 420, y: 150, mode: 'pulse', color: RED, seed: 2 }, { id: 'c2', kind: 'beacon', x: C + 880, y: 250, mode: 'pulse', color: RED, seed: 5 },
      { id: 'c3', kind: 'beacon', x: C + 1320, y: 360, mode: 'strobe', color: RED, seed: 9, speed: 0.5 },
    ],
    anim: [{ kind: 'cable', x: C + 700, y: 80, amp: 2, depth: -73 }, { kind: 'chain', x: C + 1100, y: 60, s: 0.7, amp: 2, depth: -73 }],
    parts: [{ preset: 'drips', x0: C + 200, x1: C + 1400, y: 140, h: 10, rate: 1.6 }, { preset: 'dust', x0: C, x1: L1.descent[1], y: 0, h: 20, rate: 0.5 }],
    hazards: [],
    events: [{ id: 'descentFail', atX: C + 560, action: 'lightsFail', args: { ids: ['c1', 'c2', 'c3'], ms: 2400 } }],
    foreground: [],
  },
  // ============================================================ D · ALCANTARILLADO
  {
    id: 'sewer', name: 'ALCANTARILLADO', x0: S, x1: L1.sewer[1], ambient: 'sewer',
    lights: [
      { kind: 'beacon', x: S + 1800, y: 340, mode: 'blink', color: RED, seed: 6, speed: 0.6 },
    ],
    anim: [
      { kind: 'valve', x: S + 700, y: 330, s: 1.0, amp: 1, speed: 0.4, depth: -74 }, { kind: 'valve', x: S + 2100, y: 420, s: 1.1, amp: 1, speed: 0.3, depth: -74 },
      { kind: 'cable', x: S + 1200, y: 100, amp: 2, depth: -73 }, { kind: 'cable', x: S + 2500, y: 100, amp: 2, depth: -73 },
    ],
    parts: [
      { preset: 'drips', x0: S + 100, x1: S + 3000, y: 120, h: 10, rate: 4 },
      { preset: 'ripples', x0: S + 100, x1: S + 3000, y: 810, h: 220, rate: 4.5 },
      { preset: 'mist', x0: S + 1000, x1: S + 2900, y: 880, h: 130, rate: 2.5 },
      { preset: 'steamLow', x0: S + 500, x1: S + 560, y: 560, h: 10, rate: 1.5, id: 'sewerVent' },
    ],
    hazards: [
      { id: 'sewerPipe', kind: 'pipe', x: S + 480, y: 900, w: 130, d: 50, cycle: [700, 1100, 3400], damage: 5, phase: 500 },
      { id: 'sewerShock1', kind: 'electric', x: S + 1500, y: 930, w: 240, d: 48, cycle: [900, 650, 3000], damage: 8, phase: 1200 },
      { id: 'sewerShock2', kind: 'electric', x: S + 2400, y: 975, w: 260, d: 48, cycle: [900, 650, 3200], damage: 8, phase: 2400 },
    ],
    events: [{ id: 'sewerSteam', atX: S + 380, action: 'forceHazard', args: { id: 'sewerPipe' } }],
    foreground: [{ x: S + 1600, y: -10, key: 'TEMP_cable', sf: 1.25, s: 1.4, a: 0.9, sway: 1.5, origin: [0.5, 0] }],
  },
  // ============================================================ E · PLANTA INDUSTRIAL / CÁMARA DE VÁLVULAS
  {
    id: 'factory', name: 'PLANTA INDUSTRIAL', x0: F, x1: L1.factory[1], ambient: 'factory',
    lights: [
      { kind: 'hang', x: F + 330, y: 20, mode: 'buzz', color: AMBER, seed: 91 }, { kind: 'hang', x: F + 800, y: 20, mode: 'fail', color: COLD, seed: 93, id: 'fHang2' },
      { kind: 'hang', x: F + 1250, y: 20, mode: 'steady', color: AMBER, seed: 95 }, { kind: 'hang', x: F + 1750, y: 20, mode: 'broken', color: AMBER, seed: 97 },
      { kind: 'hang', x: F + 2250, y: 20, mode: 'buzz', color: COLD, seed: 99 }, { kind: 'hang', x: F + 2760, y: 20, mode: 'fail', color: AMBER, seed: 101 },
      { kind: 'beacon', x: F + 400, y: 235, mode: 'blink', color: AMBER, seed: 1 }, { kind: 'beacon', x: F + 1350, y: 235, mode: 'strobe', color: RED, seed: 3, speed: 0.5 },
      { kind: 'beacon', x: F + 2200, y: 235, mode: 'blink', color: AMBER, seed: 5 }, { kind: 'beacon', x: F + 3000, y: 235, mode: 'pulse', color: RED, seed: 7 },
      { kind: 'glow', x: F + 1450, y: 600, mode: 'pulse', color: 0xff7a30, size: 520, seed: 11 },   // brasa de la caldera grande
    ],
    anim: [
      // ventiladores en huecos del muro (giran sólo con la maquinaria encendida)
      { id: 'fan1', kind: 'fan', x: F + 700, y: 330, s: 1, speed: 1.2, tag: 'machine', off: true, depth: -74 }, { id: 'fan2', kind: 'fan', x: F + 1650, y: 250, s: 1.15, speed: 1.0, tag: 'machine', off: true, depth: -74 },
      { id: 'fan3', kind: 'fan', x: F + 2600, y: 330, s: 1, speed: 1.3, tag: 'machine', off: true, depth: -74 },
      // válvulas, manómetros y paneles
      { id: 'v1', kind: 'valve', x: F + 1110, y: 460, s: 1.5, speed: 0.5, tag: 'machine', off: true, depth: -73.9 }, { id: 'v2', kind: 'valve', x: F + 2760, y: 440, s: 1.4, speed: 0.5, tag: 'machine', off: true, depth: -73.9 },
      { kind: 'gauge', x: F + 440, y: 410, s: 1.1, depth: -73.9 }, { kind: 'gauge', x: F + 1980, y: 360, s: 1.2, depth: -73.9 }, { kind: 'gauge', x: F + 2760, y: 380, s: 1.0, depth: -73.9 },
      { kind: 'panel', x: F + 260, y: 700, s: 1, depth: -73.5 }, { kind: 'panel', x: F + 1010, y: 700, s: 1, depth: -73.5 }, { kind: 'panel', x: F + 2150, y: 700, s: 1, depth: -73.5 }, { kind: 'panel', x: F + 3020, y: 700, s: 1, depth: -73.5 },
      { kind: 'monitor', x: F + 320, y: 560, s: 1, depth: -73.4 }, { kind: 'monitor', x: F + 1060, y: 560, s: 1, depth: -73.4 }, { kind: 'monitor', x: F + 2210, y: 560, s: 1, depth: -73.4 },
      // The two destructible machine controllers own the generators; no decorative duplicates.
      { kind: 'chain', x: F + 800, y: 30, s: 1, amp: 2, depth: -73 }, { kind: 'chain', x: F + 1700, y: 30, s: 1.1, amp: 2.5, depth: -73 }, { kind: 'chain', x: F + 2450, y: 30, s: 1, amp: 2, depth: -73 },
    ],
    parts: [
      { preset: 'steamLow', x0: F + 480, x1: F + 620, y: 700, h: 10, rate: 2, id: 'fSteam1' },
      { preset: 'steamLow', x0: F + 1100, x1: F + 1140, y: 440, h: 10, rate: 1.8 },
      { preset: 'steamLow', x0: F + 2750, x1: F + 2790, y: 430, h: 10, rate: 1.8 },
      { preset: 'sparks', x0: 13380, x1: 13460, y: 700, h: 30, rate: 0, id: 'genSparks1' },
      { preset: 'sparks', x0: 15380, x1: 15460, y: 700, h: 30, rate: 0, id: 'genSparks2' },
      { preset: 'dust', x0: F, x1: L1.factory[1], y: 0, h: 20, rate: 0.7 },
      { preset: 'drips', x0: F + 200, x1: F + 3000, y: 200, h: 10, rate: 1.4 },
      { preset: 'ripples', x0: F + 200, x1: F + 3000, y: 840, h: 200, rate: 2 },
    ],
    hazards: [
      { id: 'fSteam1', kind: 'steam', x: F + 620, y: 905, w: 150, d: 52, cycle: [800, 1300, 2900], damage: 6, phase: 600 },
      { id: 'fSteam2', kind: 'steam', x: F + 1380, y: 975, w: 150, d: 52, cycle: [800, 1300, 3100], damage: 6, phase: 1900 },
      { id: 'fPress1', kind: 'press', x: F + 1710, y: 955, w: 200, d: 60, cycle: [1100, 450, 3200], damage: 12, phase: 800 },
      { id: 'fShock', kind: 'electric', x: F + 2330, y: 940, w: 250, d: 50, cycle: [900, 700, 2800], damage: 8, phase: 1500 },
      { id: 'fSteam3', kind: 'steam', x: F + 2840, y: 900, w: 150, d: 52, cycle: [800, 1300, 3000], damage: 6, phase: 2200 },
    ],
    events: [
      { id: 'machineStart', action: 'machineStart' },
      { id: 'factoryWave2', action: 'hazardsAll', args: { ids: ['fSteam1', 'fSteam2'] } },
      { id: 'factoryWave3', action: 'hazardsAll', args: { ids: ['fShock', 'fSteam3'] } },
      { id: 'genSparkA', every: [3200, 6500], range: [F + 900, F + 1500], action: 'sparkBurst', args: { part: 'genSparks1', x: F + 1225 } },
      { id: 'genSparkB', every: [3200, 6500], range: [F + 1900, F + 2900], action: 'sparkBurst', args: { part: 'genSparks2', x: F + 2275 } },
    ],
    foreground: [
      { x: F + 600, y: -20, key: 'TEMP_factory_chain', sf: 1.25, s: 1.3, a: 0.95, sway: 2, origin: [0.5, 0] }, { x: F + 1500, y: -20, key: 'TEMP_cable', sf: 1.25, s: 1.7, a: 0.95, sway: 2, origin: [0.5, 0] },
      { x: F + 2900, y: -20, key: 'TEMP_factory_chain', sf: 1.25, s: 1.2, a: 0.95, sway: 2.5, origin: [0.5, 0] },
    ],
  },
  // ============================================================ F · SALIDA A SUPERFICIE
  {
    id: 'exit', name: 'SALIDA A SUPERFICIE', x0: E, x1: L1.exitStairs[1], ambient: 'wind',
    lights: [{ kind: 'glow', x: L1.exitStairs[1] - 200, y: 520, mode: 'pulse', color: 0xff8a40, size: 700, seed: 3 }],
    anim: [{ kind: 'cable', x: E + 500, y: 80, amp: 3, depth: -73 }, { kind: 'chain', x: E + 1150, y: 0, s: .8, amp: 2, depth: -73 }],
    parts: [
      { preset: 'ash', x0: E + 600, x1: L1.exitStairs[1], y: 150, h: 500, rate: 6 },
      { preset: 'dust', x0: E, x1: L1.exitStairs[1], y: 0, h: 20, rate: 0.9 },
    ],
    hazards: [],
    events: [
      { id: 'exitTremor', atX: E + 700, action: 'tremor', args: { power: 1, ms: 1400 } },
      { id: 'exitTremor2', atX: E + 1150, action: 'tremor', args: { power: 0.7, ms: 900 } },
    ],
    foreground: [],
  },
  // ============================================================ G · CALLE DESTRUIDA
  {
    id: 'ruins', name: 'CALLE DESTRUIDA', x0: G, x1: L1.ruins[1], ambient: 'wind',
    lights: [
      { kind: 'post', x: G + 700, y: 706, mode: 'broken', color: AMBER, seed: 52 }, { kind: 'post', x: G + 2100, y: 706, mode: 'fail', color: AMBER, seed: 54 },
      { kind: 'glow', x: G + 1300, y: 600, mode: 'pulse', color: 0xff6a20, size: 600, seed: 12, depth: 8795 }, { kind: 'glow', x: G + 2900, y: 620, mode: 'pulse', color: 0xff6a20, size: 600, seed: 14, depth: 8795 },
    ],
    anim: [
      { kind: 'hangSign', x: G + 1000, y: 480, s: 0.9, amp: 6, speed: 1.4, depth: 706, tint: 0x8a8090 }, { kind: 'cable', x: G + 1700, y: 120, amp: 4, speed: 1.4, depth: 690 },
      { kind: 'chain', x: G + 2500, y: 0, s: .9, amp: 2, depth: 690 },
    ],
    parts: [
      { preset: 'embers', x0: G, x1: L1.ruins[1], y: 700, h: 300, rate: 7 }, { preset: 'smokeLow', x0: G, x1: L1.ruins[1], y: 760, h: 20, rate: 1.6 },
      { preset: 'papers', x0: G, x1: L1.ruins[1], y: 780, h: 200, rate: 1.2 }, { preset: 'ash', x0: G, x1: L1.ruins[1], y: -20, h: 20, rate: 14 },
    ],
    hazards: [
      { id: 'gSteam', kind: 'steam', x: G + 1380, y: 900, w: 150, d: 52, cycle: [800, 1300, 3200], damage: 6, phase: 700 },
      { id: 'gLine', kind: 'electric', x: G + 2480, y: 945, w: 260, d: 50, cycle: [850, 700, 2700], damage: 8, phase: 1600 },
    ],
    events: [
      { id: 'ruinsBlast', every: [8000, 15000], range: [G, L1.ruins[1]], action: 'distantBlast', args: { power: 1 } },
      { id: 'collapse', atX: G + 1700, action: 'collapse', args: { x: G + 2300 } },
      { id: 'ruinsAmbush', action: 'tremor', args: { power: 0.9, ms: 900 } },
      { id: 'captainIntro', action: 'distantBlast', args: { power: 0.8 } },
      { id: 'preBoss', action: 'preBoss' },
    ],
    foreground: [{ x: G + 900, y: -10, key: 'TEMP_cable', sf: 1.25, s: 1.7, a: 0.9, sway: 3, origin: [0.5, 0] }, { x: G + 2700, y: -10, key: 'TEMP_cable', sf: 1.25, s: 1.4, a: 0.9, sway: 3, origin: [0.5, 0] }],
  },
  // ============================================================ H · ARENA FINAL
  {
    id: 'arena', name: 'ARENA FINAL', x0: H, x1: L1.worldW, ambient: 'wind',
    lights: [{ kind: 'glow', x: H + 500, y: 880, mode: 'pulse', color: 0x7a3aff, size: 700, seed: 21, depth: 8795 }, { kind: 'glow', x: H + 1400, y: 880, mode: 'pulse', color: 0x7a3aff, size: 700, seed: 23, depth: 8795 }],
    anim: [{ kind: 'chain', x: H + 300, y: 0, s: 1, amp: 2, depth: 690 }],
    parts: [
      { preset: 'embers', x0: H, x1: L1.worldW, y: 760, h: 260, rate: 9 }, { preset: 'ash', x0: H, x1: L1.worldW, y: -20, h: 20, rate: 18 },
      { preset: 'rubble', x0: H, x1: L1.worldW, y: -40, h: 20, rate: 0, id: 'arenaRain' },
    ],
    hazards: [
      { id: 'hCrack1', kind: 'electric', x: H + 620, y: 925, w: 240, d: 50, cycle: [900, 700, 3000], damage: 8, phase: 900 },
      { id: 'hCrack2', kind: 'electric', x: H + 1350, y: 980, w: 260, d: 50, cycle: [900, 700, 3000], damage: 8, phase: 2300 },
    ],
    events: [
      { id: 'bigDestruction', action: 'bigDestruction' },
      { id: 'arenaQuake', every: [7000, 11000], range: [H, L1.worldW], action: 'distantBlast', args: { power: 1.3 } },
    ],
    foreground: [{ x: H + 800, y: -10, key: 'TEMP_cable', sf: 1.25, s: 1.8, a: 0.9, sway: 3, origin: [0.5, 0] }],
  },
];

export const sectorAt = (x: number): SectorDef => SECTORS_L1.find((s) => x >= s.x0 && x < s.x1) ?? SECTORS_L1[SECTORS_L1.length - 1];
