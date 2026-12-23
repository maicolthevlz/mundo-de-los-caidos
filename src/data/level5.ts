import type { PropSpawn } from '../world/envConfig';
import type { SectorDef } from '../world/sectors';
import type { StageTheme } from '../world/StageBackdrop';
import { EncounterData, mkE as E, StageDef } from './stage';

// =====================================================================
//  NIVEL 5 — VACÍO ETERNO (boss: BUDA). Todo por datos, con arte pintado por sector.
//
//  REGLA DE ARTE DE ESTE NIVEL: NO es "fondo negro con estrellas". Es un sitio
//  HERMOSO, claro y silencioso donde la geometría no cuadra. Por eso el fondo
//  es LUMINOSO y el contraste de lectura se invierte respecto al Infierno: allí
//  las siluetas oscuras resaltaban sobre piedra negra con brasas; aquí resaltan
//  porque TODO lo demás es claro. Las partículas van lentas a propósito.
//
//  RENDIMIENTO (Android): el "mar de espejos" NO usa render a textura. El
//  reflejo son bandas especulares pintadas una vez en el suelo (GROUND.mirror)
//  más overlays baratos. Un reflejo real costaría una segunda pasada de cámara
//  por frame, que es justo lo que no podemos pagar en un móvil.
// =====================================================================
export const L5 = { worldW: 23800, startX: 240, arena: 21800 };
const X = {
  A: [0, 2600], B: [2600, 5600], C: [5600, 8800], D: [8800, 12000],
  E: [12000, 15000], F: [15000, 17800], G: [17800, 20600], H: [20600, 23800],
} as const;
const PALE = 0xdfe8ff, GOLDV = 0xffe6b8, COLD = 0xbfe4ff, DEEP = 0x8a94c0;

const hz = (id: string, kind: 'aether' | 'press', x: number, y: number, cycle: [number, number, number], damage: number, phase = 0, w = 240, d = 56) =>
  ({ id, kind, x, y, w, d, cycle, damage, phase });
const sec = (id: string, name: string, k: keyof typeof X, o: Partial<SectorDef>): SectorDef =>
  ({ id, name, x0: X[k][0], x1: X[k][1], ambient: 'void', lights: [], anim: [], parts: [], hazards: [], events: [], foreground: [], ...o });
const snd = (id: string, name: string, k: keyof typeof X, every: [number, number]) =>
  ({ id, every, range: [X[k][0], X[k][1]] as [number, number], action: 'sfx', args: { name } });

