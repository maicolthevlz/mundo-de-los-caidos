// =====================================================================
//  SECUENCIAS DE FX ANIMADO (PNG por frame, empaquetadas en atlas).
//
//  POR QUE EXISTE ESTE FICHERO: varias familias del pack traen NACIMIENTO,
//  VIAJE e IMPACTO en una sola tira de PNG. Reproducirla de corrido haria que
//  un proyectil ensenara su explosion mientras todavia vuela. Aqui se declara
//  en que frame empieza y acaba cada FASE, para que el motor reproduzca la que
//  toca en el momento que toca.
//
//  Los indices son 0-based sobre el atlas ya empaquetado y se recortan contra
//  el numero real de frames al cargar, asi que un repack que cambie el conteo
//  no rompe nada: como mucho acorta la fase.
// =====================================================================

import {PRODUCTION_FX,PRODUCTION_BY_CHAR} from './ProductionFx';
import {ENEMY_PRODUCTION_FX,ENEMY_PROFILES,enemyFxFamilies} from './EnemyProductionFx';
export type FxBlend = 'add' | 'normal';
/** Donde se ancla el dibujo respecto al punto que se le pasa. */
// 'center' se centra en el punto dado; 'ground' se apoya en el suelo; el
// resto son SOCKETS del frame que el personaje dibuja ahora mismo, asi que el
// efecto sigue a la mano o al arma en lugar de usar un desplazamiento fijo.
export type FxAnchor = 'center' | 'ground' | 'hand' | 'chest' | 'head' | 'foot' | 'weapon' | 'front';

export interface FxPhases {
  /** Nacimiento/carga. Se reproduce una vez. */
  spawn?: [number, number];
  /** Fase sostenida: viaje de un proyectil, portal abierto, aura. Se repite. */
  loop?: [number, number];
  /** Impacto. Se reproduce una vez, en el frame en que el golpe conecta. */
  impact?: [number, number];
  /** Disipacion. Cierra la secuencia. */
  fade?: [number, number];
}

export interface FxSeqDef {
  /** Phase-specific visible bounds; a large explosion must not shrink travel. */
  phaseSizes?:Partial<Record<keyof FxPhases,{reference:keyof FxPhases;height?:number;width?:number}>>;
  /** Registered origin on the untrimmed canvas; atlas trim never changes it. */
  origin?: [number, number];
  /** Familia = clave del atlas en public/assets/fx. */
  key: string;
  /** Fotogramas por segundo BASE. El pack se probo a 18; se ajusta por efecto. */
  fps: number;
  /**
   * Frenos por frame: indice -> fotogramas extra de permanencia. Es lo que
   * evita la "velocidad uniforme": el frame de impacto aguanta, el de
   * aceleracion pasa volando.
   */
  holds?: Record<number, number>;
  phases?: FxPhases;
  anchor?: FxAnchor;
  blend?: FxBlend;
  /** Escala sobre el tamano ya empaquetado. */
  scale?: number;
  /**
   * ALTURA OBJETIVO del efecto en px de mundo, medida sobre su frame mas
   * grande. Es la forma correcta de dimensionar un FX: `scale` depende de
   * cuanto lienzo vacio traia el PNG original, asi que el mismo 1.15 da un
   * efecto enorme en una familia y una chispa en otra. Con una altura real,
   * un golpe pequeno es pequeno y un definitivo impone, sin tener que mirar
   * cada atlas. Kiba mide ~586 px dibujado: sirve de referencia.
   * Si se indica, manda sobre `scale` (que pasa a ser un ajuste fino).
   */
  altoDeseado?: number;
  /**
   * ANCHURA objetivo en px de mundo. Para una marca en el SUELO lo que el
   * jugador juzga es la huella, no la altura: una zona que hace dano en un
   * radio de 125 px tiene que dibujarse 250 px de ancha o enganara. Si se
   * indica, manda sobre `altoDeseado` y sobre `scale`.
   */
  anchoDeseado?: number;
  tint?: number;
  /** Desplazamiento sobre el punto de anclaje, en px de juego. */
  offset?: [number, number];
}

const S = (key: string, fps: number, o: Partial<FxSeqDef> = {}): FxSeqDef =>
  ({ key, fps, anchor: 'center', blend: 'add', scale: 1, ...o });

