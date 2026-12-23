import type { PropSpawn } from '../world/envConfig';
import type { SectorDef } from '../world/sectors';
import type { StageTheme } from '../world/StageBackdrop';
import { EncounterData, mkE as E, StageDef } from './stage';

// =====================================================================
//  NIVEL 4 — INFIERNO (preboss: AZAEL · boss: SUSANOO). Todo por datos.
//  Arte pintado por sector, con el entorno procedural disponible como respaldo.
//
//  REGLA DE ARTE DE ESTE NIVEL: no es "una cueva con lava". Es una CIVILIZACIÓN
//  caída — puertas colosales, cadenas, ciudadelas, templos — que lleva eras
//  ardiendo despacio. Por eso la paleta base es NEGRA y GRIS CALIENTE, y el
//  naranja sólo aparece en grietas, brasas y bordes. Si el suelo fuese rojo,
//  las siluetas oscuras de los enemigos se perderían encima y el combate
//  dejaría de leerse: en un beat 'em up eso es un fallo de diseño, no de arte.
// =====================================================================
export const L4 = { worldW: 24200, startX: 240, arena: 22200 };
const X = {
  A: [0, 2900], B: [2900, 6000], C: [6000, 8900], D: [8900, 12200],
  E: [12200, 15200], F: [15200, 18000], G: [18000, 21000], H: [21000, 24200],
} as const;
const EMBER = 0xff8a3a, IRON = 0xb09080, BLOOD = 0xd8402a, GOLDH = 0xe8b060;

/** Hazard: respiradero de fuego ('steam' reutilizado) o caída de brasa ('bolt'). */
const hz = (id: string, kind: 'steam' | 'bolt' | 'press', x: number, y: number, cycle: [number, number, number], damage: number, phase = 0, w = 220, d = 52) =>
  ({ id, kind, x, y, w, d, cycle, damage, phase });
const sec = (id: string, name: string, k: keyof typeof X, o: Partial<SectorDef>): SectorDef =>
  ({ id, name, x0: X[k][0], x1: X[k][1], ambient: 'hell', lights: [], anim: [], parts: [], hazards: [], events: [], foreground: [], ...o });
/** Sonido ambiental por datos. Periodos distintos por sector: si coincidieran, el
 *  ambiente sonaría a metrónomo en vez de a sitio. */
const snd = (id: string, name: string, k: keyof typeof X, every: [number, number]) =>
  ({ id, every, range: [X[k][0], X[k][1]] as [number, number], action: 'sfx', args: { name } });
/** Cadena colgante animada: el motivo visual que recorre TODO el nivel. */
const chain = (x: number, y = 20, s = 1, amp = 3) => ({ kind: 'chain' as const, x, y, s, amp, depth: -60 });

