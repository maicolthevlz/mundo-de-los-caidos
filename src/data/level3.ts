import type { PropSpawn } from '../world/envConfig';
import type { SectorDef } from '../world/sectors';
import type { StageTheme } from '../world/StageBackdrop';
import { EncounterData, mkE as E, StageDef } from './stage';

// =====================================================================
//  NIVEL 3 — OLIMPO CAÍDO (boss: ZEUS). Todo por datos. Arte: TEMP_LEVEL3_* (capas procedurales a escala/posición definitivas).
//  Paleta: marfil, oro, piedra gris, azul cielo, sombras frías y energía divina. NUNCA todo blanco: el contraste de lectura
//  lo da el suelo (mármol gris-azulado) y las siluetas oscuras del primer plano.
// =====================================================================
export const L3 = { worldW: 23600, startX: 240, arena: 21680 };
const X = { A: [0, 2800], B: [2800, 5800], C: [5800, 8800], D: [8800, 11800], E: [11800, 15200], F: [15200, 18400], G: [18400, 21400], H: [21400, 23600] } as const;
const GOLD = 0xffe49a, SKY = 0x9fd8ff, DIVINE = 0xfff0c0;

const hz = (id: string, kind: 'bolt' | 'aether', x: number, y: number, cycle: [number, number, number], damage: number, phase = 0, w = 220, d = 52) => ({ id, kind, x, y, w, d, cycle, damage, phase });
// La cama de ambiente del Olimpo es PROPIA (antes se reutilizaba la 'wind' del Nivel 2):
// viento de gran altura + zumbido divino en quinta. Ver core/Sfx.ts → ambient('olympus').
const sec = (id: string, name: string, k: keyof typeof X, o: Partial<SectorDef>): SectorDef => ({ id, name, x0: X[k][0], x1: X[k][1], ambient: 'olympus', lights: [], anim: [], parts: [], hazards: [], events: [], foreground: [], ...o });
const fall = (id: string, x0: number, x1: number, rate: number) => ({ preset: 'drips' as const, x0, x1, y: 220, h: 10, rate, id });
/** Sonido ambiental por datos (SectorRuntime → case 'sfx'). Intervalos distintos por
 *  sector A PROPÓSITO: si todos compartieran periodo el ambiente sonaría a metrónomo. */
const snd = (id: string, name: string, k: keyof typeof X, every: [number, number]) =>
  ({ id, every, range: [X[k][0], X[k][1]] as [number, number], action: 'sfx', args: { name } });