export const FX: Record<string, FxSeqDef> = {
  bestiario_explosion_vehiculo: S('bestiario_explosion_vehiculo', 20, {
    anchor:'ground', origin:[.5,.875], blend:'normal', anchoDeseado:495,
    holds:{0:3,1:2,2:4,3:12}, phases:{spawn:[0,0],impact:[1,1],fade:[2,3]} }),
  bestiario_campo_temporal: S('bestiario_campo_temporal', 20, {
    anchor:'ground', origin:[.5,600/1024],blend:'normal',anchoDeseado:296,
    phaseSizes:{spawn:{reference:'spawn',width:296},loop:{reference:'loop',width:296},fade:{reference:'fade',width:296}},
    holds:{2:6},phases:{spawn:[0,0],loop:[1,1],fade:[2,2]} }),
  bestiario_vidrio_vehiculo: S('bestiario_vidrio_vehiculo', 24, {
    blend:'normal', anchoDeseado:210, holds:{0:1}, phases:{impact:[0,0]} }),
  // -------------------------------------------------------------------
  //  KIBA — electrico y explosivo. Timings cortos y secos.
  // -------------------------------------------------------------------
  // Carga: se pega a la mano y SE REPITE mientras el ataque carga.
  kiba_electric_charge: S('kiba_electric_charge', 22, {
    altoDeseado: 115, anchor: 'hand', scale: 0.55, phases: { spawn: [0, 3], loop: [4, 9], fade: [9, 9] } }),
  kiba_electric_punch_impact: S('kiba_electric_punch_impact', 26, { altoDeseado: 215, scale: 0.8, holds: { 3: 2 } }),
  kiba_electric_kick_trail: S('kiba_electric_kick_trail', 28, { scale: 0.75 }),
  kiba_flash_fang_impact: S('kiba_flash_fang_impact', 26, { scale: 0.85, holds: { 4: 2 } }),
  kiba_thunder_rising: S('kiba_thunder_rising', 22, { anchor: 'ground', scale: 1.0 }),
  // Volt Breaker: nace EN EL SUELO, en el punto de contacto del puno.
  kiba_volt_breaker: S('kiba_volt_breaker', 24, {
    altoDeseado: 400, anchor: 'ground', scale: 1.15, holds: { 8: 3, 9: 2 } }),
  kiba_raijin_dive_impact: S('kiba_raijin_dive_impact', 24, { anchor: 'ground', scale: 1.1 }),
  kiba_lightning_execution: S('kiba_lightning_execution', 22, { anchor: 'ground', scale: 1.25, holds: { 13: 3 } }),
  kiba_wrath_of_storm: S('kiba_wrath_of_storm', 20, { anchor: 'ground', scale: 1.4, holds: { 19: 4 } }),
  kiba_electrified_status: S('kiba_electrified_status', 14, { scale: 0.6, phases: { loop: [0, 7] } }),

  // -------------------------------------------------------------------
  //  SOREN — tecnico, con peso de cadena. Mas lento que Kiba.
  // -------------------------------------------------------------------
  soren_void_trail: S('soren_void_trail', 24, { scale: 0.7 }),
  soren_void_chain_impact: S('soren_void_chain_impact', 24, { scale: 0.85, holds: { 4: 2 } }),
  soren_void_mark: S('soren_void_mark', 16, { scale: 0.65, phases: { spawn: [0, 3], loop: [4, 9], fade: [10, 11] } }),
  soren_void_slash: S('soren_void_slash', 26, { scale: 0.95 }),
  soren_void_collapse: S('soren_void_collapse', 20, { anchor: 'ground', scale: 1.2, holds: { 7: 3 } }),
  soren_crimson_maelstrom: S('soren_crimson_maelstrom', 20, {
    anchor: 'ground', scale: 1.25, phases: { spawn: [0, 7], loop: [8, 17], fade: [18, 20] } }),
  soren_ultimate_void: S('soren_ultimate_void', 18, { anchor: 'ground', scale: 1.5, holds: { 22: 4 } }),

  // -------------------------------------------------------------------
  //  LUNA LUNA — elegante y fluida. El proyectil viaja; la explosion espera.
  // -------------------------------------------------------------------
  luna_scarlet_fire_projectile: S('luna_scarlet_fire_projectile', 22, {
    altoDeseado: 135, scale: 0.7, phases: { spawn: [0, 5], loop: [6, 15], impact: [16, 20] } }),
  luna_fire_wave: S('luna_fire_wave', 24, { altoDeseado: 260, anchor: 'ground', scale: 1.1 }),
  luna_fire_explosion: S('luna_fire_explosion', 24, { altoDeseado: 300, scale: 1.0, holds: { 0: 2 } }),
  luna_temporal_ring: S('luna_temporal_ring', 18, {
    anchor: 'ground', scale: 1.15, phases: { spawn: [0, 3], loop: [4, 10], fade: [11, 12] } }),
  luna_time_mark: S('luna_time_mark', 14, { scale: 0.6, phases: { loop: [0, 9] } }),
  luna_time_stop_fx: S('luna_time_stop_fx', 16, { anchor: 'ground', scale: 1.3, holds: { 8: 4 } }),
  luna_temporal_break: S('luna_temporal_break', 20, { anchor: 'ground', scale: 1.2, holds: { 12: 3 } }),
  luna_frozen_flame: S('luna_frozen_flame', 18, {
    scale: 0.9, phases: { spawn: [0, 8], loop: [9, 19], fade: [20, 25] } }),
  luna_temporal_fire_ultimate: S('luna_temporal_fire_ultimate', 18, { anchor: 'ground', scale: 1.5, holds: { 24: 5 } }),

  // -------------------------------------------------------------------
  //  AZAEL — preciso, celestial y corrupto.
  // -------------------------------------------------------------------
  azael_divine_projectile: S('azael_divine_projectile', 24, {
    scale: 0.7, phases: { spawn: [0, 4], loop: [5, 13], impact: [14, 16] } }),
  azael_divine_impact: S('azael_divine_impact', 26, { scale: 0.95, holds: { 0: 2 } }),
  azael_golden_seal: S('azael_golden_seal', 18, {
    anchor: 'ground', scale: 1.1, phases: { spawn: [0, 3], loop: [4, 9], fade: [10, 12] } }),
  azael_corrupted_burst: S('azael_corrupted_burst', 24, { scale: 1.05, holds: { 0: 2 } }),
  azael_broken_halo: S('azael_broken_halo', 20, { scale: 1.2, offset: [0, -180], holds: { 7: 3 } }),
  azael_corrupted_judgment: S('azael_corrupted_judgment', 18, { anchor: 'ground', scale: 1.5, holds: { 19: 5 } }),

  // -------------------------------------------------------------------
  //  ENEMIGOS — telegrafias y habilidades de arquetipo.
  // -------------------------------------------------------------------
  enemy_infernal_rune: S('enemy_infernal_rune', 16, {
    anchor: 'ground', scale: 0.9, phases: { spawn: [0, 4], loop: [5, 10], fade: [11, 14] } }),
  enemy_heavy_ground_slam: S('enemy_heavy_ground_slam', 22, { anchor: 'ground', scale: 1.2, blend: 'normal' }),
  enemy_summoning_portal: S('enemy_summoning_portal', 18, {
    anchor: 'ground', scale: 1.0, phases: { spawn: [0, 7], loop: [8, 17], fade: [18, 24] } }),
  enemy_buff_aura: S('enemy_buff_aura', 14, {
    anchor: 'ground', scale: 0.95, phases: { spawn: [0, 5], loop: [6, 15], fade: [16, 17] } }),
  enemy_magic_shield: S('enemy_magic_shield', 14, {
    scale: 0.9, phases: { spawn: [0, 2], loop: [3, 12], fade: [13, 16] } }),
  enemy_curse_mark: S('enemy_curse_mark', 14, { scale: 0.6, phases: { loop: [0, 11] } }),
  enemy_cursed_fire: S('enemy_cursed_fire', 20, { anchor: 'ground', scale: 1.0 }),
  enemy_freeze_status: S('enemy_freeze_status', 14, { scale: 0.8, phases: { spawn: [0, 6], loop: [7, 13] } }),
  enemy_ice_floor: S('enemy_ice_floor', 16, {
    anchor: 'ground', scale: 1.1, phases: { spawn: [0, 7], loop: [8, 15], fade: [16, 19] }, blend: 'normal' }),
  enemy_ice_shard: S('enemy_ice_shard', 24, { scale: 0.65, phases: { spawn: [0, 4], loop: [5, 11], impact: [12, 15] } }),
  enemy_divine_spear: S('enemy_divine_spear', 24, { scale: 0.7, phases: { spawn: [0, 4], loop: [5, 13], impact: [14, 17] } }),
  enemy_divine_lightning: S('enemy_divine_lightning', 22, { anchor: 'ground', scale: 1.2, holds: { 7: 3 } }),
  enemy_void_hand: S('enemy_void_hand', 18, { anchor: 'ground', scale: 1.0, holds: { 8: 3 } }),

  // -------------------------------------------------------------------
  //  IMPACTOS UNIVERSALES — los usa TODO el juego. Es la mayor ganancia de
  //  game feel por unidad de trabajo: un golpe deja de ser un destello.
  // -------------------------------------------------------------------
  universal_light_impact: S('universal_light_impact', 30, { altoDeseado: 125, scale: 0.5 }),
  universal_medium_impact: S('universal_medium_impact', 28, { altoDeseado: 165, scale: 0.62 }),
  universal_heavy_impact: S('universal_heavy_impact', 26, { altoDeseado: 265, scale: 0.8, holds: { 0: 2 } }),
  universal_electric_impact: S('universal_electric_impact', 28, { altoDeseado: 205, scale: 0.75, holds: { 0: 2 } }),
  universal_fire_impact: S('universal_fire_impact', 26, { altoDeseado: 205, scale: 0.75, holds: { 0: 2 } }),
  universal_ice_impact: S('universal_ice_impact', 26, { altoDeseado: 205, scale: 0.75 }),
  universal_void_impact: S('universal_void_impact', 26, { altoDeseado: 210, scale: 0.75 }),
  universal_divine_impact: S('universal_divine_impact', 26, { altoDeseado: 210, scale: 0.75 }),
  universal_ground_impact: S('universal_ground_impact', 24, { altoDeseado: 150, anchor: 'ground', scale: 1.0, blend: 'normal' }),
  universal_guard_break: S('universal_guard_break', 24, { scale: 0.85, holds: { 1: 3 } }),

  // -------------------------------------------------------------------
  //  TRAILS — acompanan el arco real del arma o la pierna.
  // -------------------------------------------------------------------
  universal_electric_trail: S('universal_electric_trail', 30, { scale: 0.6 }),
  universal_fire_trail: S('universal_fire_trail', 30, { scale: 0.6 }),
  universal_ice_trail: S('universal_ice_trail', 30, { scale: 0.6 }),
  universal_void_trail: S('universal_void_trail', 30, { scale: 0.6 }),
  universal_divine_trail: S('universal_divine_trail', 30, { scale: 0.6 }),
  universal_corrupted_trail: S('universal_corrupted_trail', 30, { scale: 0.6 }),

  // -------------------------------------------------------------------
  //  DEMONIO BASICO
  // -------------------------------------------------------------------
  // el humo es gris: en aditivo se lavaria, va en normal.
  dem_ash_claw: S('dem_ash_claw', 26, {
    blend: 'normal', scale: 0.95, phases: { spawn: [0, 3], impact: [4, 7] }, holds: { 0: 0.3, 3: 0.5, 4: 1.4 } }),
  // una pasada, frena en el frame de contacto.
  dem_ash_impact: S('dem_ash_impact', 24, {
    scale: 0.85, phases: { spawn: [0, 3], impact: [4, 7] }, holds: { 0: 0.3, 3: 0.5, 4: 1.4 } }),
  // sostenido: respira mientras el buff dura.
  dem_frenzy_flash: S('dem_frenzy_flash', 14, {
    anchor: 'ground', scale: 1.0, phases: { spawn: [0, 1], loop: [2, 5], fade: [6, 7] },
    holds: { 0: 0.5, 7: 0.8 } }),

  // -------------------------------------------------------------------
  //  DEMONIO ELITE
  // -------------------------------------------------------------------
  // rotura de armadura.
  elite_armor_break_pulse: S('elite_armor_break_pulse', 24, {
    scale: 0.9, phases: { spawn: [0, 6], impact: [7, 11] }, holds: { 0: 0.3, 6: 0.5, 7: 1.4 } }),
  // nace en el suelo, no en el pecho.
  elite_demonic_slam: S('elite_demonic_slam', 20, {
    anchor: 'ground', blend: 'normal', scale: 1.1, phases: { spawn: [0, 7], impact: [8, 14] },
    holds: { 0: 0.3, 7: 0.5, 8: 1.4 } }),
  // onda que se expande desde el suelo.
  elite_elite_shockwave: S('elite_elite_shockwave', 22, {
    anchor: 'ground', scale: 1.15, phases: { spawn: [0, 5], impact: [6, 10] }, holds: { 0: 0.3, 5: 0.5, 6: 1.4 } }),
  // estela de carrera; se apoya en el suelo.
  elite_hell_charge: S('elite_hell_charge', 28, {
    anchor: 'ground', blend: 'normal', scale: 1.0, phases: { spawn: [0, 6], impact: [7, 11] },
    holds: { 0: 0.3, 6: 0.5, 7: 1.4 } }),

  // -------------------------------------------------------------------
  //  ASH STALKER
  // -------------------------------------------------------------------
  // estela de carrera; se apoya en el suelo.
  stalker_ash_dash: S('stalker_ash_dash', 28, {
    anchor: 'ground', blend: 'normal', scale: 1.0, phases: { spawn: [0, 5], impact: [6, 9] },
    holds: { 0: 0.3, 5: 0.5, 6: 1.4 } }),
  // estela de carrera; se apoya en el suelo.
  stalker_ash_step: S('stalker_ash_step', 28, {
    anchor: 'ground', blend: 'normal', scale: 1.0, phases: { spawn: [0, 3], impact: [4, 7] },
    holds: { 0: 0.3, 3: 0.5, 4: 1.4 } }),
  // estallido seco.
  stalker_cinder_burst: S('stalker_cinder_burst', 24, {
    scale: 0.9, phases: { spawn: [0, 7], impact: [8, 13] }, holds: { 0: 0.3, 7: 0.5, 8: 1.4 } }),
  // el humo es gris: en aditivo se lavaria, va en normal.
  stalker_cinder_slash: S('stalker_cinder_slash', 26, {
    blend: 'normal', scale: 0.95, phases: { spawn: [0, 5], impact: [6, 9] }, holds: { 0: 0.3, 5: 0.5, 6: 1.4 } }),

  // -------------------------------------------------------------------
  //  BESTIA ABISAL
  // -------------------------------------------------------------------
  // sostenido: respira mientras el buff dura.
  bestia_abyssal_frenzy: S('bestia_abyssal_frenzy', 14, {
    anchor: 'ground', scale: 1.0, phases: { spawn: [0, 2], loop: [3, 7], fade: [8, 11] },
    holds: { 0: 0.5, 11: 0.8 } }),
  // estela de salto; sigue al cuerpo.
  bestia_abyssal_pounce_trail: S('bestia_abyssal_pounce_trail', 28, {
    blend: 'normal', scale: 0.95, phases: { spawn: [0, 5], impact: [6, 9] }, holds: { 0: 0.3, 5: 0.5, 6: 1.4 } }),
  // rugido: onda ancha.
  bestia_abyssal_roar: S('bestia_abyssal_roar', 18, {
    scale: 1.1, phases: { spawn: [0, 5], impact: [6, 10] }, holds: { 0: 0.3, 5: 0.5, 6: 1.4 } }),
  // una pasada, frena en el frame de contacto.
  bestia_pounce_impact: S('bestia_pounce_impact', 24, {
    scale: 0.85, phases: { spawn: [0, 6], impact: [7, 11] }, holds: { 0: 0.3, 6: 0.5, 7: 1.4 } }),
  // el humo es gris: en aditivo se lavaria, va en normal.
  bestia_savage_claw: S('bestia_savage_claw', 26, {
    blend: 'normal', scale: 0.95, phases: { spawn: [0, 5], impact: [6, 9] }, holds: { 0: 0.3, 5: 0.5, 6: 1.4 } }),

  // -------------------------------------------------------------------
  //  ACOLITO DEL CENIT
  // -------------------------------------------------------------------
  // agarre/atadura sostenida.
  acolito_ash_bind: S('acolito_ash_bind', 14, {
    anchoDeseado: 200, anchor: 'ground', phases: { spawn: [0, 2], loop: [3, 11], fade: [12, 16] },
    holds: { 0: 0.5, 16: 0.8 } }),
  // marca sobre el objetivo.
  acolito_cenith_mark: S('acolito_cenith_mark', 14, {
    altoDeseado: 120, scale: 0.75, phases: { spawn: [0, 2], loop: [3, 7], fade: [8, 11] }, holds: { 0: 0.5, 11: 0.8 } }),
  // viaja repitiendo su fase de vuelo y SALTA a impacto al conectar.
  acolito_cenith_orb: S('acolito_cenith_orb', 20, {
    altoDeseado: 145, scale: 0.7, phases: { spawn: [0, 3], loop: [4, 11], impact: [12, 17] }, holds: { 0: 0.4, 12: 1.2 } }),
  // zona en el suelo; se mantiene mientras hace dano.
  // El suelo maldito hace dano en un radio de 125 px: se dibuja 260 de ancho
  // para que la huella peligrosa y la dibujada coincidan. Antes se escalaba
  // por altura y quedaba un borron rosa mas pequeno que su propia hitbox.
  acolito_cursed_floor: S('acolito_cursed_floor', 16, {
    anchoDeseado: 260, anchor: 'ground', phases: { spawn: [0, 3], loop: [4, 12], fade: [13, 18] },
    holds: { 0: 0.5, 18: 0.8 } }),
  // sostenido: respira mientras el buff dura.
  acolito_demonic_buff: S('acolito_demonic_buff', 14, {
    anchor: 'ground', scale: 1.0, phases: { spawn: [0, 3], loop: [4, 10], fade: [11, 15] },
    holds: { 0: 0.5, 15: 0.8 } }),

  // -------------------------------------------------------------------
  //  CAPITAN CENIZA
  // -------------------------------------------------------------------
  // viaja repitiendo su fase de vuelo y SALTA a impacto al conectar.
  capitan_ash_blade_wave: S('capitan_ash_blade_wave', 20, {
    scale: 0.7, phases: { spawn: [0, 0], loop: [1, 8], impact: [9, 14] }, holds: { 0: 0.4, 9: 1.2 } }),
  // estela de carrera; se apoya en el suelo.
  capitan_ash_teleport_dash: S('capitan_ash_teleport_dash', 28, {
    anchor: 'ground', blend: 'normal', scale: 1.0, phases: { spawn: [0, 6], impact: [7, 11] },
    holds: { 0: 0.3, 6: 0.5, 7: 1.4 } }),
  // zona en el suelo; se mantiene mientras hace dano.
  capitan_cinder_eruption: S('capitan_cinder_eruption', 16, {
    anchor: 'ground', scale: 1.2, phases: { spawn: [0, 2], loop: [3, 11], fade: [12, 16] },
    holds: { 0: 0.5, 16: 0.8 } }),
  // sostenido: respira mientras el buff dura.
  capitan_commanders_mark: S('capitan_commanders_mark', 14, {
    anchor: 'ground', scale: 1.0, phases: { spawn: [0, 3], loop: [4, 9], fade: [10, 13] },
    holds: { 0: 0.5, 13: 0.8 } }),
  // una pasada, frena en el frame de contacto.
  capitan_execution_strike: S('capitan_execution_strike', 24, {
    scale: 0.85, phases: { spawn: [0, 7], impact: [8, 13] }, holds: { 0: 0.3, 7: 0.5, 8: 1.4 } }),

  // -------------------------------------------------------------------
  //  HERCULES (JEFE)
  // -------------------------------------------------------------------
  // carga previa, se corta al liberar.
  herc_divine_charge: S('herc_divine_charge', 16, {
    scale: 0.9, phases: { spawn: [0, 3], loop: [4, 9], fade: [10, 13] }, holds: { 0: 0.5, 13: 0.8 } }),
  // onda que se expande desde el suelo.
  herc_divine_shockwave: S('herc_divine_shockwave', 22, {
    anchor: 'ground', scale: 1.15, phases: { spawn: [0, 6], impact: [7, 12] }, holds: { 0: 0.3, 6: 0.5, 7: 1.4 } }),
  // golpe de jefe: anticipacion larga y frenazo en el contacto.
  herc_god_moment_hercules: S('herc_god_moment_hercules', 18, {
    anchor: 'ground', scale: 1.3, phases: { spawn: [0, 10], impact: [11, 19] },
    holds: { 0: 0.3, 10: 0.5, 11: 1.4 } }),
  // nace en el suelo, no en el pecho.
  herc_herculean_ground_slam: S('herc_herculean_ground_slam', 20, {
    anchor: 'ground', blend: 'normal', scale: 1.1, phases: { spawn: [0, 10], impact: [11, 20] },
    holds: { 0: 0.3, 10: 0.5, 11: 1.4 } }),
  // una pasada, frena en el frame de contacto.
  herc_herculean_leap_impact: S('herc_herculean_leap_impact', 24, {
    scale: 0.85, phases: { spawn: [0, 9], impact: [10, 18] }, holds: { 0: 0.3, 9: 0.5, 10: 1.4 } }),
  // una pasada, frena en el frame de contacto.
  herc_herculean_punch_impact: S('herc_herculean_punch_impact', 24, {
    scale: 0.85, phases: { spawn: [0, 7], impact: [8, 13] }, holds: { 0: 0.3, 7: 0.5, 8: 1.4 } }),
  // sostenido: respira mientras el buff dura.
  herc_hercules_rage: S('herc_hercules_rage', 14, {
    anchor: 'ground', scale: 1.0, phases: { spawn: [0, 3], loop: [4, 10], fade: [11, 15] },
    holds: { 0: 0.5, 15: 0.8 } }),
  // golpe de jefe: anticipacion larga y frenazo en el contacto.
  herc_titan_breaker: S('herc_titan_breaker', 18, {
    anchor: 'ground', scale: 1.3, phases: { spawn: [0, 13], impact: [14, 25] },
    holds: { 0: 0.3, 13: 0.5, 14: 1.4 } }),

  // -------------------------------------------------------------------
  //  ESTADOS DE CENIZA
  // -------------------------------------------------------------------
  // pulso de estado, no pegatina fija.
  estado_ash_mark: S('estado_ash_mark', 12, {
    scale: 0.7, phases: { spawn: [0, 1], loop: [2, 6], fade: [7, 9] }, holds: { 0: 0.5, 9: 0.8 } }),
  // pulso de estado, no pegatina fija.
  estado_cursed: S('estado_cursed', 12, {
    scale: 0.7, phases: { spawn: [0, 1], loop: [2, 6], fade: [7, 9] }, holds: { 0: 0.5, 9: 0.8 } }),
  // pulso de estado, no pegatina fija.
  estado_empowered_enemy: S('estado_empowered_enemy', 12, {
    scale: 0.7, phases: { spawn: [0, 1], loop: [2, 6], fade: [7, 9] }, holds: { 0: 0.5, 9: 0.8 } }),
  // pulso de estado, no pegatina fija.
  estado_stagger_break: S('estado_stagger_break', 12, {
    scale: 0.7, phases: { spawn: [0, 1], loop: [2, 5], fade: [6, 7] }, holds: { 0: 0.5, 7: 0.8 } }),

  // -------------------------------------------------------------------
  //  IMPACTOS DE CALLE CENIZA
  // -------------------------------------------------------------------
  // una pasada, frena en el frame de contacto.
  cc_ash_heavy_impact: S('cc_ash_heavy_impact', 24, {
    altoDeseado: 245, scale: 0.85, phases: { spawn: [0, 3], impact: [4, 7] }, holds: { 0: 0.3, 3: 0.5, 4: 1.4 } }),
  // una pasada, frena en el frame de contacto.
  cc_ash_light_impact: S('cc_ash_light_impact', 24, {
    scale: 0.85, phases: { spawn: [0, 3], impact: [4, 7] }, holds: { 0: 0.3, 3: 0.5, 4: 1.4 } }),
  // una pasada, frena en el frame de contacto.
  cc_claw_impact: S('cc_claw_impact', 24, {
    scale: 0.85, phases: { spawn: [0, 3], impact: [4, 7] }, holds: { 0: 0.3, 3: 0.5, 4: 1.4 } }),
  // una pasada, frena en el frame de contacto.
  cc_demonic_impact: S('cc_demonic_impact', 24, {
    altoDeseado: 210, scale: 0.85, phases: { spawn: [0, 3], impact: [4, 7] }, holds: { 0: 0.3, 3: 0.5, 4: 1.4 } }),
  // una pasada, frena en el frame de contacto.
  cc_divine_heavy_impact: S('cc_divine_heavy_impact', 24, {
    scale: 0.85, phases: { spawn: [0, 3], impact: [4, 7] }, holds: { 0: 0.3, 3: 0.5, 4: 1.4 } }),
  // una pasada, frena en el frame de contacto.
  cc_ground_break: S('cc_ground_break', 24, {
    altoDeseado: 300, scale: 0.85, phases: { spawn: [0, 3], impact: [4, 7] }, holds: { 0: 0.3, 3: 0.5, 4: 1.4 } }),

  // -------------------------------------------------------------------
  //  FAMILIAS UNICAS DEL LOTE v1
  // -------------------------------------------------------------------
  // el humo es gris: en aditivo se lavaria, va en normal.
  chain_lash: S('chain_lash', 13, {
    blend: 'normal', scale: 1.1, phases: { spawn: [0, 2], impact: [3, 5] }, holds: { 0: 0.3, 2: 0.5, 3: 1.4 } }),
  // el humo es gris: en aditivo se lavaria, va en normal.
  chain_spin: S('chain_spin', 13, {
    blend: 'normal', scale: 1.15, phases: { spawn: [0, 2], impact: [3, 5] }, holds: { 0: 0.3, 2: 0.5, 3: 1.4 } }),
  // onda que se expande desde el suelo.
  electric_shockwave: S('electric_shockwave', 11, {
    altoDeseado: 230, anchor: 'ground', scale: 1.15, phases: { spawn: [0, 2], impact: [3, 5] }, holds: { 0: 0.3, 2: 0.5, 3: 1.4 } }),
  // el humo es gris: en aditivo se lavaria, va en normal.
  electric_slash: S('electric_slash', 13, {
    scale: 1.0, phases: { spawn: [0, 1], impact: [2, 4] }, holds: { 0: 0.3, 1: 0.5, 2: 1.4 } }),
  // carga previa, se corta al liberar.
  // Nace EN EL PUNO: socket de mano, sin desplazamiento inventado.
  fist_coil: S('fist_coil', 10, {
    altoDeseado: 100, anchor: 'hand', scale: 0.75, phases: { spawn: [0, 1], loop: [2, 3], fade: [4, 5] },
    holds: { 0: 0.5, 5: 0.8 } }),
  // nace en el suelo, no en el pecho.
  ground_crack: S('ground_crack', 10, {
    altoDeseado: 170, anchor: 'ground', scale: 1.15, phases: { spawn: [0, 1], impact: [2, 4] }, holds: { 0: 0.3, 1: 0.5, 2: 1.4 } }),
  // el humo es gris: en aditivo se lavaria, va en normal.
  infernal_chain: S('infernal_chain', 13, {
    blend: 'normal', scale: 1.1, phases: { spawn: [0, 2], impact: [3, 5] }, holds: { 0: 0.3, 2: 0.5, 3: 1.4 } }),
  // el humo es gris: en aditivo se lavaria, va en normal.
  infernal_slash: S('infernal_slash', 13, {
    scale: 1.0, phases: { spawn: [0, 2], impact: [3, 5] }, holds: { 0: 0.3, 2: 0.5, 3: 1.4 } }),
  // nace en el suelo, no en el pecho.
  thunder_slam: S('thunder_slam', 10, {
    anchor: 'ground', scale: 1.2, phases: { spawn: [0, 1], impact: [2, 4] }, holds: { 0: 0.3, 1: 0.5, 2: 1.4 } }),
  // sostenido: respira mientras el buff dura.
  // Envuelve el CUERPO mientras se transforma, asi que se ancla al pecho y
  // sube y baja con la pose en vez de quedarse clavada a una altura fija.
  wolf_transform: S('wolf_transform', 10, {
    anchor: 'chest', scale: 1.35, phases: { spawn: [0, 1], loop: [2, 3], fade: [4, 5] },
    holds: { 0: 0.5, 5: 0.8 } }),
};

