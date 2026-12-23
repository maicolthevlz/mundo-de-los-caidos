import type { PropSpawn } from '../world/envConfig';
import type { SectorDef } from '../world/sectors';
import type { StageTheme } from '../world/StageBackdrop';
import { EncounterData, mkE as E, StageDef } from './stage';

// =====================================================================
//  MINI NIVEL 6 — EL ORIGEN ROTO (boss final: AZAEL, FORMA DEL ORIGEN).
//
//  NO es un nivel completo: es un CAMINO hacia el jefe final. Un tercio del
//  tamaño de los demás, 3 sectores, pocos encuentros. Si durase lo que el
//  Nivel 5, el final dejaría de sentirse como un final y pasaría a sentirse
//  como "otra fase más".
//
//  RENDIMIENTO (Android): el escenario mezcla fragmentos de los mundos
//  anteriores a partir de recortes propios de este nivel. El entorno
//  procedural queda disponible como respaldo cuando falta una textura.
// =====================================================================
export const L6 = { worldW: 9600, startX: 240, arena: 8200 };
const X = { A: [0, 3200], B: [3200, 6200], C: [6200, 9600] } as const;
const ORIGIN = 0xffe6a8, BREAK = 0xd8402a, COLDV = 0xbfe4ff;

const hz = (id: string, kind: 'aether' | 'bolt', x: number, y: number, cycle: [number, number, number], damage: number, phase = 0, w = 240, d = 56) =>
  ({ id, kind, x, y, w, d, cycle, damage, phase });
const sec = (id: string, name: string, k: keyof typeof X, o: Partial<SectorDef>): SectorDef =>
  ({ id, name, x0: X[k][0], x1: X[k][1], ambient: 'origin', lights: [], anim: [], parts: [], hazards: [], events: [], foreground: [], ...o });
const snd = (id: string, name: string, k: keyof typeof X, every: [number, number]) =>
  ({ id, every, range: [X[k][0], X[k][1]] as [number, number], action: 'sfx', args: { name } });

export const SECTORS_L6: SectorDef[] = [
  // ---------------------------------------------------------------- 6A
  sec('A', 'COLAPSO', 'A', {
    lights: [
      { kind: 'glow', x: 900, y: 540, mode: 'fail', color: ORIGIN, size: 760, seed: 3, depth: -90 },
      { kind: 'glow', x: 2400, y: 560, mode: 'buzz', color: BREAK, size: 700, seed: 11, depth: -90 },
    ],
    anim: [{ kind: 'chain', x: 1700, y: 20, s: 1.4, amp: 6, depth: -60 }],
    parts: [
      { preset: 'marble', x0: 0, x1: 3200, y: 60, h: 20, rate: 1.1 },
      { preset: 'wisps', x0: 0, x1: 3200, y: 480, h: 440, rate: 1.0 },
      { preset: 'sparks', x0: 0, x1: 3200, y: 560, h: 300, rate: 0.6 },
    ],
    hazards: [hz('a_rift1', 'aether', 1800, 920, [1000, 1800, 4000], 9, 900)],
    events: [
      { id: 'collapseStart', atX: 360, action: 'stageFx', args: { name: 'reveal' } },
      { id: 'aQuake', every: [7000, 12000], range: [0, 3200], action: 'tremor', args: { power: 0.7 } },
      snd('aRift', 'riftPulse', 'A', [6000, 10000]), snd('aCrack', 'realityCrack', 'A', [9000, 15000]),
    ],
  }),
  // ---------------------------------------------------------------- 6B
  sec('B', 'CAMINO ROTO', 'B', {
    // El mundo CAMBIA alrededor: aquí es donde la capa `memory` enseña trozos
    // de la Calle de Ceniza, el Olimpo, la tormenta y el Infierno a la vez.
    lights: [
      { kind: 'glow', x: 4000, y: 520, mode: 'buzz', color: COLDV, size: 740, seed: 5, depth: -90 },
      { kind: 'glow', x: 5400, y: 560, mode: 'fail', color: ORIGIN, size: 780, seed: 13, depth: -90 },
    ],
    anim: [{ kind: 'flag', x: 4600, y: 380, s: 1.4, amp: 8, depth: -60, tint: 0x8a2a1a }],
    parts: [
      { preset: 'ash', x0: 3200, x1: 6200, y: 300, h: 560, rate: 0.8 },     // trozo de Infierno
      { preset: 'gold', x0: 3200, x1: 6200, y: 500, h: 380, rate: 0.7 },    // trozo de Olimpo
      { preset: 'marble', x0: 3200, x1: 6200, y: 60, h: 20, rate: 0.9 },
      { preset: 'papers', x0: 3200, x1: 6200, y: 780, h: 200, rate: 0.5 },  // trozo de la Calle de Ceniza
    ],
    hazards: [hz('b_rift1', 'aether', 4300, 900, [1000, 1700, 3800], 9, 400), hz('b_fall1', 'bolt', 5500, 940, [900, 400, 5200], 11, 2200)],
    events: [
      { id: 'memoryShift', atX: 3300, action: 'stageFx', args: { name: 'monoliths' } },
      { id: 'bFlash', every: [6000, 10000], range: [3200, 6200], action: 'flash', args: { power: 0.5 } },
      snd('bCrack', 'realityCrack', 'B', [5000, 9000]), snd('bHum', 'fragmentHum', 'B', [11000, 18000]),
    ],
  }),
  // ---------------------------------------------------------------- 6C
  sec('C', 'ARENA FINAL', 'C', {
    lights: [{ kind: 'glow', x: 8300, y: 480, mode: 'steady', color: ORIGIN, size: 1200, seed: 4, depth: -90 }],
    anim: [],
    parts: [
      { preset: 'marble', x0: 6200, x1: 9600, y: 60, h: 20, rate: 1.4 },
      { preset: 'gold', x0: 6200, x1: 9600, y: 460, h: 440, rate: 0.9 },
      { preset: 'wisps', x0: 6200, x1: 9600, y: 540, h: 360, rate: 0.7 },
    ],
    hazards: [],
    events: [
      { id: 'finalArena', atX: 6300, action: 'stageFx', args: { name: 'doors', x: 8000, col: ORIGIN } },
      snd('cHum', 'fragmentHum', 'C', [8000, 13000]), snd('cRift', 'riftPulse', 'C', [10000, 16000]),
    ],
  }),
];