export const SECTORS_L5: SectorDef[] = [
  // ---------------------------------------------------------------- 5A
  sec('A', 'FRACTURA', 'A', {
    // El jugador ENTRA desde el Infierno: durante unos metros los dos mundos
    // conviven. Brasas que aún no se han apagado sobre un suelo ya claro.
    lights: [
      { kind: 'glow', x: 700, y: 560, mode: 'fail', color: 0xff8a3a, size: 620, seed: 3, depth: -90 },
      { kind: 'glow', x: 2000, y: 520, mode: 'steady', color: PALE, size: 760, seed: 9, depth: -90 },
    ],
    anim: [{ kind: 'chain', x: 500, y: 20, s: 1.6, amp: 3, depth: -60 }],
    parts: [
      { preset: 'embers', x0: 0, x1: 1300, y: 540, h: 400, rate: 0.9 },   // residuo del Nivel 4
      { preset: 'wisps', x0: 600, x1: 2600, y: 480, h: 420, rate: 1.0 },
      { preset: 'marble', x0: 1200, x1: 2600, y: 80, h: 20, rate: 0.35 },
    ],
    hazards: [],
    events: [
      { id: 'worldsMix', atX: 420, action: 'stageFx', args: { name: 'reveal' } },
      { id: 'riftSeal', atX: 1500, action: 'stageFx', args: { name: 'doors', x: 2200, col: PALE } },
      snd('aTone', 'voidTone', 'A', [9000, 15000]), snd('aChime', 'voidChime', 'A', [13000, 21000]),
    ],
  }),
  // ---------------------------------------------------------------- 5B
  sec('B', 'CAMINO INFINITO', 'B', {
    lights: [{ kind: 'glow', x: 4100, y: 540, mode: 'steady', color: PALE, size: 800, seed: 5, depth: -90 }],
    anim: [],
    parts: [
      { preset: 'wisps', x0: 2600, x1: 5600, y: 460, h: 460, rate: 1.3 },
      { preset: 'marble', x0: 2600, x1: 5600, y: 60, h: 20, rate: 0.5 },
      { preset: 'mist', x0: 2600, x1: 5600, y: 760, h: 120, rate: 0.6 },
    ],
    hazards: [hz('b_aeth1', 'aether', 4300, 920, [1000, 2200, 4600], 7, 1200)],
    events: [
      { id: 'bDrift', every: [12000, 20000], range: [2600, 5600], action: 'flash', args: { power: 0.22 } },
      snd('bTone', 'voidTone', 'B', [8000, 14000]), snd('bStep', 'mirrorStep', 'B', [16000, 25000]),
    ],
  }),
  // ---------------------------------------------------------------- 5C
  sec('C', 'RUINAS SUSPENDIDAS', 'C', {
    lights: [
      { kind: 'glow', x: 6600, y: 500, mode: 'steady', color: GOLDV, size: 720, seed: 8, depth: -90 },
      { kind: 'glow', x: 8200, y: 560, mode: 'buzz', color: COLD, size: 680, seed: 14, depth: -90 },
    ],
    anim: [{ kind: 'flag', x: 7000, y: 380, s: 1.3, amp: 4, depth: -60, tint: 0xd8d0e8 }],
    parts: [
      { preset: 'marble', x0: 5600, x1: 8800, y: 60, h: 20, rate: 0.9 },  // escombro que cae MUY despacio
      { preset: 'wisps', x0: 5600, x1: 8800, y: 480, h: 440, rate: 1.0 },
      { preset: 'petals', x0: 5600, x1: 8800, y: 420, h: 460, rate: 0.5 },
    ],
    hazards: [hz('c_aeth1', 'aether', 6900, 900, [1000, 2000, 4200], 8, 600), hz('c_aeth2', 'aether', 8200, 950, [1000, 2000, 4200], 8, 2400)],
    events: [
      { id: 'ruinDrift', atX: 6100, action: 'stageFx', args: { name: 'isles' } },
      { id: 'cCollapse', action: 'columnFall', args: { x: 7700, y: 900 } },
      snd('cChime', 'voidChime', 'C', [10000, 17000]), snd('cTone', 'voidTone', 'C', [7000, 12000]),
    ],
  }),
  // ---------------------------------------------------------------- 5D
  sec('D', 'MAR DE ESPEJOS', 'D', {
    lights: [
      { kind: 'glow', x: 9800, y: 600, mode: 'steady', color: PALE, size: 900, seed: 3, depth: -90 },
      { kind: 'glow', x: 11300, y: 600, mode: 'steady', color: COLD, size: 860, seed: 11, depth: -90 },
    ],
    anim: [],
    parts: [
      { preset: 'ripples', x0: 8800, x1: 12000, y: 820, h: 200, rate: 3.2 },   // el "agua" que no lo es
      { preset: 'wisps', x0: 8800, x1: 12000, y: 500, h: 420, rate: 0.9 },
      { preset: 'spray', x0: 9600, x1: 9700, y: 780, h: 10, rate: 1.4 },
    ],
    hazards: [hz('d_aeth1', 'aether', 10200, 940, [1000, 2000, 4000], 8, 400), hz('d_aeth2', 'aether', 11400, 900, [1000, 2000, 4000], 8, 2200)],
    events: [
      { id: 'mirrorWake', atX: 8900, action: 'flash', args: { power: 0.35 } },
      { id: 'dRipple', every: [9000, 15000], range: [8800, 12000], action: 'sfx', args: { name: 'mirrorStep' } },
      snd('dTone', 'voidTone', 'D', [8000, 13000]),
    ],
  }),
  // ---------------------------------------------------------------- 5E
  sec('E', 'SANTUARIO IMPOSIBLE', 'E', {
    lights: [
      { kind: 'glow', x: 12700, y: 500, mode: 'steady', color: GOLDV, size: 800, seed: 4, depth: -90 },
      { kind: 'glow', x: 13900, y: 540, mode: 'buzz', color: PALE, size: 760, seed: 9, depth: -90 },
      { kind: 'glow', x: 14800, y: 500, mode: 'steady', color: GOLDV, size: 740, seed: 15, depth: -90 },
    ],
    anim: [{ kind: 'flag', x: 12600, y: 350, s: 1.5, amp: 3, depth: -60, tint: 0xe8dcc0 },
      { kind: 'flag', x: 14700, y: 350, s: 1.5, amp: 3, depth: -60, speed: 0.9, tint: 0xe8dcc0 }],
    parts: [
      { preset: 'gold', x0: 12000, x1: 15000, y: 480, h: 420, rate: 0.9 },
      { preset: 'wisps', x0: 12000, x1: 15000, y: 540, h: 360, rate: 0.7 },
      { preset: 'marble', x0: 12000, x1: 15000, y: 60, h: 20, rate: 0.3 },
    ],
    hazards: [hz('e_aeth1', 'aether', 13200, 920, [1000, 2000, 4200], 8, 800), hz('e_press1', 'press', 14400, 900, [1200, 500, 4600], 11, 2600, 200)],
    events: [
      { id: 'sanctumTurn', atX: 12100, action: 'stageFx', args: { name: 'monoliths' } },
      snd('eChime', 'voidChime', 'E', [9000, 15000]), snd('eBreath', 'voidBreath', 'E', [14000, 22000]),
    ],
  }),
  // ---------------------------------------------------------------- 5F
  sec('F', 'CAMINO DE ILUMINACIÓN', 'F', {
    // Sector de respiro: menos enemigos, más atmósfera. Prepara el silencio.
    lights: [{ kind: 'glow', x: 16400, y: 520, mode: 'steady', color: GOLDV, size: 860, seed: 6, depth: -90 }],
    anim: [],
    parts: [
      { preset: 'gold', x0: 15000, x1: 17800, y: 460, h: 440, rate: 0.7 },
      { preset: 'petals', x0: 15000, x1: 17800, y: 420, h: 480, rate: 0.6 },
      { preset: 'wisps', x0: 15000, x1: 17800, y: 540, h: 340, rate: 0.5 },
    ],
    hazards: [],
    events: [
      { id: 'lightPath', atX: 15100, action: 'stageFx', args: { name: 'reveal' } },
      snd('fBreath', 'voidBreath', 'F', [11000, 18000]), snd('fTone', 'voidTone', 'F', [9000, 15000]),
    ],
  }),
  // ---------------------------------------------------------------- 5G
  sec('G', 'UMBRAL FINAL', 'G', {
    // El mundo se CALMA: menos partículas que en ningún otro sector del nivel.
    // La bajada de intensidad es el aviso de que viene Buda.
    lights: [{ kind: 'glow', x: 19200, y: 540, mode: 'steady', color: PALE, size: 940, seed: 3, depth: -90 }],
    anim: [],
    parts: [
      { preset: 'wisps', x0: 17800, x1: 20600, y: 520, h: 360, rate: 0.35 },
      { preset: 'gold', x0: 17800, x1: 20600, y: 480, h: 380, rate: 0.25 },
    ],
    hazards: [],
    events: [
      { id: 'worldCalms', atX: 17900, action: 'stageFx', args: { name: 'doors', x: 20300, col: GOLDV } },
      snd('gBreath', 'voidBreath', 'G', [13000, 21000]),
    ],
  }),
  // ---------------------------------------------------------------- 5H
  sec('H', 'ARENA DE BUDA', 'H', {
    // Arena LIMPIA: Buda tiene que dominar visualmente, así que el escenario
    // casi desaparece. Una sola luz y nada de ruido.
    lights: [{ kind: 'glow', x: 21900, y: 480, mode: 'steady', color: GOLDV, size: 1100, seed: 4, depth: -90 }],
    anim: [],
    parts: [{ preset: 'gold', x0: 20600, x1: 23800, y: 460, h: 420, rate: 0.4 }],
    hazards: [],
    events: [snd('hBreath', 'voidBreath', 'H', [12000, 20000])],
  }),
];

