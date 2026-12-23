import type { CampaignSection } from '../types';

// =====================================================================
//  NIVEL 1 · CALLE DE CENIZA — secciones de campaña.
//  Medidas de salto (config): Kiba sube ~165 px y avanza ~304 px; el más
//  pesado sube ~113 px y avanza ~232 px. Regla de diseño: escalones ≤ 75 px,
//  huecos saltables ≤ 150 px; el canal (520 px) NO se puede saltar.
// =====================================================================

/** §11 · Acertijo de las compuertas (alcantarillado inundado). */
const SEWER_SLUICE: CampaignSection = {
  level: 1, id: 'l1_sewer_sluice', name: 'ALCANTARILLADO · COMPUERTAS', x0: 11900, x1: 13400,
  // Escalones de mantenimiento junto a la pared del fondo: enseñan las plataformas antes del acertijo.
  platforms: [
    { id: 'l1_step1', x: 12360, w: 110, y0: 780, y1: 872, top: 70, material: 'concrete' },
    { id: 'l1_step2', x: 12470, w: 110, y0: 780, y1: 872, top: 140, material: 'concrete' },
    { id: 'l1_ledge', x: 12580, w: 120, y0: 780, y1: 872, top: 210, material: 'iron', rail: 'right' }, // nicho sin salida: se baja por los escalones
    // Pasarela de servicio: emerge del canal vaciado (ocupa solo parte de la profundidad: hay que ir por ella).
    { id: 'l1_walkway', x: 12850, w: 540, y0: 850, y1: 962, top: 0, material: 'iron', floating: true, thick: 30, hidden: true, rise: 130 },
  ],
  pits: [{ id: 'l1_channel', x0: 12860, x1: 13380, y0: 760, y1: 1030, kind: 'water', damage: 8, flow: 150 }],
  gates: [{ id: 'l1_sluice', x: 13120, y: 772, start: 'open' }],
  mechanisms: [
    { id: 'l1_valve_a', kind: 'valve', x: 12180, y: 832, label: 'VÁLVULA ESTE' },
    { id: 'l1_valve_b', kind: 'valve', x: 12640, y: 826, on: 'l1_ledge', label: 'VÁLVULA DE LA PASARELA' },
  ],
  puzzles: [{
    id: 'l1_sewer_sluice', needs: ['l1_valve_a', 'l1_valve_b'],
    hint: { art: 'hint_sluice', x: 12040, y: 792, lamps: [[58, 46], [118, 46]] },
    effects: [{ gate: 'l1_sluice', to: 'closed' }, { shake: 1 }, { drain: 'l1_channel' }, { platform: 'l1_walkway' }, { banner: 'COMPUERTA CERRADA · CANAL VACIADO' }],
  }],
};

/**
 * §13 · Ascensor industrial: entre la sala de generadores (E2) y la subida (F1). Tres tramos con luz y
 * amenazas distintas; los enemigos entran por los pisos que se cruzan (L/R) o caen desde arriba (T).
 * La carga de la cabina (barricada, barril, caja) son los destructibles que ya había en ese tramo.
 */
const FREIGHT_ELEVATOR: CampaignSection = {
  level: 1, id: 'l1_freight_elevator', name: 'PLANTA INDUSTRIAL · ASCENSOR DE CARGA', x0: 16050, x1: 17350,
  elevators: [{
    id: 'l1_elevator', x0: 16050, x1: 17350, camX: 15750, trigger: 16200, height: 2600, durationMs: 52000,
    floors: [700, 1500, 2300],
    stages: [
      { at: 0.06, tint: 0xd8dde6, label: 'SÓTANO -3', spawns: [
        { kind: 'demon', entry: 'drop', side: 'T' }, { kind: 'jailer', entry: 'drop', side: 'T', delay: 900 }] },
      { at: 0.27, tint: 0xd8dde6, spawns: [
        { kind: 'stalker', entry: 'leap', side: 'L' }, { kind: 'acolyte', entry: 'leap', side: 'R', delay: 700 }] },
      { at: 0.55, tint: 0xff7a62, label: 'ALERTA · CORTE DE ENERGÍA', spawns: [
        { kind: 'brute', entry: 'drop', side: 'T' }, { kind: 'demon', entry: 'leap', side: 'L', delay: 1200 }, { kind: 'demon', entry: 'leap', side: 'R', delay: 2000 }] },
      { at: 0.86, tint: 0xfff0d0, label: 'LUZ DE SUPERFICIE', spawns: [
        { kind: 'beast', entry: 'drop', side: 'T' }] },
    ],
  }],
};