export type FxName = string;
Object.assign(FX,PRODUCTION_FX);
Object.assign(FX,ENEMY_PRODUCTION_FX);
for(const d of Object.values(ENEMY_PRODUCTION_FX)){
 const size=d.anchoDeseado?{width:d.anchoDeseado}:{height:d.altoDeseado};
 d.phaseSizes={spawn:{reference:'loop',...size},loop:{reference:'loop',...size},impact:{reference:'impact',...size},fade:{reference:'impact',...size}};
}

/** Familias que necesita cada personaje jugable (carga selectiva: VRAM). */
export const FX_BY_CHAR: Record<string, string[]> = {
  KIBA: ['kiba_electric_charge', 'kiba_electric_punch_impact', 'kiba_electric_kick_trail',
    'kiba_flash_fang_impact', 'kiba_thunder_rising', 'kiba_volt_breaker',
    'kiba_raijin_dive_impact', 'kiba_lightning_execution', 'kiba_wrath_of_storm',
    'kiba_electrified_status', 'universal_electric_trail', 'universal_electric_impact',
    // Transformacion a lobo: la energia que la envuelve.
    'wolf_transform', 'fist_coil', 'electric_slash', 'electric_shockwave', 'ground_crack', 'thunder_slam'],
  SOREN: ['soren_void_trail', 'soren_void_chain_impact', 'soren_void_mark', 'soren_void_slash',
    'soren_void_collapse', 'soren_crimson_maelstrom', 'soren_ultimate_void',
    'universal_void_trail', 'universal_void_impact',
    // Cadenas: latigazo, giro y remate infernal (lote v1).
    'chain_lash', 'chain_spin', 'infernal_chain', 'infernal_slash'],
  LUNA: ['luna_scarlet_fire_projectile', 'luna_fire_wave', 'luna_fire_explosion',
    'luna_temporal_ring', 'luna_time_mark', 'luna_time_stop_fx', 'luna_temporal_break',
    'luna_frozen_flame', 'luna_temporal_fire_ultimate', 'universal_fire_trail', 'universal_fire_impact'],
  AZAEL: ['azael_divine_projectile', 'azael_divine_impact', 'azael_golden_seal',
    'azael_corrupted_burst', 'azael_broken_halo', 'azael_corrupted_judgment',
    'universal_divine_trail', 'universal_corrupted_trail', 'universal_divine_impact'],
  BRANN: ['universal_heavy_impact'],
};
for (const [id,names] of Object.entries(PRODUCTION_BY_CHAR)) FX_BY_CHAR[id]=[...names];

