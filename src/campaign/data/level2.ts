import type { CampaignSection, PlatformDef } from '../types';

// =====================================================================
//  NIVEL 2 · TIERRAS DE LA TORMENTA — §21 LAGO CONGELADO (x 12 250–13 150,
//  entre el Paso Estrecho y el Santuario Arruinado).
//  Hielo GRUESO (más oscuro) = ruta segura; hielo FINO = se agrieta con
//  aterrizajes fuertes y con el peso de los pesados, se fractura y se hunde si
//  te quedas encima; se recongela a los 9 s (nunca bloquea el paso).
//  La columna en ruinas que ya había queda sobre una isla de hielo grueso.
// =====================================================================

const X0 = 12250, W = 150, ROWS: [number, number][] = [[780, 862], [862, 944], [944, 1026]];
/** Mosaico por filas (fondo → frente): T = grueso, t = fino, . = agua abierta. */
const MAP = ['ttTTt.', 'Tt.ttT', 't.tTTt'];
const tiles: PlatformDef[] = [];
MAP.forEach((row, r) => [...row].forEach((c, i) => {
  if (c === '.') return;
  tiles.push({ id: `l2i_${r}${i}`, x: X0 + i * W, w: W, y0: ROWS[r][0], y1: ROWS[r][1], top: 0, material: 'ice',
    ice: c === 'T' ? { hp: 99, thick: true } : { hp: 3, refreeze: 9000 } });
}));

const FROZEN_LAKE: CampaignSection = {
  level: 2, id: 'l2_frozen_lake', name: 'TIERRAS DE LA TORMENTA · LAGO CONGELADO', x0: X0, x1: X0 + MAP[0].length * W,
  pits: [{ id: 'l2i_water', x0: X0, x1: X0 + MAP[0].length * W, y0: 760, y1: 1030, kind: 'water', damage: 8, flow: 20 }],
  platforms: tiles,
  // Criaturas que emergen del agua al cruzar la mitad: un sabueso (ágil) y un carcelero glacial (pesado: su peso agrieta el hielo).
  ambushes: [{ id: 'l2i_ambush', x: X0 + 360, spawns: [
    { kind: 'nordHound', x: X0 + 3 * W + 75, y: 985, entry: 'rise' },
    { kind: 'glacialJailer', x: X0 + 5 * W + 75, y: 903, entry: 'rise' },
  ] }],
};

/** §22 · Caverna glacial: tres cristales de energía; la losa muestra el color (posición) de cada uno. */
const CRYSTAL_CAVE: CampaignSection = {
  level: 2, id: 'l2_crystal_cave', name: 'CAVERNA GLACIAL · CRISTALES', x0: 10350, x1: 11450,
  platforms: [
    { id: 'l2c_step1', x: 11150, w: 130, y0: 780, y1: 860, top: 70, material: 'ice', hidden: true, rise: 70 },
    { id: 'l2c_step2', x: 11280, w: 150, y0: 780, y1: 860, top: 140, material: 'ice', hidden: true, rise: 140, rail: 'right' },
  ],
  mechanisms: [
    { id: 'l2c_cr1', kind: 'crystal', x: 10760, y: 810, positions: 4, target: 1 },
    { id: 'l2c_cr2', kind: 'crystal', x: 10870, y: 810, positions: 4, target: 2 },
    { id: 'l2c_cr3', kind: 'crystal', x: 10980, y: 810, positions: 4, target: 3 },
  ],
  puzzles: [{ id: 'l2c_energy', needs: ['l2c_cr1', 'l2c_cr2', 'l2c_cr3'], hint: { art: 'hint_plate', x: 10480, y: 790, lamps: [[58, 46], [130, 46], [202, 46]], targets: true },
    effects: [{ platform: 'l2c_step1' }, { platform: 'l2c_step2' }, { sfx: 'electricCharge' }, { banner: 'LOS CRISTALES RESUENAN' }, { reward: { shards: 200, pickup: 'en_large', x: 11350, y: 900 } }] }],
};

/** §26 · Santuario del Trueno: tres conductores de energía en orden (I → II → III); fuera de orden se reinician. */
const THUNDER_SHRINE: CampaignSection = {
  level: 2, id: 'l2_thunder_shrine', name: 'SANTUARIO DEL TRUENO · ENERGÍA', x0: 13900, x1: 14760,
  mechanisms: [
    { id: 'l2t_c1', kind: 'crystal', x: 14380, y: 800, positions: 2, target: 1, label: 'CONDUCTOR I' },
    { id: 'l2t_c2', kind: 'crystal', x: 14530, y: 800, positions: 2, target: 1, label: 'CONDUCTOR II' },
    { id: 'l2t_c3', kind: 'crystal', x: 14680, y: 800, positions: 2, target: 1, label: 'CONDUCTOR III' },
  ],
  puzzles: [{ id: 'l2t_flow', needs: ['l2t_c1', 'l2t_c2', 'l2t_c3'], ordered: true, hint: { art: 'hint_plate', x: 14070, y: 790, lamps: [[58, 46], [130, 46], [202, 46]] },
    effects: [{ shake: 2 }, { sfx: 'distantThunder' }, { banner: 'EL SANTUARIO DESPIERTA' }, { reward: { shards: 220, pickup: 'hp_large', x: 14530, y: 900 } }] }],
};

/**
 * §24 · LA AVALANCHA: tras el santuario, la ladera de los Altos de la Tempestad se desprende. Tres tramos de carrera con
 * grietas de hielo y bloques que caen (su sombra avisa); los dos combates de los Altos (F1, F2) son los refugios donde
 * la nieve se estrella contra las rocas. Duración objetivo 2–4 min (la mayor parte, peleando bajo la amenaza).
 */
const AVALANCHE: CampaignSection = {
  level: 2, id: 'l2_avalanche', name: 'ALTOS DE LA TEMPESTAD · AVALANCHA', x0: 15600, x1: 19900,
  pits: [
    { id: 'l2v_crev1', x0: 15760, x1: 15910, y0: 760, y1: 1030, kind: 'crevasse', damage: 12 },
    { id: 'l2v_crev2', x0: 16250, x1: 16390, y0: 760, y1: 1030, kind: 'crevasse', damage: 12 },
  ],
  avalanches: [{ id: 'l2v_run', x0: 15600, x1: 19900, trigger: 15650, boulderEvery: 2000,
    intro: '¡LA MONTAÑA SE DESPRENDE! · ¡CORRE!',
    stages: [
      { id: 'a1', label: 'LADERA QUEBRADA', from: 15650, speed: 300 },
      { id: 'a2', label: 'ENTRE LAS ROCAS', from: 17400, speed: 330 },
      { id: 'a3', label: 'EL ÚLTIMO TRAMO', from: 18700, speed: 360 },
    ] }],
};

/** §22 · La Bestia del Glaciar: al salir del bosque, el hielo camina. Arena fija entre C2 y D1. */
const GLACIAL_BEAST: CampaignSection = {
  level: 2, id: 'l2_glacial_beast', name: 'LINDE DEL GLACIAR · LA BESTIA', x0: 8800, x1: 10720,
  beasts: [{ id: 'l2_beast', kind: 'glacial', camX: 8800, trigger: 9500, hp: 900, reward: { shards: 300, pickup: 'hp_large' } }],
};

export const LEVEL2_CAMPAIGN: CampaignSection[] = [FROZEN_LAKE, CRYSTAL_CAVE, THUNDER_SHRINE, AVALANCHE, GLACIAL_BEAST];