export const SECTORS_L4: SectorDef[] = [
  // ---------------------------------------------------------------- 4A
  sec('A', 'UMBRAL DEL INFIERNO', 'A', {
    lights: [
      { kind: 'glow', x: 1450, y: 540, mode: 'steady', color: EMBER, size: 700, seed: 3, depth: -90 },
      { kind: 'beacon', x: 700, y: 700, mode: 'buzz', color: EMBER, size: 300, seed: 11 },
      { kind: 'beacon', x: 2300, y: 700, mode: 'fail', color: EMBER, size: 300, seed: 19 },
    ],
    anim: [chain(620, 20, 1.3, 2), chain(1850, 20, 1.5, 3), chain(2600, 20, 1.1, 4),
      { kind: 'flag', x: 1100, y: 380, s: 1.4, amp: 5, depth: -60, tint: 0x8a2a1a }],
    parts: [
      { preset: 'embers', x0: 0, x1: 2900, y: 520, h: 420, rate: 1.1 },
      { preset: 'ash', x0: 0, x1: 2900, y: 300, h: 560, rate: 0.9 },
      { preset: 'smokeLow', x0: 0, x1: 2900, y: 760, h: 30, rate: 0.7 },
    ],
    hazards: [hz('a_vent1', 'steam', 1950, 930, [900, 1500, 4200], 7, 900, 240)],
    events: [
      // La puerta se abre ANTES del primer enemigo: que el jugador vea la escala del sitio.
      { id: 'hellGate', atX: 540, action: 'stageFx', args: { name: 'doors', x: 1500, col: EMBER } },
      { id: 'gateGroan', atX: 520, action: 'sfx', args: { name: 'gateGroan' } },
      snd('aWind', 'hellWind', 'A', [7000, 12000]), snd('aChain', 'chainRattle', 'A', [11000, 18000]),
      snd('aFire', 'distantFire', 'A', [9000, 15000]),
    ],
  }),
  // ---------------------------------------------------------------- 4B
  sec('B', 'CAMINO DE CENIZA', 'B', {
    lights: [{ kind: 'glow', x: 4400, y: 560, mode: 'buzz', color: EMBER, size: 640, seed: 5, depth: -90 }],
    anim: [chain(3400, 20, 1.2, 6), chain(5400, 20, 1.4, 7),
      { kind: 'flag', x: 4000, y: 400, s: 1.3, amp: 9, depth: -60, speed: 1.4, tint: 0x8a2a1a }],
    parts: [
      { preset: 'ash', x0: 2900, x1: 6000, y: 260, h: 640, rate: 1.6 },   // el sector del VIENTO: más ceniza que ningún otro
      { preset: 'embers', x0: 2900, x1: 6000, y: 540, h: 380, rate: 0.7 },
      { preset: 'dust', x0: 2900, x1: 6000, y: 780, h: 60, rate: 1.0 },
    ],
    hazards: [hz('b_vent1', 'steam', 3700, 900, [900, 1400, 3800], 7, 500, 240), hz('b_vent2', 'steam', 5200, 950, [900, 1400, 3800], 7, 2100, 240)],
    events: [
      { id: 'ashGust', every: [9000, 15000], range: [2900, 6000], action: 'stageFx', args: { name: 'stormUp' } },
      snd('bWind', 'hellWind', 'B', [5000, 9000]), snd('bRumble', 'infernalRumble', 'B', [14000, 22000]),
    ],
  }),
  // ---------------------------------------------------------------- 4C
  sec('C', 'POZO DE LOS CAÍDOS', 'C', {
    lights: [
      { kind: 'glow', x: 7200, y: 620, mode: 'fail', color: BLOOD, size: 760, seed: 8, depth: -90 },
      { kind: 'hang', x: 6600, y: 320, mode: 'buzz', color: EMBER, size: 280, seed: 23 },
      { kind: 'hang', x: 8200, y: 320, mode: 'fail', color: EMBER, size: 280, seed: 31 },
    ],
    // El pozo es VERTICAL en lo visual (cadenas larguísimas) pero el juego sigue siendo lateral.
    anim: [chain(6300, 0, 2.2, 2), chain(6900, 0, 2.6, 3), chain(7500, 0, 2.4, 2), chain(8100, 0, 2.8, 4), chain(8600, 0, 2.0, 3)],
    parts: [
      { preset: 'embers', x0: 6000, x1: 8900, y: 700, h: 520, rate: 1.5 },  // el fuego está ABAJO: las brasas suben
      { preset: 'smokeLow', x0: 6000, x1: 8900, y: 790, h: 40, rate: 1.2 },
      { preset: 'rubble', x0: 6000, x1: 8900, y: 80, h: 20, rate: 0.5 },
    ],
    hazards: [hz('c_fall1', 'bolt', 7000, 900, [1000, 400, 7000], 10, 1200), hz('c_vent1', 'steam', 8300, 940, [900, 1400, 3600], 7, 2600, 240)],
    events: [
      { id: 'pitCollapse', atX: 7400, action: 'collapse', args: { x: 7600 } },
      { id: 'cRumble', every: [16000, 26000], range: [6000, 8900], action: 'tremor', args: { power: 0.6 } },
      snd('cChain', 'chainRattle', 'C', [6000, 10000]), snd('cFire', 'distantFire', 'C', [7000, 12000]),
    ],
  }),
  // ---------------------------------------------------------------- 4D
  sec('D', 'CIUDAD DE LOS CAÍDOS', 'D', {
    lights: [
      { kind: 'glow', x: 10200, y: 540, mode: 'steady', color: GOLDH, size: 680, seed: 3, depth: -90 },
      { kind: 'glow', x: 11400, y: 540, mode: 'buzz', color: EMBER, size: 600, seed: 7, depth: -90 },
      { kind: 'beacon', x: 9400, y: 690, mode: 'steady', color: EMBER, size: 320, seed: 13 },
      { kind: 'beacon', x: 11800, y: 690, mode: 'buzz', color: EMBER, size: 320, seed: 17 },
    ],
    anim: [chain(9200, 20, 1.3, 3), chain(10700, 20, 1.5, 4), chain(12000, 20, 1.2, 3),
      { kind: 'flag', x: 9800, y: 360, s: 1.5, amp: 5, depth: -60, tint: 0x8a2a1a },
      { kind: 'flag', x: 11600, y: 360, s: 1.5, amp: 5, depth: -60, speed: 1.1, tint: 0x8a2a1a }],
    parts: [
      { preset: 'embers', x0: 8900, x1: 12200, y: 520, h: 400, rate: 0.9 },
      { preset: 'ash', x0: 8900, x1: 12200, y: 300, h: 560, rate: 1.0 },
      { preset: 'sparks', x0: 8900, x1: 12200, y: 600, h: 200, rate: 0.4 },
    ],
    hazards: [hz('d_vent1', 'steam', 9900, 930, [900, 1400, 3800], 7, 700, 240), hz('d_press1', 'press', 11100, 900, [1100, 500, 4200], 11, 2300, 200)],
    events: [
      { id: 'statueFallD', atX: 10400, action: 'stageFx', args: { name: 'statueFall', sx: 1400 } },
      { id: 'cityDoors', action: 'stageFx', args: { name: 'doors', x: 11900, col: EMBER } },
      snd('dRumble', 'infernalRumble', 'D', [12000, 20000]), snd('dChain', 'chainRattle', 'D', [9000, 15000]),
    ],
  }),
  // ---------------------------------------------------------------- 4E
  sec('E', 'RÍO DEL ABISMO', 'E', {
    lights: [
      { kind: 'glow', x: 13000, y: 660, mode: 'buzz', color: BLOOD, size: 820, seed: 4, depth: -90 },
      { kind: 'glow', x: 14400, y: 660, mode: 'fail', color: BLOOD, size: 760, seed: 9, depth: -90 },
    ],
    anim: [chain(12600, 20, 1.6, 5), chain(14800, 20, 1.4, 5)],
    parts: [
      // El "río" no es agua: es luz que corre. Por eso ripples + embers y nada de spray.
      { preset: 'ripples', x0: 12200, x1: 15200, y: 820, h: 200, rate: 2.6 },
      { preset: 'embers', x0: 12200, x1: 15200, y: 640, h: 360, rate: 1.3 },
      { preset: 'mist', x0: 12200, x1: 15200, y: 740, h: 160, rate: 1.1 },
    ],
    hazards: [
      hz('e_river1', 'steam', 12900, 970, [800, 1800, 2600], 9, 0, 300),
      hz('e_river2', 'steam', 13900, 970, [800, 1800, 2600], 9, 1300, 300),
      hz('e_river3', 'steam', 14800, 970, [800, 1800, 2600], 9, 2600, 300),
    ],
    events: [
      { id: 'riverSurge', every: [11000, 17000], range: [12200, 15200], action: 'flash', args: { power: 0.45 } },
      snd('eFire', 'distantFire', 'E', [6000, 10000]), snd('eWind', 'hellWind', 'E', [10000, 16000]),
    ],
  }),
  // ---------------------------------------------------------------- 4F
  sec('F', 'TEMPLO INFERNAL', 'F', {
    // Sector de TENSIÓN: menos partículas, menos luces, menos todo. El silencio
    // relativo es lo que hace que la entrada de Azael pese.
    lights: [{ kind: 'glow', x: 16600, y: 520, mode: 'steady', color: GOLDH, size: 620, seed: 6, depth: -90 }],
    anim: [chain(15800, 20, 1.8, 1), chain(17600, 20, 1.8, 1)],
    parts: [
      { preset: 'ash', x0: 15200, x1: 18000, y: 320, h: 500, rate: 0.5 },
      { preset: 'embers', x0: 15200, x1: 18000, y: 560, h: 300, rate: 0.35 },
    ],
    hazards: [],
    events: [
      { id: 'templeHush', atX: 15400, action: 'stageFx', args: { name: 'reveal' } },
      // Aviso de que ahí dentro hay alguien: una sola grieta de luz, sin enemigo.
      { id: 'azaelOmen', atX: 17100, action: 'stageFx', args: { name: 'doors', x: 17900, col: 0xffe6c0 } },
      { id: 'azaelOmenS', atX: 17100, action: 'sfx', args: { name: 'azaelIntro' } },
      snd('fRumble', 'infernalRumble', 'F', [18000, 28000]),
    ],
  }),
  // ---------------------------------------------------------------- 4G
  sec('G', 'TORMENTA INFERNAL', 'G', {
    // Tras Azael el nivel CAMBIA: el viento se levanta y el escenario reacciona.
    lights: [
      { kind: 'glow', x: 19200, y: 560, mode: 'fail', color: EMBER, size: 820, seed: 3, depth: -90 },
      { kind: 'glow', x: 20600, y: 560, mode: 'buzz', color: BLOOD, size: 780, seed: 9, depth: -90 },
    ],
    anim: [chain(18500, 20, 1.5, 11), chain(19600, 20, 1.7, 13), chain(20800, 20, 1.5, 12),
      { kind: 'flag', x: 19000, y: 380, s: 1.6, amp: 14, depth: -60, speed: 1.8, tint: 0x8a2a1a },
      { kind: 'flag', x: 20400, y: 380, s: 1.6, amp: 14, depth: -60, speed: 1.9, tint: 0x8a2a1a }],
    parts: [
      { preset: 'ash', x0: 18000, x1: 21000, y: 220, h: 700, rate: 2.2 },
      { preset: 'embers', x0: 18000, x1: 21000, y: 500, h: 460, rate: 1.6 },
      { preset: 'rubble', x0: 18000, x1: 21000, y: 100, h: 30, rate: 0.8 },
      { preset: 'dust', x0: 18000, x1: 21000, y: 790, h: 60, rate: 1.4 },
    ],
    hazards: [hz('g_fall1', 'bolt', 19400, 900, [900, 380, 5600], 11, 1000), hz('g_fall2', 'bolt', 20500, 940, [900, 380, 5600], 11, 3400)],
    events: [
      { id: 'stormRises', atX: 18100, action: 'stageFx', args: { name: 'stormUp' } },
      { id: 'gTremor', every: [8000, 13000], range: [18000, 21000], action: 'tremor', args: { power: 0.8 } },
      { id: 'gColumn', action: 'columnFall', args: { x: 20100, y: 900 } },
      snd('gWind', 'hellWind', 'G', [4000, 7000]), snd('gRumble', 'infernalRumble', 'G', [9000, 15000]),
    ],
  }),
  // ---------------------------------------------------------------- 4H
  sec('H', 'ARENA DE SUSANOO', 'H', {
    lights: [{ kind: 'glow', x: 22300, y: 520, mode: 'steady', color: 0x9fe6d8, size: 900, seed: 4, depth: -90 }],
    anim: [chain(21400, 20, 2.0, 9), chain(23300, 20, 2.0, 9)],
    parts: [
      { preset: 'ash', x0: 21000, x1: 24200, y: 260, h: 640, rate: 1.8 },
      { preset: 'embers', x0: 21000, x1: 24200, y: 540, h: 400, rate: 1.2 },
      { preset: 'dust', x0: 21000, x1: 24200, y: 790, h: 60, rate: 1.2 },
    ],
    hazards: [],
    events: [snd('hWind', 'hellWind', 'H', [5000, 9000]), snd('hRumble', 'infernalRumble', 'H', [11000, 18000])],
  }),
];