export const SECTORS_L3: SectorDef[] = [
  sec('A', 'ASCENSO AL OLIMPO', 'A', {
    lights: [{ kind: 'glow', x: 1400, y: 520, mode: 'steady', color: GOLD, size: 640, seed: 3, depth: -90 }],
    anim: [{ kind: 'flag', x: 900, y: 380, s: 1.3, amp: 5, depth: -60, tint: 0xd8c070 }, { kind: 'flag', x: 2300, y: 380, s: 1.3, amp: 6, depth: -60, speed: 1.1, tint: 0xd8c070 }],
    parts: [{ preset: 'wisps', x0: 0, x1: 2800, y: 560, h: 220, rate: 0.7 }, { preset: 'gold', x0: 0, x1: 2800, y: 520, h: 360, rate: 0.8 }, { preset: 'leaves', x0: 0, x1: 2800, y: 480, h: 360, rate: 0.35 }],
    events: [{ id: 'cloudsOpen', atX: 520, action: 'stageFx', args: { name: 'cloudsOpen' } }, snd('aWind', 'olympusWind', 'A', [7000, 12000]), snd('aHum', 'divineHum', 'A', [15000, 23000])],
  }),
  sec('B', 'TERRAZAS CELESTIALES', 'B', {
    lights: [{ kind: 'glow', x: 4300, y: 540, mode: 'steady', color: GOLD, size: 600, seed: 5, depth: -90 }],
    anim: [{ kind: 'flag', x: 3800, y: 380, s: 1.3, amp: 6, depth: -60, tint: 0xd8c070 }, { kind: 'flag', x: 5200, y: 380, s: 1.3, amp: 6, depth: -60, speed: 1.2, tint: 0xd8c070 }],
    parts: [{ preset: 'wisps', x0: 2800, x1: 5800, y: 560, h: 220, rate: 0.7 }, { preset: 'gold', x0: 2800, x1: 5800, y: 520, h: 360, rate: 0.7 }, fall('wfB', 3300, 3340, 7), { preset: 'spray', x0: 3290, x1: 3350, y: 760, h: 10, rate: 2 }],
    hazards: [hz('b_aeth1', 'aether', 4600, 900, [900, 2400, 4600], 6, 1400, 260)],
    events: [{ id: 'statueFall', atX: 4300, action: 'stageFx', args: { name: 'statueFall', sx: 1500 } }, snd('bWind', 'olympusWind', 'B', [8000, 13000]), snd('bHum', 'divineHum', 'B', [17000, 26000])],
  }),
  sec('C', 'COLUMNATA QUEBRADA', 'C', {
    lights: [{ kind: 'glow', x: 7100, y: 520, mode: 'buzz', color: SKY, size: 640, seed: 8, depth: -90 }],
    anim: [{ kind: 'flag', x: 6300, y: 380, s: 1.4, amp: 7, depth: -60, tint: 0xd8c070 }, { kind: 'chain', x: 7600, y: 30, s: 1, amp: 2, depth: -60 }],
    parts: [{ preset: 'marble', x0: 5800, x1: 8800, y: 60, h: 20, rate: 0.25 }, { preset: 'wisps', x0: 5800, x1: 8800, y: 560, h: 220, rate: 0.6 }, { preset: 'gold', x0: 5800, x1: 8800, y: 520, h: 360, rate: 0.6 }],
    hazards: [hz('c_aeth1', 'aether', 7000, 940, [900, 2400, 4200], 6, 800, 260), hz('c_bolt1', 'bolt', 8300, 880, [1000, 380, 9000], 10, 4200)],
    events: [{ id: 'colFallC', action: 'columnFall', args: { x: 7650, y: 900 } }, { id: 'cThunder', every: [24000, 36000], range: [5800, 8800], action: 'flash', args: { power: 0.5 } }, snd('cThunderS', 'distantThunder', 'C', [11000, 19000]), snd('cWind', 'olympusWind', 'C', [9000, 15000])],
  }),
  sec('D', 'JARDINES DE LOS DIOSES', 'D', {
    lights: [{ kind: 'glow', x: 10100, y: 560, mode: 'steady', color: GOLD, size: 640, seed: 3, depth: -90 }, { kind: 'glow', x: 11200, y: 560, mode: 'buzz', color: SKY, size: 560, seed: 7, depth: -90 }],
    anim: [{ kind: 'flag', x: 9400, y: 400, s: 1.2, amp: 5, depth: -60, tint: 0xe8e0c8 }],
    parts: [{ preset: 'petals', x0: 8800, x1: 11800, y: 440, h: 440, rate: 1.1 }, { preset: 'gold', x0: 8800, x1: 11800, y: 520, h: 360, rate: 0.9 }, { preset: 'wisps', x0: 8800, x1: 11800, y: 600, h: 200, rate: 0.5 }, fall('wfD', 9100, 9150, 8), { preset: 'spray', x0: 9090, x1: 9160, y: 760, h: 10, rate: 2 }],
    hazards: [hz('d_aeth1', 'aether', 9700, 930, [900, 2400, 4000], 6, 600, 260), hz('d_aeth2', 'aether', 10900, 880, [900, 2400, 4000], 6, 2400, 260)],
    events: [{ id: 'fountain', action: 'stageFx', args: { name: 'fountain', x: 10400 } }, snd('dHum', 'divineHum', 'D', [12000, 19000]), snd('dWind', 'olympusWind', 'D', [10000, 17000])],
  }),
  sec('E', 'SALÓN DE LOS HÉROES', 'E', {
    lights: [{ kind: 'glow', x: 12600, y: 520, mode: 'steady', color: GOLD, size: 700, seed: 3, depth: -90 }, { kind: 'glow', x: 13800, y: 520, mode: 'buzz', color: GOLD, size: 700, seed: 6, depth: -90 }, { kind: 'glow', x: 14900, y: 520, mode: 'fail', color: SKY, size: 600, seed: 9, depth: -90 }],
    anim: [{ kind: 'flag', x: 12500, y: 360, s: 1.5, amp: 4, depth: -60, tint: 0xd8c070 }, { kind: 'flag', x: 14600, y: 360, s: 1.5, amp: 4, depth: -60, speed: 0.9, tint: 0xd8c070 }],
    parts: [{ preset: 'gold', x0: 11800, x1: 15200, y: 500, h: 380, rate: 0.9 }, { preset: 'wisps', x0: 11800, x1: 15200, y: 560, h: 220, rate: 0.4 }, { preset: 'marble', x0: 11800, x1: 15200, y: 60, h: 20, rate: 0.12 }],
    hazards: [hz('e_aeth1', 'aether', 13100, 930, [900, 2400, 4200], 6, 1000, 260), hz('e_aeth2', 'aether', 14500, 880, [900, 2400, 4200], 6, 2600, 260)],
    events: [{ id: 'greatStatue', atX: 12900, action: 'stageFx', args: { name: 'greatStatue' } }, { id: 'greatStatue2', action: 'stageFx', args: { name: 'greatStatue' } }, { id: 'colFallE', action: 'columnFall', args: { x: 13700, y: 880 } }, snd('eRumble', 'templeRumble', 'E', [12000, 20000]), snd('eHum', 'divineHum', 'E', [10000, 17000])],
  }),
  sec('F', 'PUENTES DEL CIELO', 'F', {
    lights: [{ kind: 'glow', x: 16600, y: 560, mode: 'steady', color: SKY, size: 760, seed: 4, depth: -90 }],
    anim: [{ kind: 'flag', x: 15800, y: 420, s: 1.3, amp: 9, depth: -60, speed: 1.4, tint: 0xd8c070 }, { kind: 'flag', x: 17800, y: 420, s: 1.3, amp: 9, depth: -60, speed: 1.4, tint: 0xd8c070 }],
    parts: [{ preset: 'wisps', x0: 15200, x1: 18400, y: 600, h: 260, rate: 1.0 }, { preset: 'gold', x0: 15200, x1: 18400, y: 520, h: 360, rate: 0.7 }, { preset: 'leaves', x0: 15200, x1: 18400, y: 460, h: 380, rate: 0.5 }],
    hazards: [hz('f_aeth1', 'aether', 16300, 930, [900, 2400, 4000], 6, 1000, 260), hz('f_bolt1', 'bolt', 17200, 900, [1000, 380, 8000], 10, 3000)],
    events: [{ id: 'templeDetach', atX: 16000, action: 'stageFx', args: { name: 'templeDetach' } }, { id: 'fThunder', every: [22000, 34000], range: [15200, 18400], action: 'flash', args: { power: 0.6 } }, snd('fThunderS', 'distantThunder', 'F', [9000, 16000]), snd('fWind', 'olympusWind', 'F', [6000, 10000]), { id: 'colFallF', action: 'columnFall', args: { x: 17400, y: 900 } }],
  }),
  sec('G', 'PALACIO CAÍDO', 'G', {
    lights: [{ kind: 'glow', x: 19600, y: 520, mode: 'steady', color: GOLD, size: 760, seed: 3, depth: -90 }, { kind: 'glow', x: 20800, y: 520, mode: 'fail', color: SKY, size: 760, seed: 9, depth: -90 }],
    anim: [{ kind: 'flag', x: 19000, y: 360, s: 1.6, amp: 7, depth: -60, tint: 0xd8c070 }, { kind: 'flag', x: 21100, y: 360, s: 1.6, amp: 7, depth: -60, speed: 1.2, tint: 0xd8c070 }],
    parts: [{ preset: 'gold', x0: 18400, x1: 21400, y: 500, h: 380, rate: 0.9 }, { preset: 'wisps', x0: 18400, x1: 21400, y: 560, h: 220, rate: 0.5 }, { preset: 'marble', x0: 18400, x1: 21400, y: 60, h: 20, rate: 0.3 }],
    hazards: [hz('g_aeth1', 'aether', 19300, 930, [900, 2400, 4000], 6, 800, 260), hz('g_bolt1', 'bolt', 20300, 880, [1000, 380, 7000], 10, 2400)],
    events: [{ id: 'palaceDoors', atX: 19900, action: 'stageFx', args: { name: 'palaceDoors' } }, { id: 'gThunder', every: [18000, 28000], range: [18400, 21400], action: 'flash', args: { power: 0.7, shake: 1 } }, snd('gThunderS', 'distantThunder', 'G', [8000, 14000]), snd('gRumble', 'templeRumble', 'G', [13000, 21000])],
  }),
  sec('H', 'TRONO DEL CIELO', 'H', {
    lights: [{ kind: 'glow', x: 22640, y: 500, mode: 'steady', color: DIVINE, size: 1000, seed: 5, depth: -90 }],
    anim: [{ kind: 'flag', x: 21900, y: 360, s: 1.7, amp: 8, depth: -60, tint: 0xd8c070 }, { kind: 'flag', x: 23300, y: 360, s: 1.7, amp: 8, depth: -60, speed: 1.2, tint: 0xd8c070 }],
    parts: [{ preset: 'gold', x0: 21400, x1: 23600, y: 500, h: 380, rate: 1.0 }, { preset: 'wisps', x0: 21400, x1: 23600, y: 560, h: 220, rate: 0.5 }],
    events: [{ id: 'preZeus', action: 'flash', args: { power: 1.2, shake: 2 } }, snd('hThunder', 'distantThunder', 'H', [5000, 9000]), snd('hRumble', 'templeRumble', 'H', [8000, 13000]), snd('hHum', 'divineHum', 'H', [11000, 16000])],
  }),
];

