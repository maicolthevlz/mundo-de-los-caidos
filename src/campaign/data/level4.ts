import type { CampaignSection, PlatformDef } from '../types';

// =====================================================================
//  NIVEL 4 · INFIERNO — §49 GRAN ESCAPE DE LAVA ASCENDENTE (entre el Río del
//  Abismo y el Templo Infernal, x 15 300–17 150; el piloto horizontal de lava
//  de Codex sigue en el río, x ≈ 13 540).
//  Reglas de salto (física real, personaje más torpe: apex 113 px, alcance 232 px):
//  escalones ≤ 75 px, huecos ≤ 60 px salvo donde un mecanismo despliega un puente.
//  Todas las superficies comparten la banda de profundidad 845–955: en móvil no
//  hay que corregir la profundidad para aterrizar.
// =====================================================================

const Y0 = 845, Y1 = 955;
let n = 0;
/** Superficies del pozo en orden de ruta; el suelo va primero (la lava lo consume antes que nada). */
const ids: string[] = ['l4a_floor'];
/** Plataforma de basalto centrada en `x` a cota `top`. */
const P = (x: number, top: number, w = 220, extra: Partial<PlatformDef> = {}): PlatformDef => {
  const id = extra.id ?? `l4a_${String(++n).padStart(2, '0')}`;
  ids.push(id);
  // Todas son losas suspendidas en el pozo: se pasa por debajo, y una caída nunca deja un muro entre el jugador y la ruta.
  return { id, x: Math.round(x - w / 2), w, y0: Y0, y1: Y1, top, material: 'obsidian', floating: true, thick: Math.min(44, top - 20), ...extra };
};
const SAFE = (id: string, x: number, top: number, w = 360): PlatformDef => P(x, top, w, { id, y0: 820, y1: 980 });

const platforms: PlatformDef[] = [
  // Suelo del pozo: lo primero que consume la lava.
  { id: 'l4a_floor', x: 15300, w: 1850, y0: 780, y1: 1015, top: 0, material: 'obsidian' },
  // ---- Tramo 1 · PRIMER TEMBLOR: zigzag sencillo para aprender el ritmo.
  P(16150, 75), P(16400, 150), P(16650, 225), P(16900, 300), P(16650, 375), P(16400, 450), P(16150, 525), P(15900, 600), P(15650, 675),
  SAFE('l4a_safe1', 15600, 750),
  // ---- Tramo 2 · ESTRUCTURAS EN MOVIMIENTO: ascensores (dz) y lanzaderas (dx).
  P(15950, 825, 200, { motion: { dz: 55, period: 3400 } }), P(16220, 900), P(16500, 975, 200, { motion: { dx: 100, period: 4200 } }), P(16780, 1050),
  P(17000, 1125, 180, { motion: { dz: 50, period: 3000, phase: 900 } }), P(16760, 1200), P(16500, 1275), P(16220, 1350, 200, { motion: { dx: 110, period: 3800 } }),
  P(15950, 1425), P(15700, 1500),
  SAFE('l4a_safe2', 15600, 1575),
  // ---- Tramo 3 · PUENTES Y MECANISMOS: zona segura (la lava espera) y un mecanismo rápido sin pausa.
  P(16000, 1575, 440, { id: 'l4a_bridge1', hidden: true, rise: 60 }),
  P(16350, 1650), P(16600, 1725), P(16850, 1800, 240, { id: 'l4a_lever2_deck' }),
  P(16505, 1800, 450, { id: 'l4a_bridge2', hidden: true, rise: 60 }),
  P(16150, 1875), P(15900, 1950, 180, { crumble: 650, respawn: 2500 }), P(15650, 2025, 180, { crumble: 650, respawn: 2500 }),
  SAFE('l4a_safe3', 15800, 2100, 340),
  // ---- Tramo 4 · ERUPCIONES Y CRIATURAS.
  P(16080, 2175), P(16350, 2250, 260, { id: 'l4a_nest1' }), P(16620, 2325), P(16880, 2400, 200), P(16640, 2475), P(16380, 2550, 260, { id: 'l4a_nest2' }),
  P(16120, 2625), P(15860, 2700), P(15620, 2775),
  SAFE('l4a_safe4', 15700, 2850),
  // ---- Tramo 5 · CADENAS QUE CEDEN: losas colgadas que se hunden mientras se pisan (no detenerse).
  // Regla: escalón + hundimiento máximo ≤ 88 px (alcance del personaje más torpe): dudar cuesta altura, nunca deja atrapado.
  ...[15980, 16240, 16500, 16760, 17000, 16760, 16500, 16240, 15980, 15720, 15980, 16240, 16500, 16240, 15980, 15720].map((x, i) =>
    P(x, 2890 + i * 40, 200, { sink: 30 + (i % 3) * 6, sinkMax: 45 })),
  P(15980, 3530), P(15740, 3605),
  SAFE('l4a_safe5', 15620, 3675),
  // ---- Tramo 6 · EL CONTRAPESO: zona segura con dos palancas EN ORDEN que liberan un ascensor de cadenas.
  P(15955, 3735, 200, { id: 'l4a_lift', hidden: true, rise: 0, motion: { dz: 60, period: 5200 } }),
  P(16230, 3860), P(16500, 3935, 260, { id: 'l4a_nest3' }), P(16770, 4010), P(17000, 4085, 180), P(16760, 4160), P(16500, 4235, 260, { id: 'l4a_nest4' }),
  P(16230, 4310), P(15960, 4385), SAFE('l4a_safe6', 15700, 4460),
  // ---- Tramo 7 · CARRERA FINAL: losas que se desmoronan bajo los pies hasta la salida.
  P(15980, 4510, 200, { crumble: 520 }), P(16250, 4560, 200, { crumble: 520 }), P(16520, 4610, 200, { crumble: 520 }), P(16790, 4660, 200, { crumble: 520 }),
  { ...P(16990, 4735, 300, { id: 'l4a_exit', y0: 820, y1: 980 }), rail: 'right' },
];