// ---------------------------------------------------------------- encuentros
// Progresión de lectura: primero sólo melee lento (aprendes el sitio), luego
// rápidos, luego rango, luego guardia, y sólo al final élites. Nada nuevo
// aparece por primera vez DENTRO de una oleada mezclada.
export const ENCOUNTERS_L4: EncounterData[] = [
  { id: 'A1', sector: 'A', label: 'UMBRAL DEL INFIERNO', at: 1250, waves: [
    { spawns: [E('damned', 'edge', 'R'), E('damned', 'edge', 'R', 50), E('damned', 'edge', 'L', 110)], maxAlive: 3, label: 'LOS CONDENADOS' },
  ] },
  { id: 'A2', sector: 'A', label: 'UMBRAL DEL INFIERNO', at: 2400, waves: [
    { spawns: [E('damned', 'edge', 'R'), E('emberling', 'drop', 'R', 60, { x: 1400 }), E('damned', 'edge', 'L', 120)], maxAlive: 3 },
  ] },
  { id: 'B1', sector: 'B', label: 'CAMINO DE CENIZA', at: 3900, waves: [
    { spawns: [E('emberling', 'edge', 'R'), E('emberling', 'edge', 'L', 50), E('damned', 'edge', 'R', 120)], maxAlive: 3, label: 'PAVESAS' },
    { spawns: [E('kitsune', 'edge', 'R', 0), E('emberling', 'drop', 'L', 40, { x: 500 }), E('damned', 'edge', 'R', 100)], maxAlive: 4, label: 'KITSUNE UMBRÍA' },
  ] },
  { id: 'B2', sector: 'B', label: 'CAMINO DE CENIZA', at: 5400, checkpoint: 'ceniza', waves: [
    { spawns: [E('ashpriest', 'smoke', 'R', 0, { x: 1450 }), E('damned', 'edge', 'L', 60), E('emberling', 'edge', 'R', 120)], maxAlive: 3, label: 'EL SACERDOTE' },
  ] },
  { id: 'C1', sector: 'C', label: 'POZO DE LOS CAÍDOS', at: 6900, waves: [
    { spawns: [E('chainwarden', 'edge', 'R'), E('damned', 'edge', 'L', 70), E('damned', 'edge', 'R', 130)], maxAlive: 3, label: 'EL CARCELERO' },
  ] },
  { id: 'C2', sector: 'C', label: 'POZO DE LOS CAÍDOS', at: 8300, events: ['pitCollapse'], waves: [
    { spawns: [E('tengu', 'drop', 'R', 0, { x: 1400 }), E('ashpriest', 'smoke', 'L', 50, { x: 450 }), E('damned', 'edge', 'R', 110), E('kitsune', 'edge', 'L', 160)], maxAlive: 4, label: 'ALAS DEL YOMI' },
  ] },
  { id: 'D1', sector: 'D', label: 'CIUDAD DE LOS CAÍDOS', at: 9700, waves: [
    { spawns: [E('hellknight', 'door', 'R', 0, { x: 1500 }), E('damned', 'edge', 'L', 60), E('damned', 'edge', 'R', 120)], maxAlive: 3, label: 'LA GUARDIA' },
    { spawns: [E('ashpriest', 'smoke', 'R', 0, { x: 1450 }), E('emberling', 'edge', 'L', 50), E('chainwarden', 'edge', 'R', 120)], maxAlive: 3, label: 'OLEADA 2' },
  ] },
  { id: 'D2', sector: 'D', label: 'GUARDIÁN DE LA PUERTA', at: 11600, boss: 'gatekeeper', mini: true, events: ['cityDoors'], waves: [] },
  { id: 'E1', sector: 'E', label: 'RÍO DEL ABISMO', at: 13200, waves: [
    { spawns: [E('emberling', 'edge', 'R'), E('ashpriest', 'smoke', 'L', 60, { x: 450 }), E('damned', 'edge', 'R', 130)], maxAlive: 3 },
  ] },
  { id: 'E2', sector: 'E', label: 'RÍO DEL ABISMO', at: 14700, checkpoint: 'rio', waves: [
    { spawns: [E('infernal', 'door', 'R', 0, { x: 1500 }), E('ashpriest', 'smoke', 'L', 70, { x: 450 }), E('hellknight', 'edge', 'R', 150)], maxAlive: 3, label: 'LA GUARDIA INFERNAL' },
  ] },
  { id: 'F1', sector: 'F', label: 'TEMPLO INFERNAL', at: 16400, waves: [
    // Menos enemigos a propósito: este sector es tensión, no criba.
    { spawns: [E('hellknight', 'edge', 'R'), E('hellknight', 'edge', 'L', 90)], maxAlive: 2, label: 'LOS CENTINELAS DEL TEMPLO' },
  ] },
  { id: 'F2', sector: 'F', label: 'AZAEL', at: 17700, boss: 'azael', mini: true, events: ['azaelOmen'], waves: [] },
  { id: 'G1', sector: 'G', label: 'TORMENTA INFERNAL', at: 19100, events: ['stormRises'], waves: [
    { spawns: [E('infernal', 'edge', 'R'), E('crimsonWarlock', 'smoke', 'L', 90, { x: 500 }), E('hellknight', 'edge', 'R', 190)], maxAlive: 3, label: 'PACTO CARMESÍ' },
  ] },
  // Checkpoint antes de Susanoo: sin él, un CONTINUE en el jefe final devolvía a
  // E2 (6 km atrás) y obligaba a repetir F1, a Azael (minijefe), G1 y G2.
  { id: 'G2', sector: 'G', label: 'TORMENTA INFERNAL', at: 20400, checkpoint: 'tormenta', events: ['gColumn'], waves: [
    { spawns: [E('chainwarden', 'edge', 'R'), E('hellknight', 'edge', 'L', 60), E('ashpriest', 'smoke', 'R', 130, { x: 1450 })], maxAlive: 3 },
  ] },
  { id: 'H1', sector: 'H', label: 'ARENA DE SUSANOO', at: L4.arena, boss: 'susanoo', final: true, events: ['preSusanoo'], waves: [] },
];