export const ENCOUNTERS_L3: EncounterData[] = [
  { id: 'A1', sector: 'A', label: 'ASCENSO AL OLIMPO', at: 900, waves: [
    { spawns: [E('legionary', 'edge', 'R'), E('legionary', 'edge', 'L', 40), E('legionary', 'edge', 'R', 100)], maxAlive: 3, label: 'LEGIONARIOS' },
    { spawns: [E('legionary', 'edge', 'R'), E('legionary', 'edge', 'L', 40), E('archer', 'edge', 'R', 100)], maxAlive: 3 },
  ] },
  { id: 'B1', sector: 'B', label: 'TERRAZAS CELESTIALES', at: 3500, waves: [
    { spawns: [E('legionary', 'edge', 'R'), E('archer', 'edge', 'L', 40), E('legionary', 'edge', 'L', 100), E('harpy', 'drop', 'R', 160, { x: 1400 })], maxAlive: 4, label: 'PRIMERA ARPÍA' },
  ] },
  { id: 'B2', sector: 'B', label: 'TERRAZAS CELESTIALES', at: 5000, waves: [
    { spawns: [E('ceraunophore', 'edge', 'R'), E('legionary', 'edge', 'L', 40), E('archer', 'edge', 'R', 90), E('harpy', 'drop', 'L', 150, { x: 500 })], maxAlive: 4 },
  ] },
  { id: 'C1', sector: 'C', label: 'COLUMNATA QUEBRADA', at: 6600, waves: [
    { spawns: [E('legionary', 'edge', 'R'), E('legionary', 'edge', 'L', 40), E('champion', 'door', 'R', 110, { x: 1500 })], maxAlive: 3, label: 'CAMPEÓN DEL AEGIS' },
    { spawns: [E('guardian', 'edge', 'R'), E('archer', 'edge', 'L', 60)], maxAlive: 3, events: ['colFallC'], label: 'LA COLUMNATA CEDE' },
  ] },
  { id: 'D1', sector: 'D', label: 'JARDINES DE LOS DIOSES', at: 9400, events: ['fountain'], waves: [
    { spawns: [E('sphinx', 'edge', 'R'), E('legionary', 'edge', 'L', 30), E('priest', 'smoke', 'R', 90, { x: 1500 }), E('harpy', 'drop', 'L', 150, { x: 600 })], maxAlive: 4 },
    { spawns: [E('harpy', 'drop', 'R', 0, { x: 1300 }), E('legionary', 'edge', 'L', 40), E('priest', 'smoke', 'L', 100, { x: 450 }), E('legionary', 'edge', 'R', 160)], maxAlive: 5 },
  ] },
  { id: 'E1', sector: 'E', label: 'SALÓN DE LOS HÉROES', at: 12500, checkpoint: 'salon', waves: [
    { spawns: [E('champion', 'door', 'R', 0, { x: 1500 }), E('legionary', 'edge', 'L', 60), E('legionary', 'edge', 'R', 120)], maxAlive: 3, label: 'OLEADA 1' },
    { spawns: [E('priest', 'smoke', 'R', 0, { x: 1450 }), E('archer', 'edge', 'L', 50), E('harpy', 'drop', 'R', 110, { x: 1000 })], maxAlive: 3, label: 'OLEADA 2', events: ['greatStatue2'] },
    { spawns: [E('talos', 'door', 'R', 0, { x: 1400 }), E('legionary', 'edge', 'L', 160, { hp: 0.7 })], maxAlive: 3, label: 'EL AUTÓMATA DEL SALÓN' },
  ] },
  { id: 'F1', sector: 'F', label: 'PUENTES DEL CIELO', at: 15900, waves: [
    { spawns: [E('harpy', 'drop', 'R', 0, { x: 1400 }), E('archer', 'edge', 'L', 50), E('champion', 'edge', 'R', 110), E('harpy', 'drop', 'L', 170, { x: 500 })], maxAlive: 4 },
  ] },
  { id: 'F2', sector: 'F', label: 'PUENTES DEL CIELO', at: 17100, events: ['colFallF'], waves: [
    { spawns: [E('guardian', 'edge', 'R'), E('priest', 'smoke', 'L', 80, { x: 450 }), E('legionary', 'edge', 'R', 140)], maxAlive: 3 },
  ] },
  { id: 'G1', sector: 'G', label: 'PALACIO CAÍDO', at: 18900, waves: [
    { spawns: [E('champion', 'door', 'R', 0, { x: 1500 }), E('priest', 'smoke', 'L', 60, { x: 450 }), E('archer', 'edge', 'R', 120), E('guardian', 'edge', 'L', 200)], maxAlive: 4, label: 'LA GUARDIA DEL PALACIO' },
  ] },
  { id: 'G2', sector: 'G', label: 'CUSTODIO DEL OLIMPO', at: 19900, boss: 'custodian', mini: true, events: ['palaceDoors'], waves: [] },
  { id: 'H1', sector: 'H', label: 'TRONO DEL CIELO', at: L3.arena, boss: 'zeus', final: true, events: ['preZeus'], waves: [] },
];