// ---------------------------------------------------------------- encuentros
// POCOS a propósito (4 en total): el mini nivel es el pasillo al final, no una criba.
export const ENCOUNTERS_L6: EncounterData[] = [
  { id: 'A1', sector: 'A', label: 'COLAPSO', at: 1300, waves: [
    { spawns: [E('corrupted', 'edge', 'R'), E('riftEcho', 'drop', 'L', 50, { x: 450 }), E('corrupted', 'edge', 'R', 110)], maxAlive: 3, label: 'LO QUE LA GRIETA ESCUPE' },
  ] },
  { id: 'A2', sector: 'A', label: 'COLAPSO', at: 2600, waves: [
    { spawns: [E('riftEcho', 'smoke', 'R', 0, { x: 1400 }), E('corrupted', 'edge', 'L', 80), E('voidGuardian', 'edge', 'L', 160)], maxAlive: 3, label: 'EL INVOCADOR Y SU BASTIÓN' },
  ] },
  { id: 'B1', sector: 'B', label: 'CAMINO ROTO', at: 4400, checkpoint: 'roto', events: ['memoryShift'], waves: [
    { spawns: [E('corrupted', 'edge', 'R'), E('corrupted', 'edge', 'L', 50), E('riftEcho', 'drop', 'R', 100, { x: 1350 }), E('corrupted', 'edge', 'L', 160)], maxAlive: 4, label: 'ECOS DE TODO LO ANDADO' },
  ] },
  { id: 'B2', sector: 'B', label: 'CAMINO ROTO', at: 5700, waves: [
    { spawns: [E('voidHerald', 'smoke', 'R', 0, { x: 1400 }), E('corrupted', 'edge', 'R', 110), E('voidGuardian', 'edge', 'L', 220)], maxAlive: 3, label: 'RITO BAJO CUSTODIA' },
  ] },
  { id: 'C1', sector: 'C', label: 'AZAEL — FORMA DEL ORIGEN', at: L6.arena, boss: 'azaelFinal', final: true, events: ['finalArena'], waves: [] },
];