const LAVA_ASCENT: CampaignSection = {
  level: 4, id: 'l4_lava_ascent', name: 'INFIERNO · GRAN ESCAPE DE LAVA', x0: 15300, x1: 17150,
  platforms,
  pits: [{ id: 'l4a_lava', x0: 15250, x1: 17200, y0: 760, y1: 1030, kind: 'lava', damage: 28, off: true }],
  mechanisms: [
    { id: 'l4a_lever1', kind: 'lever', x: 15500, y: 900, on: 'l4a_safe2', label: 'MECANISMO DEL PUENTE' },
    { id: 'l4a_lever2', kind: 'lever', x: 16900, y: 900, on: 'l4a_lever2_deck', label: 'PUENTE DE EMERGENCIA' },
    { id: 'l4a_cw1', kind: 'lever', x: 15480, y: 870, on: 'l4a_safe5', label: 'CONTRAPESO I' },
    { id: 'l4a_cw2', kind: 'lever', x: 15700, y: 930, on: 'l4a_safe5', label: 'CONTRAPESO II' },
  ],
  puzzles: [
    { id: 'l4a_bridge1', needs: ['l4a_lever1'], effects: [{ platform: 'l4a_bridge1' }, { sfx: 'chainPull' }, { banner: 'EL PUENTE DESCIENDE' }] },
    { id: 'l4a_bridge2', needs: ['l4a_lever2'], effects: [{ platform: 'l4a_bridge2' }, { sfx: 'chainPull' }] },
    // Orden obligatorio (placa I → II); fuera de orden todo vuelve a cero con aviso: nunca se bloquea.
    { id: 'l4a_counterweight', needs: ['l4a_cw1', 'l4a_cw2'], ordered: true, hint: { art: 'hint_counterweight', x: 15600, y: 840, lamps: [[58, 46], [118, 46]] },
      effects: [{ platform: 'l4a_lift' }, { sfx: 'chainPull' }, { shake: 1 }, { banner: 'EL CONTRAPESO CAE · EL ASCENSOR SUBE' }] },
  ],
  cameraZones: [{ id: 'l4a_cam', off: true, x0: 15150, x1: 17300, minScrollY: -4600, lead: 360 }],
  lavaAscents: [{
    id: 'l4_lava_ascent', x0: 15300, x1: 17150, camX: 15300, trigger: 15700, exit: 'l4a_exit', exitX: 16200,
    cameraZone: 'l4a_cam', pit: 'l4a_lava', startLava: -260, platforms: ids,
    stages: [
      { id: 's1', label: 'PRIMER TEMBLOR', restart: 'l4a_floor', speed: 24 },
      { id: 's2', label: 'ESTRUCTURAS EN MOVIMIENTO', restart: 'l4a_safe1', speed: 28 },
      { id: 's3', label: 'PUENTES Y MECANISMOS', restart: 'l4a_safe2', speed: 30, holdUntil: { puzzle: 'l4a_bridge1', under: 'l4a_safe2' } },
      { id: 's4', label: 'ERUPCIONES Y CRIATURAS', restart: 'l4a_safe3', speed: 22,
        spawns: [{ kind: 'emberling', on: 'l4a_nest1', delay: 400 }, { kind: 'ashpriest', on: 'l4a_nest2', delay: 1500 }, { kind: 'emberling', on: 'l4a_safe4', delay: 5000 }],
        eruptions: [{ x: 16480, period: 3600 }, { x: 16000, period: 3800, phase: 2200 }] },
      { id: 's5', label: 'CADENAS QUE CEDEN', restart: 'l4a_safe4', speed: 30, eruptions: [{ x: 16370, period: 3800 }] },
      { id: 's6', label: 'EL CONTRAPESO', restart: 'l4a_safe5', speed: 32, holdUntil: { puzzle: 'l4a_counterweight', under: 'l4a_safe5' },
        spawns: [{ kind: 'emberling', on: 'l4a_nest3', delay: 500 }, { kind: 'ashpriest', on: 'l4a_nest4', delay: 900 }],
        eruptions: [{ x: 16640, period: 3300 }, { x: 16100, period: 3500, phase: 1600 }] },
      { id: 's7', label: 'CARRERA FINAL', restart: 'l4a_safe6', speed: 46 },
    ],
  }],
};

