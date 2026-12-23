import type { CampaignSection, PlatformDef } from '../types';
import { buildAscent } from './ascent';

// NIVEL 5 · VACÍO ETERNO — secciones de campaña.

/** §57 · Ruinas suspendidas: tres runas recolocan fragmentos flotantes hasta formar una escalera (gravedad localizada). */
const RUINS: CampaignSection = {
  level: 5, id: 'l5_ruins', name: 'RUINAS SUSPENDIDAS · GRAVEDAD', x0: 6700, x1: 8050,
  platforms: [
    { id: 'l5r_f1', x: 7310, w: 130, y0: 800, y1: 880, top: 260, material: 'void', floating: true, thick: 40 },
    { id: 'l5r_f2', x: 7450, w: 130, y0: 800, y1: 880, top: 330, material: 'void', floating: true, thick: 40 },
    { id: 'l5r_f3', x: 7590, w: 130, y0: 800, y1: 880, top: 400, material: 'void', floating: true, thick: 40 },
    { id: 'l5r_ledge', x: 7850, w: 150, y0: 800, y1: 880, top: 300, material: 'void', floating: true, thick: 50, rail: 'right' },
  ],
  mechanisms: [
    { id: 'l5r_r1', kind: 'rune', x: 6720, y: 820, positions: 3, target: 2 },
    { id: 'l5r_r2', kind: 'rune', x: 6860, y: 880, positions: 3, target: 1 },
    { id: 'l5r_r3', kind: 'rune', x: 7000, y: 950, positions: 3, target: 2 },
    { id: 'l5r_core', kind: 'crystal', x: 7930, y: 840, on: 'l5r_ledge', positions: 2, target: 1, label: 'NÚCLEO GRAVITATORIO' },
  ],
  puzzles: [
    { id: 'l5r_gravity', needs: ['l5r_r1', 'l5r_r2', 'l5r_r3'], hint: { art: 'hint_plate', x: 6800, y: 775, lamps: [[58, 46], [130, 46], [202, 46]], targets: true },
      effects: [{ move: 'l5r_f1', dtop: -185 }, { move: 'l5r_f2', dtop: -180 }, { move: 'l5r_f3', dtop: -175 }, { sfx: 'voidChime' }, { banner: 'LA GRAVEDAD SE INCLINA' }] },
    { id: 'l5r_reward', needs: ['l5r_core'], effects: [{ reward: { shards: 260, pickup: 'en_large', x: 7930, y: 930 } }] },
  ],
};

/** §58 · Mar de espejos: tres espejos deben orientarse como muestra su reflejo en la losa; revelan el camino oculto. */
const MIRRORS: CampaignSection = {
  level: 5, id: 'l5_mirrors', name: 'MAR DE ESPEJOS · REFLEJOS', x0: 9950, x1: 10900,
  platforms: [
    { id: 'l5m_p1', x: 10440, w: 130, y0: 800, y1: 880, top: 75, material: 'void', floating: true, thick: 40, hidden: true, rise: 60 },
    { id: 'l5m_p2', x: 10580, w: 130, y0: 800, y1: 880, top: 150, material: 'void', floating: true, thick: 40, hidden: true, rise: 60 },
    { id: 'l5m_p3', x: 10720, w: 150, y0: 800, y1: 880, top: 225, material: 'void', floating: true, thick: 40, hidden: true, rise: 60, rail: 'right' },
  ],
  mechanisms: [
    { id: 'l5m_m1', kind: 'mirror', x: 10050, y: 830, positions: 4, target: 2 },
    { id: 'l5m_m2', kind: 'mirror', x: 10170, y: 830, positions: 4, target: 1 },
    { id: 'l5m_m3', kind: 'mirror', x: 10290, y: 830, positions: 4, target: 3 },
    { id: 'l5m_shard', kind: 'rune', x: 10790, y: 840, on: 'l5m_p3', positions: 2, target: 1, label: 'FRAGMENTO REFLEJADO' },
  ],
  puzzles: [
    { id: 'l5m_align', needs: ['l5m_m1', 'l5m_m2', 'l5m_m3'], hint: { art: 'hint_plate', x: 10000, y: 770, lamps: [[58, 46], [130, 46], [202, 46]], targets: true },
      effects: [{ platform: 'l5m_p1' }, { platform: 'l5m_p2' }, { platform: 'l5m_p3' }, { sfx: 'mirrorStep' }, { banner: 'EL REFLEJO REVELA UN CAMINO' }] },
    { id: 'l5m_reward', needs: ['l5m_shard'], effects: [{ reward: { shards: 280, pickup: 'hp_large', x: 10790, y: 930 } }] },
  ],
};