export const PROPS_L6: PropSpawn[] = [
  { family: 'crystal', x: 600, y: 850 }, { family: 'column_ruin', x: 1200, y: 840 }, { family: 'statue_marble', x: 1900, y: 830 }, { family: 'urn_old', x: 2500, y: 960 }, { family: 'crystal', x: 3000, y: 850 },
  { family: 'column_marble', x: 3600, y: 840 }, { family: 'brazier', x: 4200, y: 840 }, { family: 'relic_crate', x: 4800, y: 940 }, { family: 'statue_ruin', x: 5400, y: 830 }, { family: 'crystal', x: 6000, y: 850 },
  { family: 'altar', x: 6700, y: 850 }, { family: 'crystal', x: 7400, y: 850 }, { family: 'column_marble', x: 9000, y: 840 },
];

const look = (sky: [number, number, number], fog: number, ground: string, wind: number, o: Partial<StageTheme['look'][string]> = {}) =>
  ({ sky, rain: 0, fog, ground, wind, ...o });
export const THEME_L6: StageTheme = {
  id: 'origin', tag: 'TEMP_LEVEL6_', bolt: 0xffe6a8, artMode: 'level6',
  look: {
    // El cielo no decide de qué mundo es: va del Vacío claro al rojo roto.
    A: look([0x5e5a78, 0x8e7e94, 0xc8b0a8], 0.22, 'fractured', -20, { light: 1.1, bolt: [12000, 20000], boltPower: 0.6 }),
    B: look([0x4a4260, 0x7c6476, 0xb48a74], 0.30, 'fractured', -45, { light: 1.0, bolt: [7000, 12000], boltPower: 0.8 }),
    C: look([0x6a6490, 0xa294b0, 0xe8d8c0], 0.18, 'fractured', -15, { light: 1.2, bolt: [5000, 9000], boltPower: 1.0 }),
  },
  layers: [
    { id: 'skyBroken', kind: 'voidsky', f: 0.02, base: 760, h: 760, depth: -114, col: 0x8a7e9c, rim: 0xffe6a8, alpha: 1, def: 'plain' },
    { id: 'memories', kind: 'memory', f: 0.09, base: 720, h: 660, depth: -110, col: 0x5a5068, rim: 0xffe6a8, alpha: 0.5 },
    { id: 'riftsFar', kind: 'rift', f: 0.18, base: 700, h: 660, depth: -104, col: 0x2a1824, rim: 0xffd98a, alpha: 0.9 },
    { id: 'memories2', kind: 'memory', f: 0.3, base: 740, h: 600, depth: -98, col: 0x463e55, rim: 0xd8402a, alpha: 0.45 },
    { id: 'shardsAir', kind: 'shards', f: 0.44, base: 700, h: 620, depth: -86, col: 0xc0b4cc, rim: 0xffe6a8, alpha: 0.6 },
    { id: 'ruinsMix', kind: 'ruins', f: 0.6, base: 790, h: 560, depth: -66, col: 0x332b40, rim: 0xffd98a, def: 'plain', gap: 0.35 },
    { id: 'riftsNear', kind: 'rift', f: 0.78, base: 780, h: 600, depth: -54, col: 0x1e1220, rim: 0xffe6a8, alpha: 0.75, only: ['B', 'C'], gap: 0.4 },
  ],
  foreground: [
    { x: 1500, kind: 'column', sf: 1.4 }, { x: 3400, kind: 'rock', sf: 1.3 }, { x: 5000, kind: 'column', sf: 1.5 },
    { x: 6600, kind: 'banner', sf: 1.3, flip: true }, { x: 8900, kind: 'column', sf: 1.5 },
  ],
};

export const STAGE_L6: StageDef = {
  id: 6, key: 'Level6', name: 'EL ORIGEN ROTO', hud: 'EPÍLOGO · EL ORIGEN ROTO', worldW: L6.worldW, startX: L6.startX,
  sectors: SECTORS_L6, encounters: ENCOUNTERS_L6, props: PROPS_L6, theme: THEME_L6,
  banner: 'EL ORIGEN ROTO', next: 'ending', clearBonus: 15000,
  triggers: [
    { id: 'B', x: 3300, banner: 'CAMINO ROTO', fade: [14, 10, 8] },
    { id: 'C', x: 6300, banner: 'ARENA FINAL', fade: [20, 16, 12] },
  ],
  bosses: { azaelFinal: { name: 'AZAEL', sub: 'FORMA DEL ORIGEN' } },
  bossFx: { intro: 'reveal', p2: 'monoliths', p3: 'lightning', collapse: 'lightning' },
  wind: [[0, -20], [3200, -45], [6200, -15]],
};
