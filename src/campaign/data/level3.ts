import type { CampaignSection } from '../types';

// NIVEL 3 · OLIMPO CAÍDO — secciones de campaña (el vuelo extendido vive en world/DragonFlight + flightCourse).

/** §31 · Jardines celestiales: dos válvulas devuelven el agua a la fuente del templo. */
const GARDENS: CampaignSection = {
  level: 3, id: 'l3_gardens', name: 'JARDINES CELESTIALES · FUENTE', x0: 10300, x1: 10900,
  mechanisms: [
    { id: 'l3g_v1', kind: 'valve', x: 10400, y: 805, label: 'CAUCE DEL ESTE' },
    { id: 'l3g_v2', kind: 'valve', x: 10800, y: 805, label: 'CAUCE DEL OESTE' },
  ],
  puzzles: [{ id: 'l3g_fountain', needs: ['l3g_v1', 'l3g_v2'], hint: { art: 'hint_plate', x: 10600, y: 790, lamps: [[90, 46], [170, 46]] },
    effects: [{ sfx: 'steam' }, { banner: 'LA FUENTE VUELVE A MANAR' }, { reward: { shards: 160, pickup: 'hp_medium', x: 10600, y: 900 } }] }],
};

/** §32 · Salón de los Héroes: tres estatuas giratorias deben mirar como indica el relieve; abren la escalera al balcón. */
const HEROES_HALL: CampaignSection = {
  level: 3, id: 'l3_heroes_hall', name: 'SALÓN DE LOS HÉROES · ESTATUAS', x0: 12700, x1: 13900,
  platforms: [
    { id: 'l3h_s1', x: 13500, w: 110, y0: 780, y1: 860, top: 75, material: 'marble', hidden: true, rise: 75 },
    { id: 'l3h_s2', x: 13610, w: 110, y0: 780, y1: 860, top: 150, material: 'marble', hidden: true, rise: 150 },
    { id: 'l3h_balcony', x: 13720, w: 120, y0: 780, y1: 860, top: 225, material: 'marble', hidden: true, rise: 225, rail: 'right' },
  ],
  mechanisms: [
    { id: 'l3h_st1', kind: 'statue', x: 13000, y: 820, positions: 4, target: 1 },
    { id: 'l3h_st2', kind: 'statue', x: 13130, y: 820, positions: 4, target: 3 },
    { id: 'l3h_st3', kind: 'statue', x: 13420, y: 820, positions: 4, target: 2 },
    { id: 'l3h_relic', kind: 'rune', x: 13780, y: 820, on: 'l3h_balcony', positions: 2, target: 1, label: 'RELIQUIA DEL HÉROE' },
  ],
  puzzles: [
    { id: 'l3h_align', needs: ['l3h_st1', 'l3h_st2', 'l3h_st3'], hint: { art: 'hint_plate', x: 12840, y: 790, lamps: [[58, 46], [130, 46], [202, 46]], targets: true },
      effects: [{ shake: 2 }, { sfx: 'templeRumble' }, { banner: 'LOS HÉROES SEÑALAN EL CAMINO' }, { platform: 'l3h_s1' }, { platform: 'l3h_s2' }, { platform: 'l3h_balcony' }] },
    { id: 'l3h_reward', needs: ['l3h_relic'], effects: [{ reward: { shards: 300, pickup: 'hp_large', x: 13780, y: 920 } }] },
  ],
};

export const LEVEL3_CAMPAIGN: CampaignSection[] = [GARDENS, HEROES_HALL];
