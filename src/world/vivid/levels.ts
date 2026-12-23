// =====================================================================
//  VIVIDEZ AMBIENTAL · composición por nivel (datos).
//
//  Bandas (de atrás a delante):
//   sky  · TileSprite fijo en pantalla que deriva (nubes, nebulosa, fracturas)
//   far  · siluetas lejanas con paralaje 0,1–0,35 (base en la línea del horizonte)
//   mid  · estructuras detrás de la banda de juego (paralaje 0,85–1; base y ≈ 768)
//   edge · atrezo pequeño en el borde trasero de la banda (profundidad = y)
//   fg   · primer plano suave SOLO arriba (cuelgan) — nunca tapa la banda de juego
//
//  Densidad: ritmo natural (onda lenta por x) × zonas limpias automáticas
//  (arenas de jefe/bestia/escapes) → zonas ricas, medias y de respiración.
// =====================================================================

import type { RealmLifeId } from './realmLife';

export type Anim = 'sway' | 'bob' | 'spin' | 'flicker' | 'pulse' | 'fire' | 'siren' | 'drift' | 'tornado' | 'army' | 'breathe';
/** Pieza hija pegada a otra (puente a su garganta, agujas al reloj, hojas al portón, agua a la cascada). dx/dy en px del lienzo del padre. */
export interface AttachDef { id: string; dx: number; dy: number; anim?: 'shutter' | 'swing' | 'clockLong' | 'clockShort' | 'gateL' | 'gateR' | 'flow' | 'orbit' | 'pupil'; w?: number; h?: number; speed?: number; depth?: number; alpha?: number; i?: number }
export interface StripDef {
  band: 'sky' | 'far' | 'mid' | 'edge' | 'fg' | 'flow';
  ids: string[];
  /** sky: y superior; far/mid/edge: y de la base (pies); fg: y superior. */
  y: number | [number, number];
  sf: number; depth: number; alpha?: number;
  /** Separación (px de la banda) entre piezas. */
  spacing: [number, number];
  scale?: [number, number];
  /** Etiqueta para eventos (objetivos de rayo, braseros, farolas…). */
  tag?: string;
  anim?: Anim;
  tint?: number;
  /** Probabilidad de hueco (deja respirar). */
  gap?: number;
  /** sky: velocidad de deriva (px/s). */
  drift?: number;
  /** Ignora las zonas limpias (fondo puro). */
  always?: boolean;
  flip?: boolean;
  /** Solo visible en este tramo de progreso del nivel (0–1, con fundido): el mundo evoluciona. */
  when?: [number, number];
  /** Capa que crece con el progreso (incendio, marchitamiento…): opacidad de 0 en `from` a 1 en `to`. */
  evolve?: { overlay: string; from: number; to: number; replace?: boolean };
  attach?: AttachDef[];
  /** Reacción al protagonista: guardián que despierta, ojos que siguen, persiana que se cierra al acercarse. */
  react?: 'guardian' | 'watch' | 'shutter';
  /** Banda que fluye (TileSprite horizontal, p. ej. ríos de lava): alto y velocidad propia. */
  h?: number; speed?: number;
}
export type EventKind = 'runners' | 'hunt' | 'flyers' | 'strike' | 'burst' | 'collapse' | 'pulse' | 'giant' | 'ripple' | 'fracture' | 'gust' | 'reassemble' | 'echoes' | 'chains'
  | 'heli' | 'explosion' | 'drag' | 'roofFight' | 'avalanche' | 'giantWalk' | 'rockfall' | 'templeCollapse' | 'statueShed' | 'armyClash' | 'archFall' | 'strain' | 'souls' | 'volcanoCrumble' | 'door' | 'walkers' | 'warp' | 'gods' | 'memory' | 'window' | 'collision' | 'reorder' | 'starsVanish' | 'realmLife' | 'realmScenery';