// ---------------------------------------------------------------- encuentros
export const ENCOUNTERS_L5: EncounterData[] = [
  { id: 'A1', sector: 'A', label: 'FRACTURA', at: 1150, waves: [
    { spawns: [E('echo', 'edge', 'R'), E('echo', 'edge', 'L', 60), E('echo', 'edge', 'R', 120)], maxAlive: 3, label: 'ECOS' },
  ] },
  { id: 'A2', sector: 'A', label: 'FRACTURA', at: 2200, waves: [
    { spawns: [E('echo', 'edge', 'R'), E('fragment', 'drop', 'R', 55, { x: 1400 }), E('echo', 'edge', 'L', 115)], maxAlive: 3 },
  ] },
  { id: 'B1', sector: 'B', label: 'CAMINO INFINITO', at: 3700, waves: [
    { spawns: [E('fragment', 'edge', 'R'), E('fragment', 'edge', 'L', 45), E('echo', 'edge', 'R', 110)], maxAlive: 3, label: 'FRAGMENTOS' },
    { spawns: [E('lotusWraith', 'drop', 'R', 0, { x: 1350 }), E('fragment', 'drop', 'L', 40, { x: 520 }), E('echo', 'edge', 'R', 100)], maxAlive: 4, label: 'EL LOTO SIN SOMBRA' },
  ] },
  { id: 'B2', sector: 'B', label: 'CAMINO INFINITO', at: 5100, checkpoint: 'infinito', waves: [
    { spawns: [E('oracleVoid', 'smoke', 'R', 0, { x: 1450 }), E('echo', 'edge', 'L', 60), E('fragment', 'edge', 'R', 120)], maxAlive: 3, label: 'EL ORÁCULO' },
  ] },
  { id: 'C1', sector: 'C', label: 'RUINAS SUSPENDIDAS', at: 6600, waves: [
    // Primera aparición de SOMBRA: sola, para que se aprenda que flanquea.
    { spawns: [E('shadow', 'drop', 'L', 0, { x: 400 }), E('echo', 'edge', 'R', 70)], maxAlive: 2, label: 'ALGO POR DETRÁS' },
  ] },
  { id: 'C2', sector: 'C', label: 'RUINAS SUSPENDIDAS', at: 8000, events: ['cCollapse'], waves: [
    { spawns: [E('voidGuardian', 'edge', 'R'), E('shadow', 'drop', 'L', 60, { x: 450 }), E('fragment', 'edge', 'R', 130)], maxAlive: 3, label: 'EL GUARDIÁN' },
  ] },
  { id: 'D1', sector: 'D', label: 'MAR DE ESPEJOS', at: 9600, waves: [
    { spawns: [E('shadow', 'drop', 'R', 0, { x: 1400 }), E('shadow', 'drop', 'L', 50, { x: 450 }), E('karmaWeaver', 'smoke', 'R', 110, { x: 1500 })], maxAlive: 3, label: 'HILOS DEL KARMA' },
  ] },
  { id: 'D2', sector: 'D', label: 'MAR DE ESPEJOS', at: 11200, waves: [
    { spawns: [E('voidGuardian', 'edge', 'R'), E('echo', 'edge', 'L', 60), E('fragment', 'drop', 'R', 120, { x: 1350 }), E('echo', 'edge', 'L', 180)], maxAlive: 4 },
  ] },
  { id: 'E1', sector: 'E', label: 'SANTUARIO IMPOSIBLE', at: 12800, waves: [
    { spawns: [E('voidHerald', 'smoke', 'R', 0, { x: 1450 }), E('fallenBodhisattva', 'edge', 'L', 100), E('voidGuardian', 'edge', 'R', 210)], maxAlive: 3, label: 'BODHISATTVA CAÍDO' },
    { spawns: [E('fragment', 'edge', 'R'), E('fragment', 'edge', 'L', 40), E('echo', 'edge', 'R', 90), E('shadow', 'drop', 'L', 150, { x: 500 })], maxAlive: 4, label: 'OLEADA 2' },
  ] },
  { id: 'E2', sector: 'E', label: 'ASCENDIDO', at: 14500, boss: 'ascended', mini: true, events: ['sanctumTurn'], waves: [] },
  { id: 'F1', sector: 'F', label: 'CAMINO DE ILUMINACIÓN', at: 16500, waves: [
    { spawns: [E('echo', 'edge', 'R'), E('oracleVoid', 'smoke', 'L', 70, { x: 430 })], maxAlive: 2 },
  ] },
  { id: 'G1', sector: 'G', label: 'UMBRAL FINAL', at: 18600, checkpoint: 'umbral', waves: [
    { spawns: [E('voidGuardian', 'edge', 'R'), E('shadow', 'drop', 'L', 60, { x: 450 }), E('oracleVoid', 'smoke', 'R', 130, { x: 1480 })], maxAlive: 3, label: 'LOS QUE NO PASARON' },
  ] },
  { id: 'H1', sector: 'H', label: 'ARENA DE BUDA', at: L5.arena, boss: 'buda', final: true, events: ['worldCalms'], waves: [] },
];