/** §43 · Prisión de los condenados: tres palancas en orden izan jaulas colgantes que forman la escalera a una celda. */
const PRISON: CampaignSection = {
  level: 4, id: 'l4_prison', name: 'PRISIÓN DE LOS CONDENADOS · CADENAS', x0: 7200, x1: 8350,
  platforms: [
    { id: 'l4p_cage1', x: 7660, w: 120, y0: 790, y1: 870, top: 10, material: 'iron', floating: true, thick: 40 },
    { id: 'l4p_cage2', x: 7790, w: 120, y0: 790, y1: 870, top: 10, material: 'iron', floating: true, thick: 40 },
    { id: 'l4p_cage3', x: 7920, w: 120, y0: 790, y1: 870, top: 10, material: 'iron', floating: true, thick: 40 },
    { id: 'l4p_cell', x: 8150, w: 150, y0: 790, y1: 870, top: 300, material: 'obsidian', floating: true, thick: 50, rail: 'right' },
  ],
  mechanisms: [
    { id: 'l4p_l1', kind: 'lever', x: 7260, y: 815, label: 'CADENA I' },
    { id: 'l4p_l2', kind: 'lever', x: 7340, y: 870, label: 'CADENA II' },
    { id: 'l4p_l3', kind: 'lever', x: 7440, y: 930, label: 'CADENA III' },
    { id: 'l4p_door', kind: 'wall', x: 8230, y: 830, on: 'l4p_cell', positions: 3, label: 'LA CELDA SE ABRE' },
  ],
  puzzles: [
    { id: 'l4p_chains', needs: ['l4p_l1', 'l4p_l2', 'l4p_l3'], ordered: true, hint: { art: 'hint_counterweight', x: 7340, y: 780, lamps: [[58, 46], [118, 46], [178, 46]] },
      effects: [{ move: 'l4p_cage1', dtop: 65 }, { move: 'l4p_cage2', dtop: 140 }, { move: 'l4p_cage3', dtop: 215 }, { sfx: 'chainPull' }, { banner: 'LAS JAULAS SUBEN' }] },
    { id: 'l4p_cell_open', needs: ['l4p_door'], effects: [{ reward: { shards: 260, pickup: 'hp_large', x: 8230, y: 930 } }] },
  ],
};

/** §47 · Forja infernal: dos válvulas desvían el magma y enfrían un puente de basalto hacia el depósito del herrero. */
const FORGE: CampaignSection = {
  level: 4, id: 'l4_forge', name: 'FORJA INFERNAL · DESVÍO DE LAVA', x0: 21250, x1: 22200,
  pits: [{ id: 'l4f_lava', x0: 21550, x1: 22050, y0: 760, y1: 865, kind: 'lava', damage: 14 }],
  platforms: [
    { id: 'l4f_bridge', x: 21540, w: 520, y0: 770, y1: 860, top: 0, material: 'obsidian', hidden: true, rise: 50 },
    { id: 'l4f_stash', x: 22060, w: 140, y0: 770, y1: 860, top: 70, material: 'obsidian', rail: 'right' },
  ],
  mechanisms: [
    { id: 'l4f_v1', kind: 'valve', x: 21290, y: 880, label: 'DESVÍO I' },
    { id: 'l4f_v2', kind: 'valve', x: 21390, y: 960, label: 'DESVÍO II' },
    { id: 'l4f_anvil', kind: 'rune', x: 22130, y: 810, on: 'l4f_stash', positions: 2, target: 1, label: 'YUNQUE DEL HERRERO' },
  ],
  puzzles: [
    { id: 'l4f_cool', needs: ['l4f_v1', 'l4f_v2'], hint: { art: 'hint_plate', x: 21330, y: 775, lamps: [[90, 46], [170, 46]] },
      effects: [{ platform: 'l4f_bridge' }, { sfx: 'steam' }, { banner: 'EL MAGMA SE ENFRÍA' }] },
    { id: 'l4f_reward', needs: ['l4f_anvil'], effects: [{ reward: { shards: 240, pickup: 'en_large', x: 22130, y: 930 } }] },
  ],
};

/** §44 · La Bestia de las Cadenas: en la Ciudad de los Caídos rompe sus grilletes. Arena entre D1 y D2. */
const CHAIN_BEAST: CampaignSection = {
  level: 4, id: 'l4_chain_beast', name: 'CIUDAD DE LOS CAÍDOS · LA BESTIA', x0: 10000, x1: 11920,
  beasts: [{ id: 'l4_beast', kind: 'infernal', camX: 10000, trigger: 10700, hp: 850, reward: { shards: 350, pickup: 'hp_large' } }],
};

export const LEVEL4_CAMPAIGN: CampaignSection[] = [LAVA_ASCENT, PRISON, FORGE, CHAIN_BEAST];