export interface VEventDef {
  kind: EventKind;
  firstAfter?: number;
  life?: RealmLifeId;
  /** Cada [min,max] ms (si el nivel está en pantalla). */
  every: [number, number];
  tag?: string;
  fx?: 'steam' | 'fire' | 'sparks' | 'lamp' | 'eruption' | 'fireColumn' | 'gold' | 'void' | 'energy' | 'lava' | 'smoke';
  tint?: number;
  /** Para strike: id del sustituto roto (por id original). */
  broken?: Record<string, string>;
  /** Overlay para pulse (por id original). */
  overlay?: Record<string, string>;
  count?: [number, number];
  /** La frecuencia crece con el progreso del nivel (la invasión empeora): every × (1 − k·progreso). */
  escalate?: number;
}
export interface LevelVivid {
  /** Tinte atmosférico por banda (multiplica: integra el SVG con la luz pintada del nivel). */
  haze: { sky: number; far: number; mid: number; edge: number };
  strips: StripDef[];
  events: VEventDef[];
  /** Tinte de los actores de trasfondo. */
  actorTint: number;
  /** Contraluz (resplandor detrás de cada actor) en niveles oscuros. */
  backlight?: number;
  /** Ambiente continuo: papeles al viento, lluvia de brasas, estrellas que se apagan, rayos de luz, humo que sube de los incendios. */
  ambient?: ('papers' | 'embers' | 'stars' | 'rays' | 'smokeRise')[];
  /** N6: el entorno reacciona al jefe final (fases, vida) y se reconstruye tras la victoria. */
  bossReactive?: boolean;
  /** Profundidad de las historias lejanas (por delante de las capas pintadas opacas del nivel). */
  storyDepth?: number;
}