/** §59 · Tormenta temporal: losas congeladas en el tiempo que aparecen y desaparecen con aviso; al final, botín. */
const TIME_STORM: CampaignSection = {
  level: 5, id: 'l5_time', name: 'TORMENTA TEMPORAL · VENTANAS', x0: 11700, x1: 12320,
  pits: [{ id: 'l5t_void', x0: 11780, x1: 12200, y0: 760, y1: 1030, kind: 'void', damage: 12 }],
  platforms: [
    ...[0, 1, 2].map((i): PlatformDef => ({ id: `l5t_w${i}`, x: 11790 + i * 140, w: 130, y0: 770, y1: 1018, top: 0, material: 'void', blink: { on: 2200, off: 1300, phase: i * 700 } })),
  ],
  mechanisms: [{ id: 'l5t_hourglass', kind: 'crystal', x: 12245, y: 840, positions: 2, target: 1, label: 'RELOJ DETENIDO' }],
  puzzles: [{ id: 'l5t_reward', needs: ['l5t_hourglass'], effects: [{ reward: { shards: 240, pickup: 'en_large', x: 12245, y: 930 } }] }],
};

/** §61 · El camino que desaparece: la realidad se desintegra bajo los pies (escape vertical en el vacío). */
const VANISH = buildAscent({ prefix: 'l5v', x0: 17000, x1: 18850, camX: 17000, trigger: 17350, exitX: 18300, material: 'void', theme: 'void',
  intro: '¡EL CAMINO SE DESINTEGRA! · NO MIRES ATRÁS',
  stages: [
    { id: 'v1', label: 'FRACTURA DEL CAMINO', speed: 26, steps: 7 },
    { id: 'v2', label: 'VENTANAS DE TIEMPO', speed: 26, steps: 7, kind: 'blink' },
    { id: 'v3', label: 'ECOS QUE CEDEN', speed: 28, steps: 7, kind: 'sink', spawns: [{ kind: 'echo', on: 'l5v_safe2', delay: 800 }] },
    { id: 'v4', label: 'ÚLTIMO PASO', speed: 34, steps: 7, kind: 'crumble' },
  ] });
const VANISHING_PATH: CampaignSection = {
  level: 5, id: 'l5_vanishing', name: 'EL CAMINO QUE DESAPARECE', x0: 17000, x1: 18850,
  platforms: VANISH.platforms, pits: [VANISH.pit], cameraZones: [VANISH.zone], lavaAscents: [VANISH.ascent],
};

/** §60 · El Leviatán Dimensional: tras el Ascendido, algo nada entre los mundos. Arena entre E2 y F1. */
const VOID_LEVIATHAN: CampaignSection = {
  level: 5, id: 'l5_leviathan', name: 'SANTUARIO IMPOSIBLE · EL LEVIATÁN', x0: 14800, x1: 16720,
  beasts: [{ id: 'l5_beast', kind: 'leviathan', camX: 14800, trigger: 15500, hp: 900, reward: { shards: 380, pickup: 'en_large' } }],
};

export const LEVEL5_CAMPAIGN: CampaignSection[] = [RUINS, MIRRORS, TIME_STORM, VANISHING_PATH, VOID_LEVIATHAN];