export const PROPS_L4: PropSpawn[] = [
  { family: 'brazier', x: 540, y: 840 }, { family: 'urn_old', x: 1150, y: 960 }, { family: 'barricade_wood', x: 1700, y: 900 }, { family: 'totem', x: 2150, y: 840 }, { family: 'brazier', x: 2600, y: 840 },
  { family: 'barrel_wood', x: 3150, y: 950 }, { family: 'statue_ruin', x: 3700, y: 830 }, { family: 'urn_old', x: 4200, y: 960 }, { family: 'relic_crate', x: 4700, y: 930 }, { family: 'totem', x: 5250, y: 840 }, { family: 'brazier', x: 5700, y: 840 },
  { family: 'column_ruin', x: 6150, y: 830 }, { family: 'urn_old', x: 6600, y: 960 }, { family: 'altar', x: 7100, y: 840 }, { family: 'column_ruin', x: 7600, y: 840 }, { family: 'statue_ruin', x: 8100, y: 830 }, { family: 'barrel_wood', x: 8600, y: 950 },
  { family: 'brazier', x: 9100, y: 840 }, { family: 'urn_old', x: 9600, y: 960 }, { family: 'statue_ruin', x: 10100, y: 830 }, { family: 'barricade_wood', x: 10600, y: 900 }, { family: 'relic_crate', x: 11100, y: 940 }, { family: 'column_ruin', x: 11700, y: 840 },
  { family: 'crystal', x: 12400, y: 850 }, { family: 'brazier', x: 12950, y: 840 }, { family: 'altar', x: 13500, y: 850 }, { family: 'crystal', x: 14100, y: 850 }, { family: 'urn_old', x: 14650, y: 960 },
  { family: 'altar', x: 15500, y: 850 }, { family: 'brazier', x: 16100, y: 840 }, { family: 'column_ruin', x: 16700, y: 840 }, { family: 'altar', x: 17300, y: 850 }, { family: 'brazier', x: 17800, y: 840 },
  { family: 'statue_ruin', x: 18400, y: 830 }, { family: 'barricade_wood', x: 19000, y: 900 }, { family: 'relic_crate', x: 19600, y: 940 }, { family: 'column_ruin', x: 20200, y: 840 }, { family: 'totem', x: 20800, y: 840 },
  { family: 'brazier', x: 21500, y: 840 }, { family: 'column_ruin', x: 22800, y: 840 }, { family: 'urn_old', x: 23600, y: 960 },
];