export const PROPS_L3: PropSpawn[] = [
  { family: 'amphora', x: 560, y: 940 }, { family: 'urn_marble', x: 1250, y: 960 }, { family: 'bench_marble', x: 1700, y: 880 }, { family: 'brazier', x: 2100, y: 830 }, { family: 'amphora', x: 2550, y: 990 },
  { family: 'barricade_divine', x: 3100, y: 900 }, { family: 'statue_marble', x: 3700, y: 830 }, { family: 'urn_marble', x: 4150, y: 950 }, { family: 'relic_crate', x: 4600, y: 930 }, { family: 'bench_marble', x: 5200, y: 870 }, { family: 'brazier', x: 5600, y: 840 },
  { family: 'column_marble', x: 6050, y: 830 }, { family: 'amphora', x: 6500, y: 960 }, { family: 'altar', x: 7000, y: 840 }, { family: 'column_marble', x: 7500, y: 840 }, { family: 'statue_marble', x: 8000, y: 830 }, { family: 'relic_crate', x: 8500, y: 950 },
  { family: 'planter', x: 9000, y: 880 }, { family: 'amphora', x: 9500, y: 970 }, { family: 'crystal', x: 10000, y: 840 }, { family: 'bench_marble', x: 10500, y: 890 }, { family: 'planter', x: 11000, y: 960 }, { family: 'urn_marble', x: 11500, y: 930 },
  { family: 'statue_marble', x: 12100, y: 830 }, { family: 'brazier', x: 12700, y: 850 }, { family: 'altar', x: 13300, y: 850 }, { family: 'column_marble', x: 13900, y: 840 }, { family: 'relic_crate', x: 14400, y: 950 }, { family: 'brazier', x: 14900, y: 850 },
  { family: 'barricade_divine', x: 15500, y: 900 }, { family: 'urn_marble', x: 16100, y: 960 }, { family: 'crystal', x: 16700, y: 860 }, { family: 'amphora', x: 17300, y: 950 }, { family: 'bench_marble', x: 17900, y: 890 },
  { family: 'statue_marble', x: 18600, y: 830 }, { family: 'brazier', x: 19200, y: 850 }, { family: 'relic_crate', x: 19700, y: 940 }, { family: 'column_marble', x: 20300, y: 840 }, { family: 'altar', x: 20900, y: 850 },
  { family: 'amphora', x: 21800, y: 960 }, { family: 'brazier', x: 22600, y: 850 }, { family: 'urn_marble', x: 23200, y: 940 },
];