export const PROPS_L5: PropSpawn[] = [
  { family: 'crystal', x: 620, y: 850 }, { family: 'column_marble', x: 1300, y: 840 }, { family: 'relic_crate', x: 1900, y: 940 }, { family: 'crystal', x: 2400, y: 850 },
  { family: 'bench_marble', x: 3000, y: 880 }, { family: 'column_marble', x: 3700, y: 840 }, { family: 'amphora', x: 4300, y: 960 }, { family: 'crystal', x: 4900, y: 850 }, { family: 'planter', x: 5400, y: 880 },
  { family: 'statue_marble', x: 6000, y: 830 }, { family: 'column_marble', x: 6600, y: 840 }, { family: 'altar', x: 7200, y: 850 }, { family: 'crystal', x: 7800, y: 850 }, { family: 'relic_crate', x: 8400, y: 940 },
  { family: 'crystal', x: 9100, y: 850 }, { family: 'bench_marble', x: 9800, y: 880 }, { family: 'amphora', x: 10400, y: 960 }, { family: 'crystal', x: 11000, y: 850 }, { family: 'column_marble', x: 11700, y: 840 },
  { family: 'altar', x: 12400, y: 850 }, { family: 'statue_marble', x: 13000, y: 830 }, { family: 'column_marble', x: 13700, y: 840 }, { family: 'planter', x: 14300, y: 880 }, { family: 'crystal', x: 14900, y: 850 },
  { family: 'altar', x: 15600, y: 850 }, { family: 'crystal', x: 16300, y: 850 }, { family: 'bench_marble', x: 17000, y: 880 }, { family: 'column_marble', x: 17600, y: 840 },
  { family: 'crystal', x: 18300, y: 850 }, { family: 'altar', x: 19100, y: 850 }, { family: 'crystal', x: 19900, y: 850 }, { family: 'column_marble', x: 20400, y: 840 },
  { family: 'crystal', x: 21200, y: 850 }, { family: 'altar', x: 23000, y: 850 },
];