/** Impactos universales: se cargan SIEMPRE, los usa cualquier golpe. */
export const FX_CORE = [
  'prod_electric_contact','prod_soren_contact','prod_physical_contact','prod_azael_fracture','prod_luna_firebolt','prod_kiba_charge','prod_soren_mark','prod_luna_chrono_field',
  'prod_grab_contact','prod_throw_release','prod_fire_embers','prod_electric_residue','prod_physical_rush',
  'universal_light_impact', 'universal_medium_impact', 'universal_heavy_impact',
  'universal_ground_impact', 'universal_guard_break',
  // Estados: los puede sufrir cualquiera, asi que no dependen del personaje.
  'kiba_electrified_status', 'enemy_freeze_status', 'enemy_curse_mark',
  'luna_time_mark', 'soren_void_mark', 'universal_fire_impact',
  'universal_ice_impact', 'universal_void_impact', 'universal_divine_impact',
  // Estela por defecto cuando un personaje no encaja en otro elemento.
  'universal_ice_trail',
  // Nucleo con cuerpo para los golpes fuertes y remates: el polvo tenue de
  // universal_heavy_impact solo vale de residuo, no de impacto entero.
  'cc_ash_heavy_impact', 'cc_ground_break',
];

/**
 * Estado -> familia animada y cada cuantos frames PULSA. No es una pegatina
 * fija encima del cuerpo: aparece, se apaga y vuelve, que es como se lee que
 * algo sigue activo sin tapar el combate.
 */