const look = (sky: [number, number, number], fog: number, ground: string, wind: number, o: Partial<StageTheme['look'][string]> = {}) => ({ sky, rain: 0, fog, ground, wind, ...o });
export const THEME_L3: StageTheme = {
  id: 'olympus', artMode: 'level3', tag: 'TEMP_LEVEL3_', bolt: 0xfff0c0,
  look: {
    A: look([0x2e4a78, 0x5e84b8, 0xa8b4c8], 0.12, 'marble', -35, { light: 1.15 }),
    B: look([0x2a4472, 0x5878ac, 0xa0acc4], 0.12, 'marble', -45, { light: 1.15 }),
    C: look([0x34486c, 0x6478a0, 0xa4a8b8], 0.16, 'marble', -55, { bolt: [24000, 36000], boltPower: 0.5, light: 1.05 }),
    D: look([0x38587e, 0x6e94aa, 0xb0b8b4], 0.1, 'garden', -25, { light: 1.1 }),
    E: look([0x2c3a5c, 0x566888, 0x948ea0], 0.14, 'marble', -20, { light: 1.0 }),
    F: look([0x2a4880, 0x5c80b4, 0xa4b0cc], 0.2, 'bridge', -85, { bolt: [22000, 34000], boltPower: 0.6, light: 1.1 }),
    G: look([0x28325a, 0x4c5c88, 0x8a889c], 0.16, 'marble', -45, { bolt: [18000, 28000], boltPower: 0.7, light: 1.0 }),
    H: look([0x1c2444, 0x3a4670, 0x706e88], 0.14, 'marble', -60, { bolt: [6000, 11000], boltPower: 1.0, light: 0.95 }),
  },
  layers: [
    { id: 'deepSky', kind: 'clouds', f: 0.03, base: 520, h: 520, depth: -112, col: 0x8aa8d0, rim: 0xe0eaf6, alpha: 0.5, drift: 5, def: 'plain' },
    { id: 'cloudsDist', kind: 'clouds', f: 0.08, base: 600, h: 440, depth: -108, col: 0xb8c8e0, rim: 0xffffff, alpha: 0.55, drift: 9, def: 'plain' },
    { id: 'olympusBg', kind: 'olympus', f: 0.12, base: 700, h: 700, depth: -104, col: 0x7e8cae, rim: 0xffe49a, alpha: 0.92, def: 'plain', only: ['A', 'C', 'E', 'G', 'H'] },
    { id: 'isles', kind: 'isles', f: 0.22, base: 600, h: 480, depth: -98, col: 0x6e7a9a, rim: 0xe0d0a0, bob: 8, def: 'plain', gap: 0.25 },
    { id: 'isles2', kind: 'isles', f: 0.32, base: 740, h: 540, depth: -92, col: 0x586488, rim: 0xd8c070, bob: 6, def: 'few', only: ['B', 'C', 'F', 'G'], gap: 0.35 },
    { id: 'architecture', kind: 'arch', f: 0.5, base: 775, h: 520, depth: -76, col: 0x4a5472, rim: 0xffe49a, def: 'plain', only: ['A', 'B', 'D', 'E', 'G'], gap: 0.2 },
    { id: 'columnsFar', kind: 'columns', f: 0.6, base: 785, h: 560, depth: -64, col: 0x39425c, rim: 0xd8c070, def: 'plain', only: ['C', 'E', 'F', 'G', 'H'], gap: 0.25 },
    { id: 'archMid', kind: 'arch', f: 0.72, base: 795, h: 600, depth: -54, col: 0x2b3248, rim: 0xc8b060, def: 'plain', only: ['B', 'C', 'D', 'E', 'H'], gap: 0.3 },
  ],
  foreground: [
    { x: 1500, kind: 'banner', sf: 1.3 }, { x: 3900, kind: 'banner', sf: 1.3 }, { x: 5600, kind: 'banner', sf: 1.3, flip: true }, { x: 7300, kind: 'banner', sf: 1.3 }, { x: 9500, kind: 'branch' }, { x: 10800, kind: 'banner', sf: 1.3 },
    { x: 12700, kind: 'banner', sf: 1.3 }, { x: 14200, kind: 'banner', sf: 1.3 }, { x: 16500, kind: 'rock', sf: 1.4 }, { x: 17700, kind: 'banner', sf: 1.3, flip: true }, { x: 19400, kind: 'banner', sf: 1.3 }, { x: 22000, kind: 'banner', sf: 1.3 },
  ],
};