const look = (sky: [number, number, number], fog: number, ground: string, wind: number, o: Partial<StageTheme['look'][string]> = {}) =>
  ({ sky, rain: 0, fog, ground, wind, ...o });
export const THEME_L4: StageTheme = {
  id: 'hell', tag: 'TEMP_LEVEL4_', bolt: 0xffb070, artMode: 'level4',
  look: {
    // Cielos oscuros con rescoldo arriba: el naranja vive en el HORIZONTE, no en el suelo.
    A: look([0x1a0f0c, 0x3a1a12, 0x7a3418], 0.22, 'obsidian', -30, { light: 0.95 }),
    B: look([0x241612, 0x4a2418, 0x8e4a22], 0.34, 'ashfield', -90, { light: 1.0 }),
    C: look([0x140c0a, 0x2e1410, 0x6a2a14, ], 0.28, 'obsidian', -25, { light: 0.85, bolt: [14000, 22000], boltPower: 0.5 }),
    D: look([0x1e1210, 0x3e1e16, 0x82401e], 0.24, 'hellstone', -40, { light: 1.0 }),
    E: look([0x180e10, 0x3a1620, 0x8e2a2a], 0.30, 'obsidian', -35, { light: 0.9 }),
    F: look([0x120c0c, 0x281410, 0x5a2a16], 0.18, 'hellstone', -18, { light: 0.8 }),
    G: look([0x1c100e, 0x44201a, 0x9a4a24], 0.40, 'ashfield', -140, { light: 1.0, bolt: [9000, 15000], boltPower: 0.8 }),
    H: look([0x141418, 0x2e2a34, 0x6a5a58], 0.30, 'obsidian', -110, { light: 0.95, bolt: [7000, 12000], boltPower: 0.9 }),
  },
  layers: [
    { id: 'hellSky', kind: 'clouds', f: 0.03, base: 540, h: 540, depth: -112, col: 0x4a241a, rim: 0xc06030, alpha: 0.55, drift: 4, def: 'plain' },
    { id: 'emberAir', kind: 'emberfall', f: 0.06, base: 760, h: 760, depth: -110, col: 0x000000, rim: 0xff8a3a, alpha: 0.9 },
    { id: 'gate', kind: 'hellgate', f: 0.12, base: 760, h: 740, depth: -104, col: 0x2a1a16, rim: 0xff6a28, alpha: 0.95, def: 'plain', only: ['A'] },
    { id: 'spiresFar', kind: 'spires', f: 0.16, base: 700, h: 620, depth: -102, col: 0x2e1c18, rim: 0xc05828, alpha: 0.9, def: 'plain', only: ['B', 'C', 'E', 'G', 'H'] },
    { id: 'citadelFar', kind: 'citadel', f: 0.22, base: 740, h: 600, depth: -98, col: 0x261a18, rim: 0xe08040, def: 'plain', only: ['A', 'D', 'F', 'G'], gap: 0.2 },
    { id: 'spiresMid', kind: 'spires', f: 0.34, base: 770, h: 560, depth: -92, col: 0x1e1412, rim: 0x9a4420, def: 'few', only: ['B', 'C', 'E', 'H'], gap: 0.3 },
    { id: 'citadelMid', kind: 'citadel', f: 0.48, base: 778, h: 540, depth: -76, col: 0x18100e, rim: 0xc06830, def: 'plain', only: ['D', 'F', 'G'], gap: 0.25 },
    { id: 'chainsFar', kind: 'chains', f: 0.56, base: 500, h: 500, depth: -66, col: 0x241a16, rim: 0x8a5030, alpha: 0.75, only: ['A', 'C', 'D', 'G', 'H'], gap: 0.3 },
    { id: 'ruinsNear', kind: 'ruins', f: 0.72, base: 795, h: 580, depth: -54, col: 0x120c0b, rim: 0x7a3a1c, def: 'plain', only: ['B', 'C', 'D', 'E', 'G'], gap: 0.3 },
  ],
  foreground: [
    { x: 1400, kind: 'column', sf: 1.4 }, { x: 3600, kind: 'rock', sf: 1.4 }, { x: 5200, kind: 'banner', sf: 1.3, flip: true },
    { x: 7000, kind: 'column', sf: 1.5 }, { x: 8500, kind: 'rock', sf: 1.4 }, { x: 10300, kind: 'banner', sf: 1.3 },
    { x: 12000, kind: 'column', sf: 1.4 }, { x: 13800, kind: 'rock', sf: 1.3 }, { x: 16200, kind: 'column', sf: 1.5 },
    { x: 17600, kind: 'banner', sf: 1.3, flip: true }, { x: 19500, kind: 'rock', sf: 1.4 }, { x: 22500, kind: 'column', sf: 1.5 },
  ],
};