export const FX_STATUS: Record<string, { fam: string; cada: number; escala: number }> = {
  electrified: { fam: 'prod_kiba_charge', cada: 42, escala: 0.55 },
  frozen: { fam: 'enemy_freeze_status', cada: 30, escala: 0.8 },
  cursed: { fam: 'prod_soren_mark', cada: 54, escala: 0.7 },
  timeMarked: { fam: 'prod_luna_chrono_field', cada: 60, escala: 0.22 },
  voidMarked: { fam: 'prod_soren_mark', cada: 60, escala: 0.7 },
  burning: { fam: 'prod_fire_embers', cada: 36, escala: 0.45 },
  // Estos dos NO tenian representacion: el jugador sufria el estado sin ver
  // nada. 'slowed' marca al que arrastra los pies; 'bound' es una atadura, asi
  // que pulsa mas seguido para que se lea que te estan sujetando AHORA.
  slowed: { fam: 'prod_luna_chrono_field', cada: 48, escala: 0.2 },
  bound: { fam: 'prod_soren_mark', cada: 26, escala: 0.85 },
};

/**
 * FX de enemigos. Se cargan AL ENTRAR EN UN NIVEL (no en Boot): son 13
 * familias que solo hacen falta cuando hay enemigos en pantalla.
 */
export const FX_ENEMIES = [
  'prod_void_portal','prod_luna_firebolt',
  'enemy_infernal_rune', 'enemy_heavy_ground_slam', 'enemy_summoning_portal',
  'enemy_buff_aura', 'enemy_magic_shield', 'enemy_curse_mark', 'enemy_cursed_fire',
  'enemy_freeze_status', 'enemy_ice_floor', 'enemy_ice_shard', 'enemy_divine_spear',
  'enemy_divine_lightning', 'enemy_void_hand',
];

