import type { PropSpawn } from '../world/envConfig';
import type { SectorDef } from '../world/sectors';
import type { StageTheme } from '../world/StageBackdrop';
import { EncounterData, mkE as E, StageDef } from './stage';

// =====================================================================
//  NIVEL 2 — TIERRAS DE LA TORMENTA (boss: THOR). Todo por datos: sectores, ambiente, encuentros, props y tema visual.
//  Arte modular PNG: level2Scenery.ts / level2Art.json. El recorrido y el combate siguen dirigidos por estos datos.
// =====================================================================
export const L2 = { worldW: 24000, startX: 240, arena: 22080 };
const X = { A: [0, 2800], B: [2800, 6000], C: [6000, 9200], D: [9200, 12400], E: [12400, 15800], F: [15800, 18800], G: [18800, 21800], H: [21800, 24000] } as const;
const BLUE = 0x6fc0ff, WARM = 0xffb060;

const hz = (id: string, kind: 'bolt' | 'electric', x: number, y: number, cycle: [number, number, number], damage: number, phase = 0, w = 200, d = 52) => ({ id, kind, x, y, w, d, cycle, damage, phase });

// ---------------------------------------------------------------- SECTORES (ambiente vivo)
// Painted cloth/poles/chains are authored in level2Scenery; suppress the old
// rectangle-based flag and chain presenters while preserving other animation.
const sec = (id: string, name: string, k: keyof typeof X, o: Partial<SectorDef>): SectorDef => ({ id, name, x0: X[k][0], x1: X[k][1], ambient: 'wind', lights: [], parts: [], hazards: [], events: [], foreground: [], ...o, anim:(o.anim??[]).filter(a=>a.kind!=='flag'&&a.kind!=='chain') });
export const SECTORS_L2: SectorDef[] = [
  sec('A', 'UMBRAL DE LA TORMENTA', 'A', {
    lights: [{ kind: 'glow', x: 1400, y: 660, mode: 'buzz', color: BLUE, size: 520, seed: 3, depth: -90 }],
    anim: [{ kind: 'flag', x: 900, y: 420, s: 1.2, amp: 6, depth: -60 }, { kind: 'flag', x: 2200, y: 400, s: 1.1, amp: 7, depth: -60, speed: 1.1 }],
    parts: [{ preset: 'leaves', x0: 0, x1: 2800, y: 520, h: 360, rate: 0.9 }, { preset: 'mist', x0: 0, x1: 2800, y: 760, h: 120, rate: 0.5 }],
    events: [{ id: 'firstBolt', atX: 520, action: 'stageFx', args: { name: 'reveal' } }, { id: 'aThunder', every: [11000, 17000], range: [0, 2800], action: 'flash', args: { power: 0.7 } }],
  }),
  sec('B', 'LLANURA DEL TRUENO', 'B', {
    parts: [{ preset: 'leaves', x0: 2800, x1: 6000, y: 480, h: 400, rate: 1.4 }, { preset: 'ripples', x0: 2800, x1: 6000, y: 810, h: 200, rate: 2.2 }],
    anim: [{ kind: 'flag', x: 3900, y: 430, s: 1.3, amp: 8, depth: -60 }, { kind: 'flag', x: 5200, y: 400, s: 1.2, amp: 9, depth: -60, speed: 1.2 }],
    hazards: [hz('b_bolt1', 'bolt', 3600, 900, [950, 380, 6200], 10, 2600), hz('b_bolt2', 'bolt', 4700, 850, [950, 380, 7200], 10, 5200), hz('b_bolt3', 'bolt', 5500, 940, [950, 380, 6800], 10, 800)],
    events: [{ id: 'treeStruck', atX: 4300, action: 'stageFx', args: { name: 'treeStruck', sx: 1450 } }, { id: 'bThunder', every: [8000, 13000], range: [2800, 6000], action: 'flash', args: { power: 0.8, shake: 1 } }],
  }),
  sec('C', 'BOSQUE QUEBRADO', 'C', {
    lights: [{ kind: 'glow', x: 7900, y: 700, mode: 'fail', color: BLUE, size: 420, seed: 8, depth: -90 }],
    parts: [{ preset: 'leaves', x0: 6000, x1: 9200, y: 420, h: 420, rate: 1.1 }, { preset: 'mist', x0: 6000, x1: 9200, y: 740, h: 150, rate: 1.0 }, { preset: 'sparks', x0: 8300, x1: 8500, y: 880, h: 40, rate: 0.5 }],
    hazards: [hz('c_pud1', 'electric', 7300, 900, [800, 600, 3600], 7, 1500, 240), hz('c_pud2', 'electric', 8500, 950, [800, 600, 3600], 7, 3000, 240)],
    events: [{ id: 'branchFall', action: 'stageFx', args: { name: 'branchFall', sx: 1000 } }, { id: 'cThunder', every: [14000, 22000], range: [6000, 9200], action: 'flash', args: { power: 0.6 } }],
  }),
  sec('D', 'GARGANTA DEL RELÁMPAGO', 'D', {
    lights: [{ kind: 'glow', x: 10800, y: 540, mode: 'buzz', color: BLUE, size: 640, seed: 12, depth: -90 }, { kind: 'glow', x: 11800, y: 600, mode: 'fail', color: BLUE, size: 520, seed: 19, depth: -90 }],
    parts: [{ preset: 'rubble', x0: 9200, x1: 12400, y: 100, h: 20, rate: 0.35 }, { preset: 'dust', x0: 9200, x1: 12400, y: 500, h: 380, rate: 0.8 }, { preset: 'ripples', x0: 9200, x1: 12400, y: 810, h: 200, rate: 1.8 }],
    hazards: [hz('d_bolt1', 'bolt', 10100, 880, [900, 380, 5600], 11, 2000), hz('d_bolt2', 'bolt', 10950, 930, [900, 380, 5600], 11, 4200), hz('d_bolt3', 'bolt', 11700, 850, [900, 380, 5600], 11, 800), hz('d_pud1', 'electric', 10500, 960, [800, 700, 3200], 8, 1000, 260), hz('d_pud2', 'electric', 11400, 900, [800, 700, 3200], 8, 2400, 260)],
    events: [{ id: 'wallStrike', action: 'stageFx', args: { name: 'wallStrike' } }, { id: 'dThunder', every: [7000, 12000], range: [9200, 12400], action: 'flash', args: { power: 1, shake: 2 } }],
  }),
  sec('E', 'SANTUARIO ARRUINADO', 'E', {
    lights: [{ kind: 'glow', x: 13000, y: 520, mode: 'steady', color: WARM, size: 420, seed: 3, depth: -90 }, { kind: 'glow', x: 14000, y: 520, mode: 'buzz', color: WARM, size: 420, seed: 5, depth: -90 }, { kind: 'glow', x: 15200, y: 540, mode: 'fail', color: BLUE, size: 520, seed: 9, depth: -90 }],
    anim: [{ kind: 'flag', x: 12800, y: 360, s: 1.4, amp: 5, depth: -60 }, { kind: 'flag', x: 14900, y: 360, s: 1.4, amp: 5, depth: -60, speed: 0.9 }, { kind: 'chain', x: 13600, y: 40, s: 1, amp: 2, depth: -60 }],
    parts: [{ preset: 'dust', x0: 12400, x1: 15800, y: 500, h: 380, rate: 0.7 }, { preset: 'embers', x0: 12800, x1: 15400, y: 820, h: 100, rate: 0.5 }, { preset: 'leaves', x0: 12400, x1: 15800, y: 500, h: 300, rate: 0.3 }],
    hazards: [hz('e_pud1', 'electric', 13500, 940, [800, 600, 3800], 7, 1400, 240), hz('e_pud2', 'electric', 14600, 880, [800, 600, 3800], 7, 3100, 240)],
    events: [{ id: 'sanctDoors', action: 'stageFx', args: { name: 'doors', x: 15500, col: BLUE } }, { id: 'eThunder', every: [14000, 20000], range: [12400, 15800], action: 'flash', args: { power: 0.6 } }],
  }),
  sec('F', 'ALTOS DE LA TEMPESTAD', 'F', {
    lights: [{ kind: 'glow', x: 17000, y: 560, mode: 'buzz', color: BLUE, size: 700, seed: 6, depth: -90 }],
    anim: [{ kind: 'flag', x: 16300, y: 420, s: 1.3, amp: 11, depth: -60, speed: 1.4 }, { kind: 'flag', x: 18200, y: 420, s: 1.3, amp: 12, depth: -60, speed: 1.5 }],
    parts: [{ preset: 'leaves', x0: 15800, x1: 18800, y: 450, h: 400, rate: 1.4 }, { preset: 'dust', x0: 15800, x1: 18800, y: 500, h: 380, rate: 0.8 }, { preset: 'ripples', x0: 15800, x1: 18800, y: 810, h: 200, rate: 2.4 }],
    hazards: [hz('f_bolt1', 'bolt', 16500, 890, [900, 380, 5200], 11, 1500), hz('f_bolt2', 'bolt', 17300, 940, [900, 380, 5200], 11, 3800), hz('f_bolt3', 'bolt', 18100, 860, [900, 380, 5200], 11, 600)],
    events: [{ id: 'stormUp', atX: 16200, action: 'stageFx', args: { name: 'stormUp', k: 1 } }, { id: 'fThunder', every: [6000, 10000], range: [15800, 18800], action: 'flash', args: { power: 1, shake: 2 } }],
  }),
  sec('G', 'CAMINO DEL MARTILLO', 'G', {
    lights: [{ kind: 'glow', x: 19800, y: 560, mode: 'steady', color: BLUE, size: 640, seed: 5, depth: -90 }, { kind: 'glow', x: 21000, y: 560, mode: 'buzz', color: BLUE, size: 640, seed: 11, depth: -90 }],
    anim: [{ kind: 'flag', x: 19300, y: 380, s: 1.5, amp: 12, depth: -60, speed: 1.5 }, { kind: 'flag', x: 21500, y: 380, s: 1.5, amp: 12, depth: -60, speed: 1.6 }],
    parts: [{ preset: 'dust', x0: 18800, x1: 21800, y: 500, h: 380, rate: 0.8 }, { preset: 'sparks', x0: 19600, x1: 21400, y: 800, h: 120, rate: 0.4 }, { preset: 'ripples', x0: 18800, x1: 21800, y: 810, h: 200, rate: 2.4 }],
    hazards: [hz('g_bolt1', 'bolt', 19500, 900, [900, 380, 4800], 11, 1200), hz('g_bolt2', 'bolt', 20200, 860, [900, 380, 4800], 11, 3300), hz('g_pud1', 'electric', 20800, 950, [800, 700, 3000], 8, 1000, 260)],
    events: [{ id: 'monoliths', atX: 19300, action: 'stageFx', args: { name: 'monoliths' } }, { id: 'monoliths2', action: 'stageFx', args: { name: 'monoliths' } }, { id: 'gThunder', every: [5000, 9000], range: [18800, 21800], action: 'flash', args: { power: 1, shake: 2 } }],
  }),
  sec('H', 'TRONO DE LA TORMENTA', 'H', {
    lights: [{ kind: 'glow', x: 22980, y: 520, mode: 'buzz', color: BLUE, size: 900, seed: 5, depth: -90 }],
    anim: [{ kind: 'flag', x: 22300, y: 360, s: 1.6, amp: 14, depth: -60, speed: 1.6 }, { kind: 'flag', x: 23700, y: 360, s: 1.6, amp: 14, depth: -60, speed: 1.7 }],
    parts: [{ preset: 'sparks', x0: 22000, x1: 23900, y: 800, h: 120, rate: 0.6 }, { preset: 'dust', x0: 21800, x1: 24000, y: 500, h: 380, rate: 0.7 }],
    events: [{ id: 'preThor', action: 'flash', args: { power: 1.3, shake: 3 } }],
  }),
];