const look = (sky: [number, number, number], fog: number, ground: string, wind: number, o: Partial<StageTheme['look'][string]> = {}) =>
  ({ sky, rain: 0, fog, ground, wind, ...o });
export const THEME_L5: StageTheme = {
  id: 'void', tag: 'TEMP_LEVEL5_', bolt: 0xe8f0ff, artMode: 'level5',
  look: {
    // Cielos CLAROS (lo contrario del Nivel 4). El "vacío" no es negro: es
    // demasiada luz sin fuente, que inquieta más que la oscuridad.
    A: look([0x3a3448, 0x7a6a7c, 0xc0b0b0], 0.20, 'voidfloor', -14, { light: 1.0 }),   // aún con el Infierno encima
    B: look([0x6a74a0, 0x9aa6cc, 0xd8e0f4], 0.16, 'voidfloor', -10, { light: 1.18 }),
    C: look([0x6e78a8, 0xa2aed4, 0xe0e6f8, ], 0.18, 'voidfloor', -16, { light: 1.18 }),
    D: look([0x7e8cc0, 0xb4c0e4, 0xeaf0ff], 0.22, 'mirror', -8, { light: 1.25 }),
    E: look([0x74709c, 0xa89cc0, 0xe8dcc8], 0.16, 'sanctum', -12, { light: 1.2 }),
    F: look([0x8a82a8, 0xc0b4c8, 0xf4ead8], 0.14, 'sanctum', -8, { light: 1.28 }),
    G: look([0x7a84b4, 0xaeb8dc, 0xe8eeff], 0.10, 'voidfloor', -5, { light: 1.22 }),
    H: look([0x847ea8, 0xbcb0cc, 0xf6ecd8], 0.08, 'sanctum', -4, { light: 1.3 }),
  },
  layers: [
    { id: 'skyVoid', kind: 'voidsky', f: 0.02, base: 760, h: 760, depth: -114, col: 0x9aa6cc, rim: 0xffffff, alpha: 1, def: 'plain' },
    { id: 'shardsFar', kind: 'shards', f: 0.08, base: 700, h: 700, depth: -110, col: 0xc8d2ee, rim: 0xffe6b8, alpha: 0.7 },
    { id: 'impossibleFar', kind: 'impossible', f: 0.16, base: 700, h: 620, depth: -104, col: 0x8c96bc, rim: 0xffe6b8, alpha: 0.6, def: 'plain', only: ['C', 'E', 'F', 'H'] },
    { id: 'ruinsFloat', kind: 'floatruins', f: 0.24, base: 700, h: 640, depth: -98, col: 0x8a93b8, rim: 0xe8eeff, alpha: 0.9, bob: 7, only: ['B', 'C', 'D', 'E', 'G'] },
    { id: 'ruinsFloat2', kind: 'floatruins', f: 0.36, base: 740, h: 560, depth: -92, col: 0x737da4, rim: 0xffe6b8, alpha: 0.9, bob: 5, only: ['C', 'D', 'E'], gap: 0.3 },
    { id: 'shardsMid', kind: 'shards', f: 0.5, base: 680, h: 600, depth: -78, col: 0xaab4d8, rim: 0xffffff, alpha: 0.55 },
    { id: 'colsVoid', kind: 'columns', f: 0.64, base: 790, h: 540, depth: -64, col: 0x5f6889, rim: 0xffe6b8, def: 'plain', only: ['E', 'F', 'G', 'H'], gap: 0.3 },
    { id: 'impossibleNear', kind: 'impossible', f: 0.76, base: 790, h: 560, depth: -54, col: 0x4e5676, rim: 0xd8e0f4, alpha: 0.5, def: 'plain', only: ['C', 'E'], gap: 0.4 },
  ],
  foreground: [
    { x: 1600, kind: 'column', sf: 1.4 }, { x: 4200, kind: 'column', sf: 1.3 }, { x: 6400, kind: 'rock', sf: 1.2 },
    { x: 7900, kind: 'column', sf: 1.5 }, { x: 10200, kind: 'column', sf: 1.3 }, { x: 12600, kind: 'column', sf: 1.5 },
    { x: 14000, kind: 'banner', sf: 1.3, flip: true }, { x: 16600, kind: 'column', sf: 1.4 }, { x: 19300, kind: 'column', sf: 1.5 },
  ],
};