/** Proyectil animado por enemigo. Sin entrada = sigue con el orbe procedural. */
export const FX_PROYECTIL: Record<string, string> = {
  oracleVoid: 'enemy_divine_spear',
  oracle: 'enemy_divine_spear',
  priest: 'enemy_divine_spear',
  archer: 'enemy_divine_spear',
  ashpriest: 'prod_luna_firebolt',
  acolyte: 'enemy_ice_shard',
  siren: 'enemy_ice_shard',
};

// =====================================================================
//  LOTE DE CALLE DE CENIZA (nivel 1): un juego de poderes POR ENEMIGO.
//
//  Hasta ahora todos los enemigos compartian seis efectos de 4 frames
//  (fire/electric/frost/curse/ward/portal). Con esto cada uno ataca con lo
//  suyo: el demonio zarpa ceniza, el acechador deja estela de carrera, la
//  bestia salta, el acolito siembra suelo maldito y el capitan ordena.
// =====================================================================

/**
 * SUSTITUIDAS. Lote de Calle de Ceniza, de los ZIP antiguos.
 *
 * El bucle de ENEMY_PROFILES (mas abajo) sobrescribe tell/release/impact/
 * proyectil de los 48 enemigos con las familias `prod_enemy_*` de produccion,
 * asi que ninguna de estas se dibuja ya. Tampoco se cargan: `fxDeKits` lee
 * FX_ENEMY_KIT DESPUES de esa sobrescritura.
 *
 * Esta lista se conserva como RESPALDO y referencia del lote, no como ruta
 * activa. Nadie la importa; no borrar sin comprobar antes que ningun nivel la
 * necesite para un enemigo sin perfil de produccion.
 */
export const FX_CENIZA = [
  'dem_ash_claw', 'dem_ash_impact', 'dem_frenzy_flash',
  'stalker_ash_dash', 'stalker_ash_step', 'stalker_cinder_slash', 'stalker_cinder_burst',
  'bestia_abyssal_pounce_trail', 'bestia_pounce_impact', 'bestia_abyssal_roar',
  'bestia_savage_claw', 'bestia_abyssal_frenzy',
  'acolito_cenith_orb', 'acolito_cenith_mark', 'acolito_demonic_buff',
  'acolito_cursed_floor', 'acolito_ash_bind',
  'elite_demonic_slam', 'elite_hell_charge', 'elite_armor_break_pulse', 'elite_elite_shockwave',
  'capitan_commanders_mark', 'capitan_ash_blade_wave', 'capitan_cinder_eruption',
  'capitan_ash_teleport_dash', 'capitan_execution_strike',
  'cc_ash_light_impact', 'cc_ash_heavy_impact', 'cc_demonic_impact',
  'cc_claw_impact', 'cc_divine_heavy_impact', 'cc_ground_break',
  'estado_ash_mark', 'estado_cursed', 'estado_empowered_enemy', 'estado_stagger_break',
];