// ---------------------------------------------------------------- ENCUENTROS (datos)
export const ENCOUNTERS_L2: EncounterData[] = [
  // A · UMBRAL: presentar el bestiario nuevo (un superviviente del Nivel 1 aún en pie)
  { id: 'A1', sector: 'A', label: 'UMBRAL DE LA TORMENTA', at: 900, waves: [
    { spawns: [E('raider', 'edge', 'R'), E('raider', 'edge', 'L', 40), E('raider', 'edge', 'R', 100, { hp: 0.6 })], maxAlive: 3, label: 'SAQUEADORES' },
    { spawns: [E('raider', 'edge', 'R'), E('raider', 'edge', 'L', 30), E('hound', 'leap', 'R', 90)], maxAlive: 3 },
    { spawns: [E('nordRaider', 'edge', 'R'), E('nordRaider', 'edge', 'L', 40), E('nordHound', 'leap', 'R', 110)], maxAlive: 3, label: 'GUERREROS DEL NORTE' },
  ] },
  // B · LLANURA: velocidad y espacio abierto, rayos que obligan a moverse
  { id: 'B1', sector: 'B', label: 'LLANURA DEL TRUENO', at: 3700, waves: [
    { spawns: [E('hound', 'edge', 'R'), E('hound', 'edge', 'L', 35), E('raider', 'edge', 'R', 100), E('nordHound', 'edge', 'L', 150)], maxAlive: 4, label: 'SABUESOS' },
    { spawns: [E('raider', 'edge', 'R'), E('raider', 'edge', 'L', 30), E('lancer', 'edge', 'R', 100), E('hound', 'leap', 'L', 150)], maxAlive: 4 },
  ] },
  { id: 'B2', sector: 'B', label: 'LLANURA DEL TRUENO', at: 5200, waves: [
    { spawns: [E('lancer', 'edge', 'R'), E('raider', 'edge', 'L', 40), E('hound', 'leap', 'R', 90), E('raider', 'edge', 'R', 150), E('nordRaider', 'edge', 'L', 200)], maxAlive: 4 },
  ] },
  // C · BOSQUE: emboscadas desde árboles y ruinas
  { id: 'C1', sector: 'C', label: 'BOSQUE QUEBRADO', at: 6800, events: ['branchFall'], waves: [
    { spawns: [E('raider', 'behind', 'R'), E('raider', 'behind', 'L', 30), E('hound', 'behind', 'R', 90), E('raider', 'edge', 'L', 140), E('nordHound', 'behind', 'L', 190)], maxAlive: 4, label: 'EMBOSCADA' },
  ] },
  { id: 'C2', sector: 'C', label: 'RUINAS DEL BOSQUE', at: 8400, waves: [
    { spawns: [E('glacialRaider', 'edge', 'R'), E('oracle', 'smoke', 'R', 70, { x: 1500 }), E('raider', 'edge', 'L', 160), E('nordRaider', 'edge', 'R', 220)], maxAlive: 4, label: 'HIELO Y TORMENTA' },
  ] },
  // D · GARGANTA: unidades lejanas y rayos naturales
  { id: 'D1', sector: 'D', label: 'GARGANTA DEL RELÁMPAGO', at: 10200, events: ['wallStrike'], waves: [
    { spawns: [E('glacialJailer', 'edge', 'R'), E('lancer', 'edge', 'L', 30), E('oracle', 'smoke', 'R', 80, { x: 1560 })], maxAlive: 3, label: 'CARCELERO GLACIAL' },
    { spawns: [E('raider', 'edge', 'R'), E('raider', 'edge', 'L', 60), E('oracle', 'smoke', 'L', 130, { x: 400 }), E('hound', 'leap', 'R', 190), E('nordHound', 'leap', 'L', 240)], maxAlive: 4 },
  ] },
  { id: 'D2', sector: 'D', label: 'PASO ESTRECHO', at: 11500, waves: [
    { spawns: [E('lancer', 'edge', 'R'), E('raider', 'edge', 'L', 40), E('raider', 'edge', 'R', 120), E('oracle', 'smoke', 'R', 200, { x: 1450 }), E('nordRaider', 'edge', 'L', 240)], maxAlive: 4 },
  ] },
  // E · SANTUARIO: bloqueo de cámara, 3 oleadas, la última con Berserker; checkpoint al despejar
  { id: 'E1', sector: 'E', label: 'SANTUARIO ARRUINADO', at: 13400, alarm: false, checkpoint: 'santuario', onClear: ['sanctDoors'], waves: [
    { spawns: [E('raider', 'behind', 'R'), E('raider', 'edge', 'L', 40), E('lancer', 'edge', 'R', 100), E('nordRaider', 'edge', 'L', 150)], maxAlive: 4, label: 'OLEADA 1' },
    { spawns: [E('hound', 'behind', 'L'), E('hound', 'edge', 'R', 40), E('runesmith', 'smoke', 'R', 100, { x: 1500 }), E('raider', 'edge', 'L', 160), E('nordHound', 'edge', 'R', 210)], maxAlive: 4, label: 'EL FORJADOR DE RUNAS' },
    { spawns: [E('berserker', 'drop', 'R', 0, { x: 1300 }), E('raider', 'edge', 'L', 160)], maxAlive: 3, label: '¡BERSERKER!' },
  ] },
  // F · ALTOS: élite + soporte, luego presión
  { id: 'F1', sector: 'F', label: 'ALTOS DE LA TEMPESTAD', at: 16500, waves: [
    { spawns: [E('sentinel', 'door', 'R', 0, { x: 1450 }), E('oracle', 'smoke', 'L', 90, { x: 420 }), E('glacialRaider', 'edge', 'R', 190), E('nordRaider', 'edge', 'L', 240)], maxAlive: 4, label: 'CENTINELA GLACIAL' },
  ] },
  { id: 'F2', sector: 'F', label: 'ALTOS DE LA TEMPESTAD', at: 17800, waves: [
    { spawns: [E('berserker', 'leap', 'R'), E('raider', 'edge', 'L', 60), E('raider', 'edge', 'R', 110), E('hound', 'leap', 'L', 170), E('nordHound', 'leap', 'R', 220)], maxAlive: 4 },
  ] },
  // G · CAMINO DEL MARTILLO: élite, luego el Heraldo (minijefe con barra propia)
  { id: 'G1', sector: 'G', label: 'CAMINO DEL MARTILLO', at: 19500, events: ['monoliths2'], waves: [
    { spawns: [E('sentinel', 'drop', 'R', 0, { x: 1350 }), E('hound', 'edge', 'L', 70), E('hound', 'edge', 'R', 110), E('oracle', 'smoke', 'R', 170, { x: 1600 }), E('nordRaider', 'edge', 'L', 220)], maxAlive: 4, label: 'CENTINELA' },
  ] },
  { id: 'G2', sector: 'G', label: 'HERALDO DE THOR', at: 20200, boss: 'herald', mini: true, waves: [] },
  // H · TRONO: sólo Thor
  { id: 'H1', sector: 'H', label: 'TRONO DE LA TORMENTA', at: L2.arena, boss: 'thor', final: true, events: ['preThor'], waves: [] },
];