/** §8 · Secreto del callejón: un tabique tapiado (grafiti con flecha) esconde cajas para trepar a una cornisa con botín. */
const ALLEY_SECRET: CampaignSection = {
  level: 1, id: 'l1_alley_secret', name: 'CALLEJÓN · SECRETO', x0: 7700, x1: 8350,
  platforms: [
    { id: 'l1_al_c1', x: 7900, w: 120, y0: 780, y1: 860, top: 70, material: 'wood', hidden: true, rise: 70 },
    { id: 'l1_al_c2', x: 8020, w: 120, y0: 780, y1: 860, top: 140, material: 'wood', hidden: true, rise: 140 },
    { id: 'l1_al_ledge', x: 8140, w: 150, y0: 780, y1: 860, top: 210, material: 'iron', hidden: true, rise: 210, rail: 'right' },
  ],
  mechanisms: [
    { id: 'l1_al_wall', kind: 'wall', x: 7800, y: 800, positions: 4, label: '¡EL TABIQUE CEDE!' },
    { id: 'l1_al_lever', kind: 'lever', x: 8215, y: 820, on: 'l1_al_ledge', label: 'ESCONDITE' },
  ],
  puzzles: [
    { id: 'l1_al_open', needs: ['l1_al_wall'], effects: [{ platform: 'l1_al_c1' }, { platform: 'l1_al_c2' }, { platform: 'l1_al_ledge' }, { reward: { pickup: 'hp_medium', x: 7800, y: 830 } }] },
    { id: 'l1_al_stash', needs: ['l1_al_lever'], effects: [{ reward: { shards: 150, pickup: 'pts_rare', x: 8200, y: 900 } }] },
  ],
};

/** §9 · Distrito comercial: enemigos que irrumpen por ventanas y un local con la persiana forzable. */
const COMMERCIAL: CampaignSection = {
  level: 1, id: 'l1_commercial', name: 'CALLE · DISTRITO COMERCIAL', x0: 4400, x1: 5200,
  mechanisms: [{ id: 'l1_shop_shutter', kind: 'wall', x: 4950, y: 795, positions: 3, label: 'PERSIANA FORZADA' }],
  puzzles: [{ id: 'l1_shop', needs: ['l1_shop_shutter'], effects: [{ reward: { shards: 80, pickup: 'hp_small', x: 4950, y: 840 } }] }],
  ambushes: [{ id: 'l1_windows', x: 4600, spawns: [{ kind: 'demon', x: 5050, y: 800, entry: 'smash' }, { kind: 'stalker', x: 4300, y: 820, entry: 'smash' }] }],
};

/** §11 (ampliación) · Al cruzar el canal vaciado, algo sale del agua residual. */
const SEWER_AMBUSH: CampaignSection = {
  level: 1, id: 'l1_sewer_ambush', name: 'ALCANTARILLADO · EMBOSCADA', x0: 13300, x1: 13500,
  ambushes: [{ id: 'l1_sewer_rise', x: 13300, spawns: [{ kind: 'demon', x: 13480, y: 960, entry: 'rise' }] }],
};

export const LEVEL1_CAMPAIGN: CampaignSection[] = [SEWER_SLUICE, FREIGHT_ELEVATOR, ALLEY_SECRET, COMMERCIAL, SEWER_AMBUSH];