/** Familias de Hercules. Solo se cargan cuando empieza SU pelea. */
export const FX_HERCULES_SET = [
  'prod_hercules_slam',
  'herc_herculean_punch_impact', 'herc_herculean_ground_slam', 'herc_divine_shockwave',
  'herc_herculean_leap_impact', 'herc_divine_charge', 'herc_hercules_rage',
  'herc_titan_breaker', 'herc_god_moment_hercules',
];

/**
 * Poder animado por enemigo, repartido en las FASES de su kit tactico:
 *   tell    anticipacion (frame 0). Avisa de que viene; no hace dano.
 *   release liberacion (frame = windup). Sale el golpe.
 *   impact  lo que se dibuja cuando CONECTA de verdad, no cuando se lanza.
 *   zona    para los kits de tipo 'hex', que dejan suelo peligroso.
 *   proyectil para 'volley': viaja animado en vez de como orbe procedural.
 */
export interface FxKitEnemigo {
  tell?: string; release?: string; impact?: string; zona?: string; proyectil?: string;
}

export const FX_ENEMY_KIT: Record<string, FxKitEnemigo> = {
  demon:   { tell: 'dem_frenzy_flash',        release: 'dem_ash_claw',           impact: 'dem_ash_impact' },
  stalker: { tell: 'stalker_cinder_burst',    release: 'stalker_ash_dash',       impact: 'cc_claw_impact' },
  beast:   { tell: 'bestia_abyssal_frenzy',   release: 'bestia_savage_claw',     impact: 'bestia_pounce_impact' },
  acolyte: { tell: 'acolito_cenith_mark',     release: 'acolito_cenith_orb',     impact: 'cc_demonic_impact',
             zona: 'acolito_cursed_floor',    proyectil: 'acolito_cenith_orb' },
  brute:   { tell: 'elite_hell_charge',       release: 'elite_demonic_slam',     impact: 'cc_ground_break' },
  warden:  { tell: 'capitan_commanders_mark', release: 'acolito_demonic_buff',   impact: 'cc_ash_heavy_impact' },
  widow:   { tell: 'bestia_abyssal_frenzy',   release: 'bestia_abyssal_pounce_trail', impact: 'cc_claw_impact' },
  jailer:  { tell: 'elite_armor_break_pulse', release: 'chain_spin',             impact: 'cc_ash_heavy_impact' },
  siren:   { tell: 'acolito_cenith_mark',     release: 'capitan_ash_blade_wave', impact: 'cc_demonic_impact',
             proyectil: 'capitan_ash_blade_wave' },
};

for(const [id,p] of Object.entries(ENEMY_PROFILES)){
  FX_PROYECTIL[id]=p.projectile;
  FX_ENEMY_KIT[id]={...FX_ENEMY_KIT[id],tell:p.normal,release:p.normal,impact:p.normal,proyectil:p.projectile,...(p.zone?{zona:p.zone}:{})};
}

/**
 * Hercules: una familia por TECNICA, no un "golpe generico de jefe". El
 * descenso, el quebrantador y la fractura se leen distintos porque LO SON.
 */
export const FX_HERCULES: Record<string, string> = {
  titanDescent: 'prod_hercules_slam',
  breaker: 'prod_hercules_slam',
  abyssFault: 'prod_hercules_slam',
  combo: 'prod_enemy_hercules_punch',
  combo4: 'prod_enemy_hercules_punch',
  slam: 'prod_hercules_slam',
  slam2: 'prod_hercules_slam',
  titanQuake: 'prod_hercules_slam',
};

/** Cambio de fase y momento de dios del titan. */
export const FX_HERCULES_FASE = 'prod_enemy_hercules_punch';
export const FX_HERCULES_GOD = 'prod_hercules_slam';

/**
 * Familias que hacen falta para un conjunto de enemigos. Se usa para cargar
 * SOLO lo que ese nivel va a mostrar: el lote de Calle de Ceniza son 36
 * atlas y no tiene sentido tenerlos en VRAM en un nivel donde no sale
 * ningun demonio de ceniza.
 */
export function fxDeKits(ids: Iterable<string>): string[] {
  const out = new Set<string>();
  for (const id of ids) {
    for (const family of enemyFxFamilies(id)) out.add(family);
    const k = FX_ENEMY_KIT[id];
    if (!k) continue;
    for (const f of [k.tell, k.release, k.impact, k.zona, k.proyectil]) if (f) out.add(f);
  }
  return [...out];
}

// =====================================================================
//  RECETAS DE IMPACTO: un golpe es una COMPOSICION, no una imagen.
//
//  POR QUE
//  Medido sobre los atlas: `universal_heavy_impact` aporta en pantalla menos
//  que `universal_light_impact` (8,8 frente a 12,4 en luz efectiva) y su arte
//  son motas de polvo tenues sin silueta. El golpe mas fuerte del juego se
//  leia como mas flojo que el mas suave: la jerarquia estaba invertida, y de
//  ahi la falta de peso.
//
//  Ese polvo NO es malo: es un buen RESIDUO. Lo que no es, es un impacto
//  entero. Asi que en vez de sustituir arte se compone en capas, que es como
//  se construye un golpe con peso:
//
//      NUCLEO    destello brillante en el contacto, aditivo, instantaneo.
//      ESCOMBRO  materia que sale despedida, mezcla normal, unos ms despues.
//      POLVO     residuo bajo y lento, cierra el golpe.
//
//  Cada capa entra con su propio retraso, asi que el ojo lee nacimiento,
//  expansion y disipacion en vez de una estampa que aparece y se va.
// =====================================================================

export interface CapaFx {
  fam: string;
  phase?:keyof FxPhases;
  /** ms desde el contacto. Lo que separa el destello del escombro. */
  retraso?: number;
  escala?: number;
  tint?: number;
  blend?: FxBlend;
  anchor?: FxAnchor;
  offset?: [number, number];
  alpha?: number;
  /** Ajuste de profundidad respecto a la capa base. */
  depth?: number;
}

/** Tintes por elemento para reusar un mismo nucleo sin duplicar texturas. */
export const TINTE = {
  electrico: 0x8fd4ff, fuego: 0xffb066, hielo: 0xbfe9ff,
  vacio: 0xc49bff, divino: 0xffe9a8, ceniza: 0xff9a66, neutro: 0xffffff,
} as const;