// ---------------------------------------------------------------- DESTRUIBLES (TEMP_LEVEL2_*)
export const PROPS_L2: PropSpawn[] = [
  { family: 'cart', x: 620, y: 830 }, { family: 'barrel_wood', x: 1450, y: 940 }, { family: 'barrel_wood', x: 1530, y: 990 }, { family: 'log_broken', x: 2050, y: 900 }, { family: 'urn_old', x: 2480, y: 960 },
  { family: 'barricade_wood', x: 3250, y: 880 }, { family: 'log_broken', x: 3980, y: 850 }, { family: 'barrel_wood', x: 4450, y: 930 }, { family: 'totem', x: 4900, y: 860 }, { family: 'barricade_wood', x: 5500, y: 960 }, { family: 'urn_old', x: 5800, y: 910 },
  { family: 'log_broken', x: 6450, y: 880 }, { family: 'wood_struct', x: 6900, y: 830 }, { family: 'barrel_wood', x: 7400, y: 960 }, { family: 'urn_old', x: 7850, y: 900 }, { family: 'statue_ruin', x: 8200, y: 820 }, { family: 'log_broken', x: 8800, y: 940 },
  { family: 'barrel_wood', x: 9500, y: 930 }, { family: 'column_ruin', x: 9850, y: 820 }, { family: 'totem', x: 10650, y: 850 }, { family: 'urn_old', x: 11100, y: 970 }, { family: 'barricade_wood', x: 11700, y: 900 }, { family: 'barrel_wood', x: 12150, y: 950 },
  { family: 'column_ruin', x: 12700, y: 820 }, { family: 'statue_ruin', x: 13200, y: 830 }, { family: 'urn_old', x: 13750, y: 960 }, { family: 'column_ruin', x: 14250, y: 830 }, { family: 'totem', x: 14800, y: 870 }, { family: 'urn_old', x: 15300, y: 930 },
  { family: 'barricade_wood', x: 16100, y: 900 }, { family: 'statue_ruin', x: 16900, y: 830 }, { family: 'urn_old', x: 17500, y: 950 }, { family: 'totem', x: 18200, y: 860 }, { family: 'barrel_wood', x: 18600, y: 960 },
  { family: 'totem', x: 19100, y: 850 }, { family: 'column_ruin', x: 19800, y: 830 }, { family: 'statue_ruin', x: 20500, y: 820 }, { family: 'urn_old', x: 21000, y: 960 }, { family: 'column_ruin', x: 21500, y: 830 },
  { family: 'barrel_wood', x: 22300, y: 960 }, { family: 'urn_old', x: 23500, y: 940 },
];