export const STAGE_L5: StageDef = {
  id: 5, key: 'Level5', name: 'VACÍO ETERNO', hud: 'NIVEL 5 · VACÍO ETERNO', worldW: L5.worldW, startX: L5.startX,
  sectors: SECTORS_L5, encounters: ENCOUNTERS_L5, props: PROPS_L5, theme: THEME_L5,
  banner: 'VACÍO ETERNO', next: 'origin', clearBonus: 11000,
  triggers: [
    { id: 'B', x: 2700, banner: 'CAMINO INFINITO', fade: [12, 10, 6] },
    { id: 'C', x: 5700, banner: 'RUINAS SUSPENDIDAS' },
    { id: 'D', x: 8900, banner: 'MAR DE ESPEJOS', fade: [16, 14, 10] },
    { id: 'E', x: 12100, banner: 'SANTUARIO IMPOSIBLE', fade: [10, 8, 6] },
    { id: 'F', x: 15100, banner: 'CAMINO DE ILUMINACIÓN', fade: [8, 6, 4] },
    { id: 'G', x: 17900, banner: 'UMBRAL FINAL', fade: [6, 4, 2] },
    { id: 'H', x: 20700, banner: 'ARENA DE BUDA', fade: [18, 16, 12] },
  ],
  bosses: {
    ascended: { name: 'ASCENDIDO', sub: 'LO QUE QUEDA DEL QUE LO LOGRÓ' },
    buda: { name: 'BUDA', sub: 'EL QUE NO NECESITA GANAR' },
  },
  bossFx: { intro: 'reveal', p2: 'monoliths', p3: 'isles', collapse: 'reveal' },
  wind: [[0, -14], [2600, -10], [5600, -16], [8800, -8], [12000, -12], [15000, -8], [17800, -5], [20600, -4]],
};