export const FX_RECETAS: Record<string, CapaFx[]> = {
  // --- GOLPE LIGERO: solo destello. Debe leerse rapido y no tapar nada.
  golpe_ligero: [
    { fam: 'universal_light_impact', escala: 0.8 },
  ],
  // --- GOLPE MEDIO: destello + un poco de escombro.
  golpe_medio: [
    { fam: 'universal_medium_impact', escala: 0.95 },
    { fam: 'universal_heavy_impact', retraso: 45, escala: 0.8, blend: 'normal', alpha: 0.85 },
  ],
  // --- GOLPE FUERTE: nucleo con cuerpo, escombro y polvo al suelo.
  //     El nucleo sale de cc_ash_heavy_impact, que si tiene centro brillante
  //     y puas radiales; el polvo tenue queda de residuo, que es su papel.
  golpe_fuerte: [
    { fam: 'cc_ash_heavy_impact', escala: 1.0, tint: TINTE.neutro },
    { fam: 'universal_heavy_impact', retraso: 55, escala: 1.15, blend: 'normal', alpha: 0.9 },
    { fam: 'universal_ground_impact', retraso: 90, escala: 0.9, blend: 'normal',
      anchor: 'ground', alpha: 0.7, depth: -2, offset: [0, 40] },
  ],
  // --- REMATE: lo mismo con mas cuerpo y una onda baja que lo asienta.
  golpe_remate: [
    { fam: 'cc_ground_break', escala: 1.25 },
    { fam: 'universal_heavy_impact', retraso: 50, escala: 1.35, blend: 'normal', alpha: 0.95 },
    { fam: 'universal_ground_impact', retraso: 85, escala: 1.2, blend: 'normal',
      anchor: 'ground', alpha: 0.8, depth: -2, offset: [0, 40] },
  ],
  // --- IMPACTOS ELEMENTALES: el elemento manda y el escombro le da peso.
  golpe_electrico: [
    { fam: 'universal_electric_impact', escala: 1.0 },
    { fam: 'universal_heavy_impact', retraso: 60, escala: 0.95, blend: 'normal', alpha: 0.75 },
  ],
  golpe_fuego: [
    { fam: 'universal_fire_impact', escala: 1.0 },
    { fam: 'universal_heavy_impact', retraso: 60, escala: 1.0, blend: 'normal', alpha: 0.8 },
  ],
  golpe_hielo: [
    { fam: 'universal_ice_impact', escala: 1.0 },
    { fam: 'universal_heavy_impact', retraso: 60, escala: 0.9, blend: 'normal', alpha: 0.7 },
  ],
  golpe_vacio: [
    { fam: 'universal_void_impact', escala: 1.05 },
    { fam: 'universal_heavy_impact', retraso: 60, escala: 0.95, blend: 'normal', alpha: 0.7 },
  ],
  golpe_divino: [
    { fam: 'universal_divine_impact', escala: 1.05 },
    { fam: 'universal_heavy_impact', retraso: 60, escala: 1.0, blend: 'normal', alpha: 0.8 },
  ],
};

// ---------------------------------------------------------------------
//  RESIDUOS. Para cuando el nucleo del impacto YA lo pone otra cosa.
//
//  Un proyectil con fases propias ya estalla con su fase `impact`, que es del
//  mismo dibujo y del mismo color que su viaje: la continuidad esta
//  garantizada. Si encima se lanzara una receta completa, se dibujaria un
//  SEGUNDO nucleo con otro tono (una llama roja terminando en un fogonazo
//  amarillo) y el ojo lee dos cosas distintas. Aqui solo van las capas que
//  cierran el golpe: brasas, escombro y polvo.
// ---------------------------------------------------------------------
export const FX_RESIDUOS: Record<string, CapaFx[]> = {
  residuo_fuego: [
    { fam: 'prod_fire_embers', retraso: 25, escala:.8, blend:'normal' },
    { fam: 'universal_heavy_impact', retraso: 50, escala: 0.9, blend: 'normal', alpha: 0.85, tint: TINTE.fuego },
    { fam: 'universal_ground_impact', retraso: 110, escala: 0.7, blend: 'normal',
      anchor: 'ground', alpha: 0.55, depth: -2, offset: [0, 46] },
  ],
  residuo_electrico: [
    { fam: 'universal_heavy_impact', retraso: 50, escala: 0.85, blend: 'normal', alpha: 0.75, tint: TINTE.electrico },
  ],
  residuo_vacio: [
    { fam: 'universal_heavy_impact', retraso: 55, escala: 0.85, blend: 'normal', alpha: 0.7, tint: TINTE.vacio },
  ],
};
Object.assign(FX_RECETAS, FX_RESIDUOS);
// Production contacts own the bright nucleus and the drawn fragmentation.
// No legacy explosion is layered over them. Ice remains in the legacy set
// until a dedicated, reviewed frozen-state drawing replaces it.
Object.assign(FX_RECETAS,{
 golpe_ligero:[{fam:'prod_physical_contact',escala:.48}],
 golpe_medio:[{fam:'prod_physical_contact',escala:.65}],
 golpe_fuerte:[{fam:'prod_physical_contact'}],
 golpe_remate:[{fam:'prod_physical_contact',escala:1.25}],
 golpe_electrico:[{fam:'prod_electric_contact'}],
 golpe_vacio:[{fam:'prod_soren_contact'}],
 golpe_divino:[{fam:'prod_azael_fracture',phase:'impact'}],
 golpe_fuego:[{fam:'prod_luna_firebolt',phase:'impact',escala:1.3}],
 residuo_fuego:[{fam:'prod_fire_embers',escala:.65,retraso:25,blend:'normal'}],
 residuo_electrico:[{fam:'prod_electric_residue',escala:.6,anchor:'ground',retraso:30}],
 residuo_vacio:[],
});

/** Todas las familias que usa alguna receta: para la carga selectiva. */
export const FX_DE_RECETAS = [...new Set(
  Object.values(FX_RECETAS).flat().map((c) => c.fam),
)];

// ---------------------------------------------------------------------
//  Medidas reales de cada atlas, para poder pedir alturas en px.
// ---------------------------------------------------------------------
let PICOS: Record<string, [number, number]> = {};
let FRAME_BOUNDS:Record<string,[number,number][]>={};

/** Lo llama Boot con public/assets/fx/fx-manifest.json ya cargado. */
export function cargarMedidasFx(datos: unknown): void {
  const d = datos as { familias?: Record<string, { pico?: [number, number];frameBounds?:[number,number][] }> } | undefined;
  PICOS = {};
  FRAME_BOUNDS={};
  for (const [k, v] of Object.entries(d?.familias ?? {})) if (v.pico) PICOS[k] = v.pico;
  for (const [k,v] of Object.entries(d?.familias??{}))if(v.frameBounds)FRAME_BOUNDS[k]=v.frameBounds;
}

/** Alto real del dibujo mas grande de la familia, en px del atlas. */
export const picoAlto = (fam: string): number => PICOS[fam]?.[1] ?? 0;
/** Ancho real del dibujo mas grande de la familia, en px del atlas. */
export const picoAncho = (fam: string): number => PICOS[fam]?.[0] ?? 0;
export function picoFase(fam:string,range:[number,number]|undefined,axis:0|1):number{
 const bounds=FRAME_BOUNDS[fam];if(!bounds||!range)return axis===0?picoAncho(fam):picoAlto(fam);
 return Math.max(1,...bounds.slice(range[0],range[1]+1).map(b=>b[axis]));
}