// ---------------------------------------------------------------- TEMA VISUAL (parallax + clima)
const look = (sky: [number, number, number], rain: number, fog: number, ground: string, wind: number, o: Partial<StageTheme['look'][string]> = {}) => ({ sky, rain, fog, ground, wind, ...o });
export const THEME_L2: StageTheme = {
  id: 'storm', tag: 'L2_', bolt: 0xcfe0ff,artMode:'level2',precipitation:'snow',
  look: {
    A: look([0x1a2230, 0x2c3a4e, 0x4a5a68], 0.45, 0.22, 'mud', -70, { bolt: [9000, 16000], boltPower: 0.8, light: 0.95 }),
    B: look([0x121a26, 0x23324a, 0x3a4c62], 1.0, 0.26, 'mud', -140, { bolt: [4500, 9000], boltPower: 1, light: 0.9 }),
    C: look([0x161c1e, 0x28332e, 0x3c4a44], 0.3, 0.34, 'mud', -40, { bolt: [10000, 18000], boltPower: 0.7, light: 0.85 }),
    D: look([0x141828, 0x28304c, 0x3f4a6a], 0.85, 0.2, 'rock', -110, { bolt: [4000, 8000], boltPower: 1.2, light: 0.85 }),
    E: look([0x1a1e26, 0x2c323c, 0x44484e], 0.25, 0.3, 'flag', -30, { bolt: [12000, 20000], boltPower: 0.6, light: 0.9 }),
    F: look([0x0e1424, 0x1c2a4a, 0x33446a], 1.2, 0.18, 'rock', -200, { bolt: [3000, 6000], boltPower: 1.2, light: 0.9 }),
    G: look([0x0c1020, 0x182446, 0x2c3c66], 1.3, 0.15, 'rock', -230, { bolt: [2600, 5000], boltPower: 1.3, light: 0.95 }),
    H: look([0x080a18, 0x16204a, 0x2a3a70], 1.4, 0.12, 'flag', -260, { bolt: [2000, 4200], boltPower: 1.5, light: 1.0 }),
  },
  layers: [
    { id: 'peaks', kind: 'mountains', f: 0.06, base: 560, h: 460, depth: -110, col: 0x1c2638, rim: 0x4a5c80, def: 'peaks' },
    { id: 'cloudsFar', kind: 'clouds', f: 0.12, base: 400, h: 400, depth: -105, col: 0x2a3448, rim: 0x56688a, alpha: 0.7, drift: 7, def: 'plain' },
    { id: 'mount2', kind: 'mountains', f: 0.18, base: 650, h: 420, depth: -100, col: 0x18202e, rim: 0x3a4a6a, def: 'canyon', styles: { F: 'peaks', G: 'peaks', H: 'peaks' } },
    { id: 'ruinsFar', kind: 'ruins', f: 0.3, base: 700, h: 360, depth: -95, col: 0x141a26, rim: 0x344058, def: 'plain', only: ['A', 'E', 'G', 'H'], styles: { E: 'temple', G: 'temple', H: 'temple' }, gap: 0.25 },
    { id: 'treesFar', kind: 'trees', f: 0.34, base: 710, h: 420, depth: -92, col: 0x10161c, def: 'dead', only: ['B', 'C'], styles: { C: 'forest' }, gap: 0.1 },
    { id: 'cliffFar', kind: 'cliff', f: 0.4, base: 760, h: 700, depth: -88, col: 0x141824, rim: 0x3a4466, def: 'left', only: ['D', 'F'], styles: { F: 'right' } },
    { id: 'monolith', kind: 'monoliths', f: 0.5, base: 770, h: 520, depth: -80, col: 0x10141e, rim: 0x6fc0ff, def: 'plain', only: ['F', 'G', 'H'], gap: 0.3 },
    { id: 'treesMid', kind: 'trees', f: 0.62, base: 800, h: 560, depth: -62, col: 0x090c10, def: 'dead', only: ['A', 'B', 'C'], styles: { C: 'forest' }, gap: 0.2 },
    { id: 'ruinsMid', kind: 'ruins', f: 0.7, base: 790, h: 420, depth: -56, col: 0x0c1016, rim: 0x2c3850, def: 'temple', only: ['E', 'G', 'H'], gap: 0.3 },
    { id: 'cliffMid', kind: 'cliff', f: 0.78, base: 790, h: 760, depth: -52, col: 0x0b0e15, rim: 0x2c3650, def: 'right', only: ['D', 'F'], styles: { F: 'left' }, gap: 0.15 },
  ],
  foreground: [
    { x: 1500, kind: 'branch' }, { x: 3900, kind: 'branch' }, { x: 5300, kind: 'branch', flip: true }, { x: 7100, kind: 'branch' }, { x: 8000, kind: 'branch' }, { x: 8900, kind: 'branch', flip: true },
    { x: 10600, kind: 'rock', sf: 1.4 }, { x: 11900, kind: 'rock', sf: 1.5, flip: true }, { x: 13900, kind: 'banner', sf: 1.3 }, { x: 15000, kind: 'banner', sf: 1.3 }, { x: 17000, kind: 'rock', sf: 1.4 }, { x: 18500, kind: 'rock', sf: 1.5, flip: true }, { x: 20300, kind: 'banner', sf: 1.3 }, { x: 22500, kind: 'banner', sf: 1.3 },
  ],
};

