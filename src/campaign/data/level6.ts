import type { CampaignSection, MechanismDef } from '../types';
import { buildAscent } from './ascent';

// NIVEL 6 · EL ORIGEN ROTO — secciones de campaña.

/** §69 · Acertijo del Origen: cinco monolitos, uno por mundo recorrido; cada glifo debe mostrar SU mundo (la losa lo indica). */
const ORIGIN_PUZZLE: CampaignSection = {
  level: 6, id: 'l6_origin_puzzle', name: 'ACERTIJO DEL ORIGEN · CINCO MUNDOS', x0: 2650, x1: 4100,
  platforms: [{ id: 'l6o_gate', x: 3810, w: 160, y0: 790, y1: 870, top: 150, material: 'void', floating: true, thick: 50, hidden: true, rise: 90, rail: 'right' },
    { id: 'l6o_step', x: 3680, w: 120, y0: 790, y1: 870, top: 75, material: 'void', floating: true, thick: 40, hidden: true, rise: 60 }],
  mechanisms: [
    ...[0, 1, 2, 3, 4].map((i): MechanismDef => ({ id: `l6o_r${i}`, kind: 'rune', x: 3100 + i * 95, y: 840 + (i % 2) * 60, positions: 5, target: i, start: (i + 2) % 5 })),
    { id: 'l6o_core', kind: 'crystal', x: 3890, y: 830, on: 'l6o_gate', positions: 2, target: 1, start: 0 },
  ],
  puzzles: [
    { id: 'l6o_worlds', needs: ['l6o_r0', 'l6o_r1', 'l6o_r2', 'l6o_r3', 'l6o_r4'], hint: { art: 'hint_plate', x: 2830, y: 790, lamps: [[30, 46], [80, 46], [130, 46], [180, 46], [230, 46]], targets: true },
      effects: [{ shake: 3 }, { sfx: 'riftPulse' }, { banner: 'LOS CINCO MUNDOS RESUENAN' }, { platform: 'l6o_step' }, { platform: 'l6o_gate' }] },
    { id: 'l6o_reward', needs: ['l6o_core'], effects: [{ reward: { shards: 400, pickup: 'hp_large', x: 3890, y: 930 } }] },
  ],
};

/** §71 · El colapso final: todo se desintegra hacia el último umbral (escape vertical en el vacío). */
const COLLAPSE = buildAscent({ prefix: 'l6c', x0: 7300, x1: 9150, camX: 7300, trigger: 7500, exitX: 8100, material: 'void', theme: 'void',
  intro: '¡EL ORIGEN SE ROMPE! · SUBE HACIA EL ÚLTIMO UMBRAL',
  stages: [
    { id: 'c1', label: 'MUNDOS QUE SE DESPRENDEN', speed: 28, steps: 7, kind: 'moving' },
    { id: 'c2', label: 'GRAVEDAD ROTA', speed: 28, steps: 7, kind: 'blink' },
    { id: 'c3', label: 'ECOS DE LOS CAÍDOS', speed: 30, steps: 7, kind: 'sink', spawns: [{ kind: 'riftEcho', on: 'l6c_safe2', delay: 900 }] },
    { id: 'c4', label: 'EL ÚLTIMO UMBRAL', speed: 36, steps: 7, kind: 'crumble' },
  ] });
const FINAL_COLLAPSE: CampaignSection = {
  level: 6, id: 'l6_collapse', name: 'EL COLAPSO FINAL', x0: 7300, x1: 9150,
  platforms: COLLAPSE.platforms, pits: [COLLAPSE.pit], cameraZones: [COLLAPSE.zone], lavaAscents: [COLLAPSE.ascent],
};

/** §70 · La Manifestación Colosal: el Origen toma forma detrás de la arena (entre B1 y B2). */
const COLOSSUS: CampaignSection = {
  level: 6, id: 'l6_colossus', name: 'CAMINO ROTO · LA MANIFESTACIÓN', x0: 4700, x1: 6620,
  beasts: [{ id: 'l6_beast', kind: 'colossus', camX: 4700, trigger: 5400, hp: 1100, reward: { shards: 450, pickup: 'hp_large' } }],
};

export const LEVEL6_CAMPAIGN: CampaignSection[] = [ORIGIN_PUZZLE, COLOSSUS, FINAL_COLLAPSE];