export const VIVID_LEVELS: Record<number, LevelVivid> = {
  // ------------------------------------------------------------- N1 · CALLE DE CENIZA
  1: {
    haze: { sky: 0xffffff, far: 0x9a8a9a, mid: 0xb0a0a8, edge: 0xc8b8b8 },
    actorTint: 0x8a7a84, backlight: 0xff7a3a,
    strips: [
      { band: 'far', ids: ['vv1_skyline_a', 'vv1_skyline_b', 'vv1_skyline_c'], y: 560, sf: 0.22, depth: -96, alpha: 0.85, spacing: [1200, 1520], gap: 0.2, always: true },
      { band: 'mid', ids: ['vv1_lamp'], y: 772, sf: 1, depth: -57, spacing: [850, 1300], tag: 'lamp', anim: 'flicker', gap: 0.12 },
      { band: 'mid', ids: ['vv1_pipe_vent'], y: 772, sf: 1, depth: -57.2, spacing: [1300, 1900], tag: 'pipe', gap: 0.12 },
      { band: 'mid', ids: ['vv1_fence'], y: 774, sf: 1, depth: -57.4, spacing: [1500, 2300], gap: 0.12 },
      // composición: borde de acera con aire; antes caía un escombro cada ~1000 px y se amontonaba con el atrezo de la calle
      { band: 'edge', ids: ['vv1_barricade'], y: 778, sf: 1, depth: 0, spacing: [2800, 3800], tag: 'siren', gap: 0.12 },
      { band: 'edge', ids: ['vv1_debris'], y: 780, sf: 1, depth: 0, spacing: [1700, 2500], tag: 'debris', gap: 0.12 },
      { band: 'edge', ids: ['vv1_manhole'], y: 784, sf: 1, depth: 0, spacing: [1100, 1700], tag: 'manhole', gap: 0.12 },
      { band: 'fg', ids: ['vv1_wires'], y: -10, sf: 1.3, depth: 50000, alpha: 0.82, spacing: [1440, 2160], gap: 0.25 },
    // 2.0 · la invasión avanza: torres que arden cada vez más, viaducto y tren al fondo, choques y una persiana que cierran al verte
    { band: 'far', ids: ['vv1_tower'], y: 560, sf: 0.26, depth: -95.5, alpha: 0.92, spacing: [1500, 2300], gap: 0.2, always: true, evolve: { overlay: 'vv1_tower_flames', from: 0.08, to: 0.85 } },
    { band: 'far', ids: ['vv1_bridge_broken'], y: 600, sf: 0.24, depth: -95.8, alpha: 0.85, spacing: [4000, 6000], gap: 0.3, always: true, when: [0.3, 1.01] },
    { band: 'far', ids: ['vv1_train'], y: 610, sf: 0.27, depth: -95.7, alpha: 0.85, spacing: [4500, 6500], gap: 0.3, always: true, when: [0.5, 1.01] },
    { band: 'mid', ids: ['vv1_crash', 'vv1_ambulance'], y: 776, sf: 1, depth: -57.1, spacing: [2600, 3800], gap: 0.15, when: [0.12, 1.01] },
    { band: 'mid', ids: ['vv1_ambulance', 'vv1_crash'], y: 776, sf: 1, depth: -57.15, spacing: [2400, 3400], gap: 0.25, when: [0.55, 1.01] },
    { band: 'mid', ids: ['vv1_shutter_frame'], y: 772, sf: 1, depth: -57.3, spacing: [3000, 4400], gap: 0.2, react: 'shutter', attach: [{ id: 'vv1_shutter_panel', dx: 0, dy: -288, depth: 0.01, anim: 'shutter' }] },
    ],
    events: [
      { kind: 'runners', every: [9000, 16000], count: [1, 3] },
      { kind: 'burst', every: [5000, 9000], tag: 'manhole', fx: 'steam' },
      { kind: 'burst', every: [6000, 11000], tag: 'pipe', fx: 'steam' },
      { kind: 'burst', every: [16000, 26000], tag: 'lamp', fx: 'lamp' },
      { kind: 'burst', every: [12000, 20000], tag: 'debris', fx: 'fire' },
      { kind: 'collapse', every: [18000, 30000] },
      { kind: 'heli', every: [16000, 26000], escalate: 0.5 },
      { kind: 'explosion', every: [9000, 16000], escalate: 0.6 },
      { kind: 'drag', every: [18000, 28000] },
      { kind: 'roofFight', every: [14000, 22000] },
    ],
    ambient: ['papers'],
  },
  // ------------------------------------------------------------- N2 · TIERRAS DE LA TORMENTA
  2: {
    haze: { sky: 0xb8c4dc, far: 0x9aa8c4, mid: 0xb8c0d0, edge: 0xd0d8e4 },
    actorTint: 0x6a7488, storyDepth: -99.5,
    strips: [
      { band: 'sky', ids: ['vv2_storm_a'], y: -30, sf: 0.06, depth: -112, alpha: 0.55, spacing: [0, 0], drift: 9, always: true },
      { band: 'sky', ids: ['vv2_storm_b'], y: 40, sf: 0.1, depth: -111, alpha: 0.4, spacing: [0, 0], drift: 16, always: true },
      { band: 'far', ids: ['vv2_peaks_a', 'vv2_peaks_b'], y: 720, sf: 0.18, depth: -105, alpha: 0.5, spacing: [1200, 1680], gap: 0.35, always: true },
      { band: 'mid', ids: ['vv2_warrior_statue', 'vv2_obelisk'], y: 770, sf: 0.95, depth: -45.80, spacing: [1200, 1700], tag: 'strike', gap: 0.1 },
      { band: 'mid', ids: ['vv2_dead_tree'], y: 772, sf: 0.95, depth: -45.85, spacing: [1300, 2000], tag: 'tree', anim: 'sway', gap: 0.12 },
      { band: 'mid', ids: ['vv2_banner'], y: 772, sf: 1, depth: -45.75, spacing: [2000, 2800], tag: 'banner', anim: 'sway', gap: 0.12 },
      { band: 'mid', ids: ['vv2_altar'], y: 772, sf: 1, depth: -45.78, spacing: [2100, 3000], tag: 'altar', anim: 'fire', gap: 0.12 },
      { band: 'edge', ids: ['vv2_runestone'], y: 778, sf: 1, depth: 0, spacing: [1000, 1600], tag: 'rune', gap: 0.12 },
      { band: 'edge', ids: ['vv2_rocks'], y: 782, sf: 1, depth: 0, spacing: [1300, 2000], gap: 0.12 },
    // 2.0 · aurora, más cordilleras de formas distintas, tornado, garganta con puente colgante, cascada agitada, templo abandonado
    { band: 'sky', ids: ['vv2_aurora'], y: 0, sf: 0.04, depth: -113, alpha: 0.35, spacing: [0, 0], drift: 4, always: true, when: [0, 0.45] },
    { band: 'far', ids: ['vv2_peaks_c'], y: 700, sf: 0.1, depth: -106, alpha: 0.45, spacing: [1500, 2000], gap: 0.3, always: true },
    { band: 'far', ids: ['vv2_mesa'], y: 716, sf: 0.2, depth: -100.6, alpha: 0.5, spacing: [1700, 2600], gap: 0.35, always: true },
    { band: 'far', ids: ['vv2_tornado'], y: 706, sf: 0.15, depth: -99.8, alpha: 0.6, spacing: [5000, 7000], gap: 0.2, anim: 'tornado', always: true, when: [0.35, 1.01] },
    { band: 'far', ids: ['vv2_gorge'], y: 716, sf: 0.3, depth: -99.4, alpha: 0.78, spacing: [4000, 6000], gap: 0.3, always: true, attach: [{ id: 'vv2_rope_bridge', dx: 0, dy: -400, anim: 'swing' }] },
    { band: 'mid', ids: ['vv2_cliff_fall'], y: 772, sf: 0.9, depth: -45.95, spacing: [3600, 5000], gap: 0.25, attach: [{ id: 'vv_water_strip', dx: 0, dy: -500, anim: 'flow', w: 70, h: 480, speed: 260, depth: 0.005, alpha: 0.85 }] },
    { band: 'mid', ids: ['vv2_temple'], y: 770, sf: 0.85, depth: -45.98, spacing: [6000, 8000], gap: 0.3 },
    ],
    events: [
      { kind: 'strike', every: [16000, 26000], tag: 'strike', broken: { vv2_warrior_statue: 'vv2_warrior_broken', vv2_obelisk: 'vv2_obelisk_broken' } },
      { kind: 'pulse', every: [7000, 12000], tag: 'rune', overlay: { vv2_runestone: 'vv2_runes_glow' } },
      { kind: 'gust', every: [10000, 17000], escalate: 0.55 },
      { kind: 'flyers', every: [18000, 30000], count: [2, 4] },
      { kind: 'realmLife', life: 'ciervo', firstAfter: 2300, every: [26000, 38000] },
      { kind: 'realmScenery', firstAfter: 5200, every: [19000, 27100] },
      { kind: 'realmLife', life: 'cabra', firstAfter: 6600, every: [23000, 34000] },
      { kind: 'realmLife', life: 'zorro', firstAfter: 11000, every: [29000, 40000] },
      { kind: 'collapse', every: [20000, 34000] },
      { kind: 'avalanche', every: [14000, 24000] },
      { kind: 'giantWalk', every: [30000, 45000] },
      { kind: 'strike', every: [20000, 32000], tag: 'tree', broken: { vv2_dead_tree: 'vv2_tree_split' } },
      { kind: 'rockfall', every: [12000, 20000] },
    ],
  },
  // ------------------------------------------------------------- N3 · OLIMPO CAÍDO
  3: {
    haze: { sky: 0xfff4e4, far: 0xe8dcd8, mid: 0xf0e8e0, edge: 0xf4ecE4 },
    actorTint: 0x8a8090,
    strips: [
      { band: 'sky', ids: ['vv3_clouds_a'], y: 0, sf: 0.05, depth: -112, alpha: 0.55, spacing: [0, 0], drift: 6, always: true },
      { band: 'sky', ids: ['vv3_clouds_b'], y: 90, sf: 0.09, depth: -111, alpha: 0.4, spacing: [0, 0], drift: 11, always: true },
      { band: 'far', ids: ['vv3_floating_temple_a', 'vv3_floating_temple_b'], y: [300, 420], sf: 0.18, depth: -105, alpha: 0.75, spacing: [1360, 2080], gap: 0.25, anim: 'bob', always: true, scale: [0.55, 0.85], attach: [{ id: 'vv_water_strip', dx: 50, dy: 40, anim: 'flow', w: 26, h: 300, speed: 180, depth: -0.005, alpha: 0.6 }] },
      { band: 'far', ids: ['vv3_colonnade_far'], y: 700, sf: 0.26, depth: -104, alpha: 0.55, spacing: [1280, 1760], gap: 0.3, always: true },
      { band: 'mid', ids: ['vv3_column_broken'], y: 770, sf: 1, depth: -45.75, spacing: [1300, 1900], tag: 'column', gap: 0.12 },
      { band: 'mid', ids: ['vv3_statue_headless'], y: 770, sf: 0.97, depth: -45.80, spacing: [1300, 1900], tag: 'statue', gap: 0.12 },
      { band: 'mid', ids: ['vv3_steps'], y: 772, sf: 0.97, depth: -45.84, spacing: [1800, 2600], gap: 0.12 },
      { band: 'mid', ids: ['vv3_gate'], y: 770, sf: 0.9, depth: -45.90, spacing: [3000, 4000], gap: 0.12 },
      { band: 'edge', ids: ['vv3_fallen_head', 'vv3_relief'], y: 780, sf: 1, depth: 0, spacing: [1000, 1600], gap: 0.12 },
    // 2.0 · templos que se derrumban, estatua monumental, ejércitos, armas divinas enterradas, carros, jardines que se marchitan, portones que se abren
    { band: 'far', ids: ['vv3_tmpl_base'], y: 640, sf: 0.2, depth: -104.4, alpha: 0.8, spacing: [3500, 5000], gap: 0.2, tag: 'temple', always: true, attach: [{ id: 'vv3_tmpl_col', dx: -240, dy: -60 }, { id: 'vv3_tmpl_col', dx: -120, dy: -60 }, { id: 'vv3_tmpl_col', dx: 0, dy: -60 }, { id: 'vv3_tmpl_col', dx: 120, dy: -60 }, { id: 'vv3_tmpl_col', dx: 240, dy: -60 }, { id: 'vv3_tmpl_roof', dx: 0, dy: -375 }] },
    { band: 'far', ids: ['vv3_colossus'], y: 720, sf: 0.14, depth: -105.3, alpha: 0.7, spacing: [6000, 9000], gap: 0.2, tag: 'colossus', always: true, scale: [0.75, 0.85] },
    { band: 'far', ids: ['vv3_army'], y: 706, sf: 0.2, depth: -104.2, alpha: 0.75, spacing: [2600, 4000], gap: 0.35, anim: 'army', always: true, scale: [0.6, 0.7], when: [0.15, 0.85] },
    { band: 'far', ids: ['vv3_buried_sword', 'vv3_buried_trident'], y: 716, sf: 0.22, depth: -104.7, alpha: 0.75, spacing: [3000, 4500], gap: 0.3, always: true, scale: [0.6, 0.8] },
    { band: 'mid', ids: ['vv3_chariot'], y: 776, sf: 1, depth: -45.70, spacing: [3800, 5200], gap: 0.25 },
    { band: 'mid', ids: ['vv3_garden_bloom'], y: 772, sf: 1, depth: -45.75, spacing: [2400, 3400], gap: 0.2, evolve: { overlay: 'vv3_garden_dead', from: 0.2, to: 0.7, replace: true } },
    { band: 'mid', ids: ['vv3_gate_frame'], y: 770, sf: 0.88, depth: -45.97, spacing: [7000, 9000], gap: 0.2, attach: [{ id: 'vv3_gate_leaf', dx: -190, dy: 0, anim: 'gateL' }, { id: 'vv3_gate_leaf', dx: 190, dy: 0, anim: 'gateR' }] },
    ],
    events: [
      { kind: 'pulse', every: [9000, 15000], tag: 'column', overlay: { vv3_column_broken: 'vv3_column_cracks' } },
      { kind: 'collapse', every: [14000, 24000], fx: 'gold' },
      { kind: 'burst', every: [6000, 10000], tag: 'statue', fx: 'gold' },
      { kind: 'realmLife', life: 'aguila', firstAfter: 1750, every: [23000, 36000] },
      { kind: 'realmLife', life: 'centinela', firstAfter: 6800, every: [31000, 43000] },
      { kind: 'realmScenery', firstAfter: 4200, every: [17000, 29000] },
      { kind: 'realmLife', life: 'leon', firstAfter: 8700, every: [27000, 39000] },
      { kind: 'realmLife', life: 'buho', firstAfter: 12800, every: [22000, 33500] },
      { kind: 'templeCollapse', every: [20000, 32000] },
      { kind: 'statueShed', every: [12000, 20000] },
      { kind: 'armyClash', every: [9000, 15000] },
      { kind: 'archFall', every: [16000, 26000] },
    ],
    ambient: ['rays'],
  },
  // ------------------------------------------------------------- N4 · INFIERNO
  4: {
    haze: { sky: 0xffffff, far: 0xc8908a, mid: 0xc8a8a0, edge: 0xd8c0b8 },
    actorTint: 0x6a3a36, backlight: 0xff5a1a,
    strips: [
      { band: 'far', ids: ['vv4_volcano_a', 'vv4_volcano_b'], y: 700, sf: 0.16, depth: -105, alpha: 0.85, spacing: [1280, 1920], tag: 'volcano', gap: 0.2, always: true },
      { band: 'far', ids: ['vv4_spires'], y: 712, sf: 0.27, depth: -104, alpha: 0.75, spacing: [1360, 1840], gap: 0.3, always: true },
      { band: 'mid', ids: ['vv4_demon_head'], y: 772, sf: 0.95, depth: -45.80, spacing: [1700, 2500], tag: 'head', gap: 0.12 },
      { band: 'mid', ids: ['vv4_pillar'], y: 770, sf: 1, depth: -45.76, spacing: [1300, 1900], gap: 0.12 },
      { band: 'mid', ids: ['vv4_gate'], y: 770, sf: 0.92, depth: -45.90, spacing: [3250, 4500], gap: 0.12 },
      { band: 'edge', ids: ['vv4_brazier'], y: 778, sf: 1, depth: 0, spacing: [1200, 1800], tag: 'brazier', anim: 'fire', gap: 0.12 },
      { band: 'edge', ids: ['vv4_bones'], y: 782, sf: 1, depth: 0, spacing: [1000, 1600], gap: 0.12 },
      { band: 'fg', ids: ['vv4_chains'], y: -20, sf: 1.25, depth: 50000, alpha: 0.85, spacing: [1440, 2160], tag: 'chains', anim: 'sway', gap: 0.25 },
    // 2.0 · ríos de lava a distintas velocidades, titán encadenado, fortaleza, jaulas con almas, hornos, guardianes que despiertan
    { band: 'flow', ids: ['vv4_lava_band'], y: 642, h: 14, sf: 0.12, depth: -106, alpha: 0.55, speed: 12, spacing: [0, 0], always: true },
    { band: 'flow', ids: ['vv4_lava_band'], y: 666, h: 20, sf: 0.18, depth: -105.9, alpha: 0.6, speed: 26, spacing: [0, 0], always: true },
    { band: 'flow', ids: ['vv4_lava_band'], y: 694, h: 28, sf: 0.26, depth: -103.9, alpha: 0.65, speed: 44, spacing: [0, 0], always: true },
    { band: 'far', ids: ['vv4_giant_chained'], y: 706, sf: 0.15, depth: -105.4, alpha: 0.8, spacing: [6000, 8000], gap: 0.2, tag: 'giant', always: true, scale: [0.7, 0.8] },
    { band: 'far', ids: ['vv4_fortress'], y: 690, sf: 0.11, depth: -106.2, alpha: 0.7, spacing: [7000, 9000], gap: 0.2, always: true, scale: [0.8, 0.9] },
    { band: 'fg', ids: ['vv4_cage'], y: -10, sf: 1.2, depth: 50000, alpha: 0.9, spacing: [3000, 4400], gap: 0.3, anim: 'sway' },
    { band: 'mid', ids: ['vv4_furnace'], y: 772, sf: 1, depth: -45.70, spacing: [2600, 3800], gap: 0.2, tag: 'furnace', anim: 'breathe' },
    { band: 'mid', ids: ['vv4_guardian'], y: 772, sf: 1, depth: -45.72, spacing: [3200, 4600], gap: 0.2, react: 'guardian' },
    ],
    events: [
      { kind: 'burst', every: [9000, 16000], tag: 'volcano', fx: 'eruption' },
      { kind: 'pulse', every: [5000, 9000], tag: 'head', overlay: { vv4_demon_head: 'vv4_demon_eyes' } },
      { kind: 'burst', every: [13000, 22000], fx: 'fireColumn' },
      { kind: 'flyers', every: [14000, 24000], count: [2, 4], tint: 0x3a1a1a },
      { kind: 'realmLife', life: 'sabueso', firstAfter: 2500, every: [25000, 39000] },
      { kind: 'realmScenery', firstAfter: 5000, every: [19000, 27700] },
      { kind: 'realmLife', life: 'murcielago', firstAfter: 6400, every: [22500, 32100] },
      { kind: 'realmLife', life: 'salamandra', firstAfter: 10700, every: [28500, 41500] },
      { kind: 'hunt', every: [20000, 32000], tint: 0x6a2a26 },
      { kind: 'chains', every: [9000, 15000], tag: 'chains' },
      { kind: 'strain', every: [12000, 20000] },
      { kind: 'souls', every: [9000, 15000] },
      { kind: 'volcanoCrumble', every: [18000, 28000] },
      { kind: 'burst', every: [6000, 10000], tag: 'furnace', fx: 'lava' },
    ],
    ambient: ['embers'],
  },
  // ------------------------------------------------------------- N5 · VACÍO ETERNO
  5: {
    haze: { sky: 0xffffff, far: 0xe4dcf4, mid: 0xf0ecf8, edge: 0xf4f0fa },
    actorTint: 0xb0a0d0,
    strips: [
      { band: 'sky', ids: ['vv5_nebula'], y: 0, sf: 0.05, depth: -112, alpha: 0.6, spacing: [0, 0], drift: 5, always: true },
      { band: 'far', ids: ['vv5_island_a', 'vv5_island_b', 'vv5_island_c'], y: [260, 460], sf: 0.16, depth: -105, alpha: 0.7, spacing: [880, 1440], gap: 0.15, anim: 'bob', always: true, scale: [0.5, 0.9] },
      { band: 'far', ids: ['vv5_arch'], y: 720, sf: 0.3, depth: -104, alpha: 0.55, spacing: [2560, 3680], gap: 0.3, always: true },
      { band: 'mid', ids: ['vv5_shard'], y: [460, 640], sf: 0.85, depth: -45.80, spacing: [700, 1200], tag: 'shard', anim: 'spin', gap: 0.12, scale: [0.6, 1.1] },
      { band: 'mid', ids: ['vv5_monolith'], y: 770, sf: 0.95, depth: -45.85, spacing: [1200, 1800], anim: 'bob', gap: 0.12 },
      { band: 'mid', ids: ['vv5_slab'], y: [520, 660], sf: 0.8, depth: -45.90, spacing: [1500, 2200], anim: 'bob', gap: 0.12 },
    // 2.0 · planetas rotos, reloj fracturado, ruinas boca abajo y de lado, ojos que observan, fragmentos de los mundos anteriores
    { band: 'far', ids: ['vv5_planet_a', 'vv5_planet_b'], y: [160, 300], sf: 0.07, depth: -110, alpha: 0.75, spacing: [3000, 4200], gap: 0.15, anim: 'spin', always: true, scale: [0.4, 0.7] },
    { band: 'far', ids: ['vv5_clock'], y: [300, 380], sf: 0.18, depth: -105.1, alpha: 0.75, spacing: [5000, 7000], gap: 0.2, always: true, scale: [0.55, 0.7], attach: [{ id: 'vv5_hand_long', dx: 0, dy: 0, anim: 'clockLong' }, { id: 'vv5_hand_short', dx: 0, dy: 0, anim: 'clockShort' }] },
    { band: 'far', ids: ['vv5_inverted'], y: [200, 300], sf: 0.22, depth: -104.9, alpha: 0.8, spacing: [4000, 6000], gap: 0.2, tag: 'inverted', always: true, scale: [0.7, 0.8] },
    { band: 'far', ids: ['vv5_sideways'], y: [280, 420], sf: 0.2, depth: -105, alpha: 0.7, spacing: [3500, 5000], gap: 0.3, anim: 'spin', always: true, scale: [0.5, 0.65] },
    { band: 'far', ids: ['vv5_eyes'], y: [150, 320], sf: 0.12, depth: -106.5, alpha: 0.85, spacing: [2600, 3600], gap: 0.3, react: 'watch', always: true, attach: [{ id: 'vv5_pupil', dx: -36, dy: 0, anim: 'pupil' }, { id: 'vv5_pupil', dx: 36, dy: 0, anim: 'pupil' }] },
    { band: 'far', ids: ['vv1_skyline_b', 'vv2_obelisk', 'vv3_floating_temple_a', 'vv4_volcano_a'], y: [240, 440], sf: 0.15, depth: -105.6, alpha: 0.6, spacing: [2200, 3200], gap: 0.2, anim: 'spin', always: true, scale: [0.22, 0.35], tint: 0xc8b8f0 },
    ],
    events: [
      { kind: 'ripple', every: [7000, 12000] },
      { kind: 'reassemble', every: [11000, 18000], tag: 'shard' },
      { kind: 'giant', every: [24000, 38000] },
      { kind: 'burst', every: [8000, 14000], fx: 'void' },
      { kind: 'realmLife', life: 'manta', firstAfter: 2050, every: [25000, 36000] },
      { kind: 'realmScenery', firstAfter: 4800, every: [16500, 27500] },
      { kind: 'realmLife', life: 'medusa', firstAfter: 5600, every: [24500, 39000] },
      { kind: 'realmLife', life: 'koi', firstAfter: 11500, every: [19700, 31500] },
      { kind: 'door', every: [9000, 15000] },
      { kind: 'walkers', every: [14000, 22000] },
      { kind: 'warp', every: [20000, 30000] },
      { kind: 'starsVanish', every: [4000, 7000] },
    ],
    ambient: ['stars'],
  },
  // ------------------------------------------------------------- N6 · EL ORIGEN ROTO
  6: {
    haze: { sky: 0xffffff, far: 0xd8c8e8, mid: 0xd8d0e4, edge: 0xe0d8ec },
    actorTint: 0x9ad8ff,
    strips: [
      { band: 'sky', ids: ['vv6_fracture'], y: 0, sf: 0.08, depth: -112, alpha: 0.35, spacing: [0, 0], drift: 3, always: true, tag: 'fracture' },
      { band: 'far', ids: ['vv6_chunk_a', 'vv6_chunk_b', 'vv6_chunk_c'], y: [260, 440], sf: 0.17, depth: -105, alpha: 0.75, spacing: [800, 1200], gap: 0.1, anim: 'bob', always: true, scale: [0.5, 0.85] },
      { band: 'far', ids: ['vv6_sigil'], y: 330, sf: 0.12, depth: -106, alpha: 0.5, spacing: [2400, 3360], gap: 0.2, always: true, tag: 'sigil', attach: [0, 1, 2, 3, 4].map((i) => ({ id: 'vv6_rune', dx: 0, dy: 0, anim: 'orbit' as const, i, alpha: 0.8 })) },
      { band: 'mid', ids: ['vv6_block'], y: [480, 660], sf: 0.88, depth: -45.80, spacing: [700, 1100], anim: 'bob', gap: 0.12, scale: [0.7, 1.2] },
      { band: 'mid', ids: ['vv6_obelisk_split'], y: 772, sf: 0.95, depth: -45.85, spacing: [1200, 1700], tag: 'obelisk', gap: 0.12 },
      { band: 'edge', ids: ['vv6_rubble'], y: 782, sf: 1, depth: 0, spacing: [1200, 1800], gap: 0.12 },
    // 2.0 · esquirlas de otros universos (lo demás lo generan los eventos y la reacción al jefe)
    { band: 'far', ids: ['vv6_universe_a', 'vv6_universe_b', 'vv6_universe_c'], y: [200, 420], sf: 0.12, depth: -105.8, alpha: 0.8, spacing: [2600, 3600], gap: 0.15, anim: 'bob', always: true, scale: [0.4, 0.6] },
    ],
    events: [
      { kind: 'realmLife', life: 'cuervo', firstAfter: 1900, every: [18000, 31000] },
      { kind: 'realmScenery', firstAfter: 4800, every: [16700, 26700] },
      { kind: 'realmLife', life: 'dragon', firstAfter: 6100, every: [24000, 36000] },
      { kind: 'realmLife', life: 'escarabajo', firstAfter: 10900, every: [21100, 32000] },
      { kind: 'fracture', every: [9000, 15000] },
      { kind: 'echoes', every: [12000, 20000] },
      { kind: 'ripple', every: [8000, 13000] },
      { kind: 'giant', every: [26000, 40000] },
      { kind: 'burst', every: [10000, 16000], fx: 'energy' },
      { kind: 'gods', every: [14000, 22000] },
      { kind: 'memory', every: [16000, 26000] },
      { kind: 'window', every: [12000, 20000] },
      { kind: 'collision', every: [30000, 45000] },
      { kind: 'reorder', every: [8000, 12000] },
    ],
    bossReactive: true,
  },
};