export const STAGE_L2: StageDef = {
  id: 2, key: 'Level2', name: 'TIERRAS DE LA TORMENTA', hud: 'NIVEL 2 · TIERRAS DE LA TORMENTA', worldW: L2.worldW, startX: L2.startX,
  sectors: SECTORS_L2, encounters: ENCOUNTERS_L2, props: PROPS_L2, theme: THEME_L2, banner: 'TIERRAS DE LA TORMENTA', next: 'level3', clearBonus: 6000,
  triggers: [
    { id: 'B', x: 2900, banner: 'LLANURA DEL TRUENO' }, { id: 'C', x: 6100, banner: 'BOSQUE QUEBRADO', fade: [0, 4, 0] }, { id: 'D', x: 9300, banner: 'GARGANTA DEL RELÁMPAGO' },
    { id: 'E', x: 12500, banner: 'SANTUARIO ARRUINADO', fade: [0, 0, 6] }, { id: 'F', x: 15900, banner: 'ALTOS DE LA TEMPESTAD' }, { id: 'G', x: 18900, banner: 'CAMINO DEL MARTILLO' }, { id: 'H', x: 21900, banner: 'TRONO DE LA TORMENTA', fade: [0, 0, 20] },
  ],
  bosses: { herald: { name: 'HERALDO DE THOR', sub: 'LA VOZ DEL TRUENO' }, thor: { name: 'THOR', sub: 'SEÑOR DE LA TORMENTA' } },
  bossFx: { intro: 'thorStorm', p2: 'stormUp', collapse: 'lightning' },
  wind: [[0, -70], [2800, -140], [6000, -40], [9200, -110], [12400, -30], [15800, -200], [18800, -230], [21800, -260]],
};