export const STAGE_L4: StageDef = {
  id: 4, key: 'Level4', name: 'INFIERNO', hud: 'NIVEL 4 · INFIERNO', worldW: L4.worldW, startX: L4.startX,
  sectors: SECTORS_L4, encounters: ENCOUNTERS_L4, props: PROPS_L4, theme: THEME_L4,
  banner: 'INFIERNO', next: 'void', clearBonus: 9000,
  triggers: [
    { id: 'B', x: 3000, banner: 'CAMINO DE CENIZA' },
    { id: 'C', x: 6100, banner: 'POZO DE LOS CAÍDOS', fade: [10, 6, 4] },
    { id: 'D', x: 9000, banner: 'CIUDAD DE LOS CAÍDOS', fade: [8, 10, 6] },
    { id: 'E', x: 12300, banner: 'RÍO DEL ABISMO', fade: [12, 6, 6] },
    { id: 'F', x: 15300, banner: 'TEMPLO INFERNAL', fade: [6, 4, 2] },
    { id: 'G', x: 18100, banner: 'TORMENTA INFERNAL', fade: [16, 14, 8] },
    { id: 'H', x: 21100, banner: 'ARENA DE SUSANOO', fade: [20, 18, 10] },
  ],
  bosses: {
    gatekeeper: { name: 'GUARDIÁN DE LA PUERTA', sub: 'EL QUE NO DEJA SALIR' },
    azael: { name: 'AZAEL', sub: '¿QUÉ BUSCAS AQUÍ?' },
    susanoo: { name: 'SUSANOO', sub: 'LA TORMENTA QUE PARTIÓ A LA SERPIENTE' },
  },
  bossFx: { intro: 'stormUp', p2: 'stormUp', p3: 'lightning', collapse: 'lightning' },
  wind: [[0, -30], [2900, -90], [6000, -25], [8900, -40], [12200, -35], [15200, -18], [18000, -140], [21000, -110]],
};