export const STAGE_L3: StageDef = {
  id: 3, key: 'Level3', name: 'OLIMPO CAÍDO', hud: 'NIVEL 3 · OLIMPO CAÍDO', worldW: L3.worldW, startX: L3.startX,
  sectors: SECTORS_L3, encounters: ENCOUNTERS_L3, props: PROPS_L3, theme: THEME_L3, banner: 'OLIMPO CAÍDO', next: 'yomi', clearBonus: 7000,
  triggers: [
    { id: 'B', x: 2900, banner: 'TERRAZAS CELESTIALES' }, { id: 'C', x: 5900, banner: 'COLUMNATA QUEBRADA' }, { id: 'D', x: 8900, banner: 'JARDINES DE LOS DIOSES', fade: [8, 14, 8] },
    { id: 'E', x: 11900, banner: 'SALÓN DE LOS HÉROES', fade: [10, 8, 0] }, { id: 'F', x: 15300, banner: 'PUENTES DEL CIELO' }, { id: 'G', x: 18500, banner: 'PALACIO CAÍDO', fade: [6, 6, 12] }, { id: 'H', x: 21500, banner: 'TRONO DEL CIELO', fade: [20, 18, 6] },
  ],
  bosses: { custodian: { name: 'CUSTODIO DEL OLIMPO', sub: 'EL ÚLTIMO GUARDIÁN' }, zeus: { name: 'ZEUS', sub: 'REY DEL OLIMPO' } },
  bossFx: { intro: 'zeusSky', p2: 'zeusSky', p3: 'zeusSky', collapse: 'lightning' },
  wind: [[0, -35], [2800, -45], [5800, -55], [8800, -25], [11800, -20], [15200, -85], [18400, -45], [21400, -60]],
};
