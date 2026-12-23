import { superBegin, superBeat } from '../core/SuperFX';
import { TICK } from '../config/gameConfig';
import { scaleBox, Timeline, tlPick } from '../config/kibaFrames';
import { Box, HitLevel, KibaState, RelBox } from '../config/types';
import type { VividMoveId } from '../vividity/moves';
import type { Fighter, WorldCtx } from '../core/Fighter';
import type { SpriteRig } from '../core/SpriteRig';
import type { Action } from '../config/controls';
import type { PoseFx, TechSet } from '../config/techs';
import type { WeaponDef } from '../data/weapons';

// =====================================================================
//  ESPECIALES Y SUPERS DE KIBA — todo dato + reglas de cada movimiento.
//  Tiempos en frames de sim @60Hz, velocidades px/s, cajas definidas a escala 0.5
//  y reescaladas por scaleBox (misma escala global que los sprites).
//  La electricidad es SIEMPRE azul (Effects usa tintes azules).
// =====================================================================

export type SorenMoveId = 'VOID_CHAIN_PULL' | 'CRIMSON_MAELSTROM' | 'SOREN_ULTIMATE';
export type KibaMoveId = 'FLASH_FANG' | 'THUNDER_RISING' | 'VOLT_BREAKER' | 'RAIJIN_DIVE' | 'LIGHTNING_EXECUTION' | 'WRATH_OF_THE_STORM';
export type TechMoveId = 'GRAB' | 'RUN_ATTACK' | 'LAUNCHER' | 'GROUND_ATTACK' | 'AIR_ATTACK' | 'AIR_FOLLOW' | 'AIR_STORM' | 'AIR_DIVE' | 'WEAPON_SWING' | 'WEAPON_THROW' | 'PICK_UP' | 'VICTORY' | 'SEISMIC_SLAM' | 'HEAVY_CARRY' | 'AIR_KICK';
export type WolfMoveId = 'WOLF_RUSH' | 'WOLF_HOWL' | 'WOLF_CRUSH' | 'WOLF_DIVE';
export type MoveId = KibaMoveId | SorenMoveId | TechMoveId | WolfMoveId | VividMoveId;

/** Tabla única de hitstop (frames). Normal ligero < medio < especial notable < final de super. */
export const HITSTOP = { light: 3, medium: 5, heavy: 6, normalFinisher: 12, special: 7, superHit: 3, superFinal: 13 };

/** Medidores. Energía: se regenera sola y con golpes. Super: solo con combate. */
export const METER = {
  energyMax: 100,
  energyRegenPerSec: 7, // sin golpear tarda ~14 s en llenarse
  energyPerHit: 2.5, // + damage * energyPerDamage
  energyPerDamage: 0.35,
  superMax: 100,
  superPerDamageDealt: 1.25,
  superPerDamageTaken: 1.0,
};

/** Coste por movimiento (afinable). */
export const COST = {
  VOID_CHAIN_PULL: 22,
  CRIMSON_MAELSTROM: 38,
  FLASH_FANG: 20,
  THUNDER_RISING: 20,
  VOLT_BREAKER: 35,
  RAIJIN_DIVE: 25,
  LIGHTNING_EXECUTION: 50, // media barra de super
  WRATH_OF_THE_STORM: 100, // barra llena
} as const;

export interface HitSpec {
  damage: number; hitstun: number; hitstop: number;
  kbX: number; kbY: number;
  knockdown?: boolean; level: HitLevel; shake: [number, number];
  radial?: boolean;
  /** Golpe contra enemigos TUMBADOS (ataques de suelo). */
  ground?: boolean;
  /** Golpe de SUPER: feedback propio (config/feedback.ts → FEEDBACK.super*). */
  super?: boolean;
}

/** Lo que un movimiento necesita ver de Kiba (evita dependencia circular con Kiba.ts). */
export interface MoveHost {
  /** Cota de la superficie que pisa (plataformas de campaña): los efectos de suelo nacen ahí. */
  readonly baseZ: number;
  /** Elemento de sus ondas en el suelo (Kiba.waveElement). */
  readonly waveElement: import('../core/Effects').WaveElement;
  /**
   * Punto de anclaje del frame que se dibuja AHORA (mano, pecho, pie, arma).
   * Una tecnica lo usa para que su poder nazca donde lo genera el cuerpo en
   * vez de en un desplazamiento fijo que solo cuadra en una pose.
   * null = ese frame no tiene medido ese punto.
   */
  socket(n: import('../core/Sockets').SocketName): { x: number; y: number } | null;
  socketAt?(frameId:string,n:import('../core/Sockets').SocketName):{x:number;y:number}|null;
  /** Lanza un proyectil del jugador con FX animado por fases. */
  spawnProjectile?(o: { x: number; y: number; z: number; dir: 1 | -1; speed: number; dmg: number;
    fx?: string; tint?: number; fire?: boolean; blue?: boolean; label?: string; size?: number; life?: number }): void;
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  facing: 1 | -1; invuln: number; hitstop: number; hidden: boolean; depthBias: number;
  hitList: Set<Fighter>;
  /** Luchadores alcanzados por el golpe actual del movimiento (lo rellena onHitConnected). */
  victims: Fighter[];
  readonly airPartner?: Fighter | null;
  world: WorldCtx; rig: SpriteRig;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  md: Record<string, any>;
  axis(): { x: number; y: number };
  strike(rel: RelBox, spec: HitSpec, id: string): void;
  strikeBox(box: Box, y: number, spec: HitSpec, id: string): void;
  stepMove(dt: number): void;
  reposition(x:number,y:number):void;
  bodyHalfW?:number;
  clampX(x: number): number;
  // --- técnicas comunes (Techs.ts)
  techs: TechSet;
  /** Pose procedural que el movimiento aplica al sprite este tick (rotación/desplazamiento; la ESCALA no cambia). */
  pfx: PoseFx;
  weapon: { def: WeaponDef; dur: number } | null;
  weaponN: number;
  weaponHit(): void;
  consume(a: Action): boolean;
  /** ¿Está pulsada (en el buffer) sin consumirla? Para decidir antes de gastar energía. */
  pressed?(a: Action): boolean;
  /** Marca a un rival lanzado como objetivo de persecución aérea. */
  markChase?(f: Fighter): void;
  /** Salta tras el rival marcado a la altura de su trayectoria. false = no hay a quién perseguir. */
  chaseJump?(): boolean;
  spendEnergy?(cost: number): boolean;
  charId: string;
  gravMul: number;
  attachmentFor?(frameId: string): { x: number; height: number } | null;
}

export interface MoveDef {
  id: MoveId;
  label: string;
  state: KibaState;
  meter: 'energy' | 'super';
  cost: number;
  /** Frames de crossfade entre poses (0 = corte seco). */
  blend: number;
  start(k: MoveHost): void;
  tick(k: MoveHost, f: number): void;
  pose(k: MoveHost, f: number): string;
  done(k: MoveHost, f: number): boolean;
  /** ¿Se puede cancelar el recovery hacia mover/saltar? */
  canMoveCancel?(k: MoveHost, f: number): boolean;
  /** ¿Se puede continuar con el combo normal (ATTACK_1)? */
  canAttackCancel?(k: MoveHost, f: number): boolean;
  /** Solo supers: fase de recuperación tras el movimiento. */
  recovery?: { frames: number; pose(f: number): string };
  /** Hook cuando uno de sus golpes conecta. */
  onHit?(k: MoveHost): void;
  /**
   * Se llama SIEMPRE que la tecnica termina, acabe bien o se interrumpa
   * (aturdimiento, derribo, cambio de escena, muerte). Es donde se sueltan
   * los FX que la tecnica dejo pegados al cuerpo. Sin esto, una carga en la
   * mano cortada a la mitad se quedaba girando eternamente sobre el
   * personaje, porque un efecto en bucle no termina solo.
   */
  end?(k: MoveHost): void;
}

const approach = (v: number, t: number, d: number) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
const BLUE = 0x5aa9ff;
const BLUE_L = 0x9fd8ff;
const B = scaleBox;
const mid = (k: MoveHost, h = 110) => k.y - k.z - h;
type Foe = Fighter;
const foes = (k: MoveHost): Foe[] => k.world.fighters.filter((f) => f.team === 'enemy' && !f.dead);

// ---------------------------------------------------------------------
//  Arte NUEVO (hojas de especiales). Cada movimiento es una LÍNEA DE TIEMPO de frames: los golpes, el movimiento y los VFX
//  se disparan en el frame de sim en que el PNG correspondiente empieza a mostrarse (nada se anticipa al dibujo).
// ---------------------------------------------------------------------
const tlf = (pack: string, at: number[]): Timeline => at.map((f, i) => [`k_${pack}_${i + 1}`, f] as [string, number]);

// ---------------------------------------------------------------------
//  FLASH FANG — volteo eléctrico (f3) → patada (f4) → aterrizaje → puñetazo final que derriba (f7).
//   f1 0 | f2 4 | f3 7 | f4 11 (patada activa 11-15) | f5 16 | f6 20 | f7 25 (puñetazo activo 25-28) | f8 30
// ---------------------------------------------------------------------
const FF = {
  total: 40, dashFrom: 4, dashTo: 15, speed: 1350,
  tl: tlf('flash', [0, 4, 7, 11, 16, 20, 25, 30]),
  kickAt: 11, kickEnd: 16, punchAt: 25, punchEnd: 29,
  kick: { damage: 7, hitstun: 36, hitstop: HITSTOP.special, kbX: 90, kbY: 0, level: 'medium', shake: [4, 7] } as HitSpec,
  punch: { damage: 11, hitstun: 44, hitstop: HITSTOP.normalFinisher, kbX: 640, kbY: 320, knockdown: true, level: 'finisher', shake: [10, 12] } as HitSpec,
  kickBox: B({ x: 10, w: 230, y: 20, h: 240 }),
  punchBox: B({ x: 20, w: 250, y: 50, h: 190 }),
};
const FLASH_FANG: MoveDef = {
  id: 'FLASH_FANG', label: 'Flash Fang', state: 'SPECIAL', meter: 'energy', cost: COST.FLASH_FANG, blend: 1,
  start(k) {
    k.md = { connected: false, f: 0 };
    const ax = k.axis();
    if (ax.x !== 0) k.facing = ax.x > 0 ? 1 : -1;
    k.vx = 0; k.vy *= 0.2;
    k.world.effects.arcs(k.x, mid(k, 50), 3, 60);
  },
  tick(k, f) {
    const d = k.md; d.f = f;
    const ax = k.axis();
    if (f === FF.dashFrom) { k.world.effects.glow(k.x, mid(k, 90), 220, 160); k.world.cam.hit(2, 4, k.facing); k.world.sfx.play('whoosh_heavy'); }
    if (f >= FF.dashFrom && f <= FF.dashTo && !d.connected) {
      k.vx = k.facing * FF.speed * Math.min(1, 0.3 + (f - FF.dashFrom) * 0.18);
      k.vy = ax.y * 120;
      if (f % 2 === 1) k.rig.afterimage(BLUE, 0.5, 190);
      k.world.effects.streaks(k.x, mid(k, 0), k.facing, 1, 240);
    } else if (f >= 22 && f <= 27) { // paso corto hacia el rival para el puñetazo final
      k.vx = k.facing * (d.connected ? 70 : 300) * (1 - (f - 22) / 7); k.vy = approach(k.vy, 0, 9000 * TICK);
    } else {
      k.vx = approach(k.vx, 0, 10000 * TICK); k.vy = approach(k.vy, 0, 9000 * TICK);
    }
    // ESTELA QUE SIGUE EL ARCO: en vez de un dibujo fijo delante, se siembran
    // tres segmentos a lo largo del recorrido real de la pierna (de abajo-atras
    // a arriba-delante) durante los frames activos. Se ve un barrido, no una
    // calcomania pegada al aire.
    if (f === FF.kickAt) {
      k.md.kickArc=k.world.fx?.attach('prod_kiba_kick_cel',k,
        {anchor:'foot',depth:k.y+26,followMs:80,durationMs:210,maxDurationMs:500});
    }
    if (f === FF.kickAt) {
      k.world.sfx.play('flashKick'); k.hitList.clear(); k.world.effects.streaks(k.x, mid(k, 90), k.facing, 1, 260); }
    if (f >= FF.kickAt && f < FF.kickEnd) k.strike(FF.kickBox, FF.kick, 'FLASH_FANG');
    if (f === FF.punchAt) { k.world.sfx.play('flashPunch');
      k.md.punchStroke=k.world.fx?.attach('prod_kiba_combo', k, {anchor:'hand',durationMs:150,followMs:50,depth:k.y+28}); }
    if (f === FF.punchAt - 1) { k.hitList.clear(); k.world.effects.glow(k.x + k.facing * 90, mid(k, 130), 260, 200); k.world.sfx.play('whoosh_heavy'); }
    if (f >= FF.punchAt && f < FF.punchEnd) k.strike(FF.punchBox, FF.punch, 'FLASH_FANG_PUNCH');
  },
  onHit(k) {
    const d = k.md; d.connected = true;
    const f = (d.f as number) ?? 0;
    if (f < FF.punchAt) k.vx = 0; // la patada frena el dash en seco
    else { k.world.cam.hit(9, 12, k.facing); k.world.effects.shock(k.x + k.facing * 150, (k.y - k.baseZ), 1); }
  },
  pose: (_k, f) => tlPick(FF.tl, f),
  done: (_k, f) => f >= FF.total - 1,
  canMoveCancel: (_k, f) => f >= 34,
  canAttackCancel: (_k, f) => f >= 32,
};

// ---------------------------------------------------------------------
//  THUNDER RISING — combate en el suelo: barrido ×2, giro ×2, patada baja, patada final eléctrica (más fuerte).
//   t1 0 | t2 4 | t3 7 | t4 10 | t5 13 | t6 16 | t7 19 | t8 22 | t9 27 | t10 32
//  Golpe i activo desde el frame en que su pose empieza (cajas sobre las piernas, según la pose).
// ---------------------------------------------------------------------
interface TRHit { at: number; len: number; box: RelBox; spec: HitSpec }
const trSpec = (damage: number, hitstop = 2): HitSpec => ({ damage, hitstun: 28, hitstop, kbX: 25, kbY: 0, level: 'medium', shake: [1, 3] });
const TR = {
  total: 42,
  tl: tlf('thunder', [0, 4, 7, 10, 13, 16, 19, 22, 27, 32]),
  hits: [
    { at: 7, len: 2, box: B({ x: 0, w: 210, y: 0, h: 80 }), spec: trSpec(2) },        // t3: barrido bajo
    { at: 10, len: 2, box: B({ x: 0, w: 215, y: 0, h: 85 }), spec: trSpec(2) },       // t4: barrido bajo (arco)
    { at: 13, len: 2, box: B({ x: -70, w: 270, y: 80, h: 150 }), spec: trSpec(3) },   // t5: giro alto
    { at: 16, len: 2, box: B({ x: -80, w: 290, y: 60, h: 190 }), spec: trSpec(3) },   // t6: giro alto 2
    { at: 19, len: 2, box: B({ x: 10, w: 220, y: 0, h: 100 }), spec: trSpec(3) },     // t7: patada baja
    { at: 22, len: 3, box: B({ x: 20, w: 320, y: 40, h: 170 }),                       // t8: patada final con rayo
      spec: { damage: 8, hitstun: 44, hitstop: HITSTOP.normalFinisher, kbX: 420, kbY: 480, knockdown: true, level: 'finisher', shake: [10, 12] } },
  ] as TRHit[],
};
const THUNDER_RISING: MoveDef = {
  id: 'THUNDER_RISING', label: 'Thunder Rising', state: 'SPECIAL', meter: 'energy', cost: COST.THUNDER_RISING, blend: 1,
  start(k) {
    k.md = { f: 0 };
    const ax = k.axis();
    if (ax.x !== 0) k.facing = ax.x > 0 ? 1 : -1;
    k.vx = 0; k.vy = 0;
    k.world.effects.arcs(k.x, mid(k, 40), 3, 60);
  },
  tick(k, f) {
    k.md.f = f; k.vy = 0;
    // avance suave durante el combo (los giros ganan terreno; el final cierra la distancia)
    const adv = f >= 4 && f < 26 ? 120 + (f >= 19 ? 60 : 0) : 0;
    k.vx = adv ? approach(k.vx, k.facing * adv, 4000 * TICK) : approach(k.vx, 0, 6000 * TICK);
    if (f === 7) { k.world.effects.dust(k.x, (k.y - k.baseZ), 3, 30); k.world.sfx.play('whoosh');
      k.md.riseStroke=k.world.fx?.attach('prod_kiba_launcher',k,{anchor:'foot',durationMs:280,followMs:120,depth:k.y+20}); }
    for (const h of TR.hits) {
      if (f === h.at) { k.world.sfx.play('thunderKick'); k.hitList.clear(); if (h.spec.knockdown) { k.world.effects.glow(k.x + k.facing * 110, mid(k, 90), 280, 200); k.world.effects.arcs(k.x + k.facing * 100, mid(k, 90), 5, 90); k.world.sfx.play('whoosh_heavy'); } }
      if (f >= h.at && f < h.at + h.len) k.strike(h.box, h.spec, 'THUNDER_RISING');
    }
    if (f % 3 === 0 && f >= 4 && f < 27) k.rig.afterimage(BLUE, 0.3, 150);
  },
  onHit(k) { if ((k.md.f as number) >= 22) { k.world.cam.hit(8, 10, k.facing); k.world.effects.shock(k.x + k.facing * 150, (k.y - k.baseZ), 0.9); } },
  pose: (_k, f) => tlPick(TR.tl, f),
  done: (_k, f) => f >= TR.total - 1,
  canMoveCancel: (_k, f) => f >= 34,
  canAttackCancel: (_k, f) => f >= 30,
};

// ---------------------------------------------------------------------
//  VOLT BREAKER — puñetazo pesado al suelo.
//   v1 0 | v2 4 | v3 9 | v4 12 (el puño TOCA el suelo: daño + hitstop + temblor + onda) | v5 15 (descarga completa: rayos/arcos) | v6 23
// ---------------------------------------------------------------------
const VB = {
  total: 36, contactAt: 12, burstAt: 15, active: 6, invulnUntil: 14,
  tl: tlf('volt', [0, 4, 9, 12, 15, 23]),
  hit: { damage: 9, hitstun: 30, hitstop: 8, kbX: 430, kbY: 120, level: 'heavy', shake: [8, 12], radial: true } as HitSpec,
  box: B({ x: -125, w: 250, y: 0, h: 210 }), // radio ≈ 140 px: descarga corta, NO explosión gigante
};
const VOLT_BREAKER: MoveDef = {
  id: 'VOLT_BREAKER', label: 'Volt Breaker', state: 'SPECIAL', meter: 'energy', cost: COST.VOLT_BREAKER, blend: 1,
  start(k) { k.md = {}; k.vx *= 0.3; k.vy = 0; },
  tick(k, f) {
    if (f <= VB.invulnUntil) k.invuln = Math.max(k.invuln, 2);
    k.vx = approach(k.vx, 0, 12000 * TICK); k.vy = approach(k.vy, 0, 12000 * TICK);
    if (f === 4) { k.world.effects.arcs(k.x, mid(k, 150), 4, 60); // el puño sube cargado (v2)
      // La energia se ENROSCA en el puño y le sigue mientras sube, en vez de
      // ser unos arcos sueltos a la altura del pecho. Se corta al tocar suelo.
      // kiba_electric_charge es la carga de mano buena y ya se usa en la
      // ejecucion relampago; fist_coil era del lote antiguo.
      (k.md as Record<string, unknown>).fxPuno = k.world.fx?.attach('prod_kiba_charge', k,
        { depth: k.y + 30, scale: 0.9 }); }
    if (f === VB.contactAt) { // v4: el puño toca el suelo
      const hand=k.socketAt?.(VOLT_BREAKER.pose(k,f),'hand') ?? k.socket('hand');
      k.md.groundPoint={x:hand?.x??k.x+k.facing*40,y:k.y};
      ((k.md as Record<string, unknown>).fxPuno as { soltar?: () => void } | undefined)?.soltar?.();
      k.world.emitWorld?.({kind:'PLAYER_ELECTRIC_IMPACT',x:k.x+k.facing*40,y:k.y,power:1.4,radius:350,sourceId:'KIBA',force:'MASSIVE',element:'ELECTRIC',contact:'GROUND',cameraHandled:true,priority:'IMPORTANT'});
      k.world.sfx.play('voltImpact');
      k.hitList.clear();
      k.world.effects.groundRing(k.x + k.facing * 40, (k.y - k.baseZ), 100, 240);
      // La grieta electrica nace EXACTAMENTE donde el puno toca, no delante.
      // DETRAS del personaje: una erupcion a sus pies que se dibuja delante le
      // borra la silueta justo en el frame en que mas importa leerla. El
      // escombro y las chispas sueltas si van delante, que son pequenos.
      k.world.fx?.play('prod_kiba_crack', k.md.groundPoint.x, k.md.groundPoint.y, { facing: k.facing, depth: k.y - 3 });
      k.world.effects.dust(k.x + k.facing * 40, (k.y - k.baseZ), 5, 60);
      k.world.cam.hit(VB.hit.shake[0], VB.hit.shake[1], 0);
      k.world.sfx.play('thud');
    }
    if (f === VB.burstAt) { // v5: descarga radial dibujada
      // Onda animada que se expande desde el suelo, donde esta el puno, y la
      // grieta que se abre bajo ella: nacimiento, expansion y residuo, en vez
      // de un solo dibujo que aparece y se va.
      const p=k.md.groundPoint??{x:k.x,y:k.y};
      k.world.fx?.play('prod_kiba_ground_wave', p.x, p.y, { facing: k.facing, depth: p.y - 2 });
      k.world.fx?.play('prod_electric_residue',p.x,p.y,{depth:p.y-3,delay:140});
      k.world.effects.groundRing(k.x, (k.y - k.baseZ), 150, 280);
      // El resplandor era de 300 px a la altura del pecho y se comia al
      // personaje justo en el frame clave. Ahora acompana a la onda desde el
      // SUELO y es pequeno: el arte animado lleva el peso, no un borron.
      k.world.effects.glow(k.x, k.y - 40, 150, 150);
      k.world.effects.arcs(k.x, mid(k, 60), 8, 140);
    }
    if (f >= VB.contactAt && f < VB.contactAt + VB.active) k.strike(VB.box, VB.hit, 'VOLT_BREAKER');
  },
  pose: (_k, f) => tlPick(VB.tl, f),
  done: (_k, f) => f >= VB.total - 1,
  canMoveCancel: (_k, f) => f >= 28,
  canAttackCancel: (_k, f) => f >= 26,
};

// ---------------------------------------------------------------------
//  RAIJIN DIVE — solo en el aire: pique diagonal hacia delante con electricidad.
// ---------------------------------------------------------------------
export const RD = {
  minHeight: 28, hover: 4, vx: 640, vz: 1050, maxDive: 50, recover: 14,
  hit: { damage: 8, hitstun: 26, hitstop: 6, kbX: 340, kbY: 0, level: 'heavy', shake: [5, 8] } as HitSpec,
  land: { damage: 6, hitstun: 24, hitstop: 5, kbX: 300, kbY: 0, level: 'medium', shake: [6, 9], radial: true } as HitSpec,
  box: B({ x: -20, w: 210, y: -180, h: 250 }),
  landBox: B({ x: -110, w: 220, y: 0, h: 130 }),
};
const RAIJIN_DIVE: MoveDef = {
  id: 'RAIJIN_DIVE', label: 'Raijin Dive', state: 'AIR_SPECIAL', meter: 'energy', cost: COST.RAIJIN_DIVE, blend: 1,
  start(k) {
    k.md = { phase: 0 };
    const ax = k.axis();
    if (ax.x !== 0) k.facing = ax.x > 0 ? 1 : -1;
    k.vx = k.facing * 160; k.vy = 0; k.vz *= 0.2;
    k.world.effects.arcs(k.x, mid(k, 80), 5, 70);
  },
  tick(k, f) {
    const d = k.md;
    k.vy = 0;
    if (d.phase === 0) { // suspensión breve en el aire (anticipación)
      k.vz = approach(k.vz, 0, 5000 * TICK);
      k.z += k.vz * TICK;
      k.vx = approach(k.vx, k.facing * 100, 2000 * TICK);
      if (f >= RD.hover - 1) {
        d.phase = 1; d.diveF = f; k.world.sfx.play('raijinDive'); k.hitList.clear();
        k.md.diveFx=k.world.fx?.attach('prod_kiba_dive',k,{anchor:'foot',depth:k.y+20,followMs:100,durationMs:240,maxDurationMs:400});
        k.vx = k.facing * RD.vx; k.vz = -RD.vz;
        k.world.effects.glow(k.x, mid(k, 90), 260, 180);
        k.world.cam.hit(2, 4, k.facing);
      }
      return;
    }
    if (d.phase === 1) {
      k.z += k.vz * TICK;
      k.rig.afterimage(BLUE, 0.45, 150);
      if (f % 2 === 0) k.world.effects.streaks(k.x, mid(k, 60), k.facing, 1, 200);
      k.strike(RD.box, RD.hit, 'RAIJIN_DIVE');
      if (k.z <= 0 || f - (d.diveF as number) > RD.maxDive) {
        k.z = 0; k.vz = 0; k.vx = 0; d.phase = 2; d.landF = f; k.world.sfx.play('voltImpact');
        k.hitList.clear();
        const e = k.world.effects;
        e.dust(k.x, k.y, 9, 70); e.groundRing(k.x, k.y, 150, 280); e.glow(k.x, k.y - 60, 300, 220);
        k.world.fx?.play('prod_kiba_ground_wave', k.x, k.y, { facing: k.facing, depth: k.y - 2,scale:RD.landBox.w/300 });
        // La grieta se abre DEBAJO del impacto y queda un instante mas: es lo
        // que cuenta que el suelo ha cedido, no solo que ha habido un fogonazo.
        // prod_kiba_crack sustituye a ground_crack (lote antiguo, 5 dibujos).
        k.world.fx?.play('prod_kiba_crack', k.x, k.y, { facing: k.facing, depth: k.y - 4 });
        e.arcs(k.x, k.y - 40, 8, 150, 0);
        k.world.cam.hit(7, 10, k.facing);
        k.hitstop = Math.max(k.hitstop, 4); // pequeño hitstop de impacto
      }
      return;
    }
    // aterrizaje
    k.vx = approach(k.vx, 0, 9000 * TICK);
    if (f <= (d.landF as number) + 3) k.strike(RD.landBox, RD.land, 'RAIJIN_LAND');
  },
  pose(k, f) {
    if (k.md.phase === 2) return 'raijin_dive_5';
    if (f < 2) return 'raijin_dive_1';
    if (f < RD.hover) return 'raijin_dive_2';
    return f - ((k.md.diveF as number) ?? 0) < 4 ? 'raijin_dive_3' : 'raijin_dive_4';
  },
  done: (k, f) => k.md.phase === 2 && f >= (k.md.landF as number) + RD.recover,
  canMoveCancel: (k, f) => k.md.phase === 2 && f >= (k.md.landF as number) + 9,
};

// ---------------------------------------------------------------------
//  SUPER 1 — LIGHTNING EXECUTION: carga → desaparece → varios golpes → golpe final.
// ---------------------------------------------------------------------
const LE = {
  activation: 20, freeze: 22, dashFrames: 5, hits: 5, hitGap: 5,
  hit: { damage: 4, hitstun: 24, hitstop: HITSTOP.superHit, kbX: 40, kbY: 0, level: 'medium', shake: [2, 4], radial: true, super: true } as HitSpec,
  final: { damage: 20, hitstun: 44, hitstop: HITSTOP.superFinal, kbX: 950, kbY: 260, knockdown: true, level: 'finisher', shake: [12, 14], super: true } as HitSpec,
  box: B({ x: -140, w: 280, y: 0, h: 260 }),
  finalBox: B({ x: -70, w: 360, y: 0, h: 290 }),
  // (LE_2 y LE_5 del pack vienen cortados por el borde de su celda: no se usan)
  poses: ['lightning_execution_4', 'lightning_execution_3', 'lightning_execution_4', 'lightning_execution_3', 'lightning_execution_4'],
  total: 20 + 5 + 5 * 5 + 8 + 8,
  recovery: 22,
};
const LE_FINAL_AT = LE.activation + LE.dashFrames + LE.hits * LE.hitGap + 8;
const LIGHTNING_EXECUTION: MoveDef = {
  id: 'LIGHTNING_EXECUTION', label: 'Lightning Execution', state: 'SUPER', meter: 'super', cost: COST.LIGHTNING_EXECUTION, blend: 0,
  start(k) {
    k.md = {};
    k.vx = k.vy = 0; k.invuln = 999; k.depthBias = 9000;
    const ax = k.axis();
    if (ax.x !== 0) k.facing = ax.x > 0 ? 1 : -1;
    // objetivo: el enemigo más cercano (prefiere el lado al que mira)
    let best: Foe | null = null, bs = 1e9;
    for (const e of foes(k)) {
      const dx = e.x - k.x;
      const s = Math.abs(dx) + Math.abs(e.y - k.y) * 0.6 + (Math.sign(dx) === k.facing || dx === 0 ? 0 : 160);
      if (Math.abs(dx) < 900 && s < bs) { bs = s; best = e; }
    }
    k.md.target = best;
    k.md.dir = best ? (best.x >= k.x ? 1 : -1) : k.facing;
    k.facing = k.md.dir as 1 | -1;
    k.world.freezeEnemies(LE.freeze);
    k.world.effects.flash(0.4, 170);
    superBegin(k.world, 'LIGHTNING_EXECUTION', k.x, k.y);
    k.world.cam.hit(4, 10, 0);
  },
  tick(k, f) {
    const d = k.md;
    k.invuln = Math.max(k.invuln, 2);
    const tgt = d.target as Foe | null;
    const alive = tgt && !tgt.dead && k.world.fighters.includes(tgt);
    const e = k.world.effects;
    const dir = d.dir as 1 | -1;
    if (f === 0) { // la carga se PEGA a la mano y vive mientras dura el conjuro
      // Sin offset: la familia va anclada al socket de MANO, asi que nace en
      // el puno del frame que se dibuja y le sigue si el brazo se mueve.
      (k.md as Record<string, unknown>).fxCarga = k.world.fx?.attach('prod_kiba_charge', k,
        { depth: k.y + 34 });
    }
    if (f === LE.activation) {
      const h = (k.md as Record<string, unknown>).fxCarga as { soltar(): void } | undefined;
      h?.soltar();
    }
    if (f < LE.activation) { // carga
      k.vx = 0;
      if (f % 3 === 0) e.arcs(k.x, mid(k, 100), 3, 90);
      if (f % 6 === 0) e.glow(k.x, mid(k, 110), 220 + f * 6, 220, 0.7);
      if (f === LE.activation - 1) k.depthBias = 0;
      return;
    }
    const cx = alive ? tgt!.x : (d.cx as number | undefined) ?? k.x + dir * 320;
    const cy = alive ? tgt!.y : k.y;
    d.cx = cx;
    if (f === LE.activation) { // desaparece
      k.world.sfx.play('warp');
      d.sx = k.x; d.sy = k.y;
      k.rig.afterimage(BLUE_L, 0.8, 320);
      e.glow(k.x, mid(k, 110), 360, 200, 1);
      e.streaks(k.x, mid(k, 0), dir, 4, 320);
      k.hidden = true;
    }
    const dashEnd = LE.activation + LE.dashFrames;
    if (f >= LE.activation && f < dashEnd) { // viaje invisible con estela
      const t = (f - LE.activation + 1) / LE.dashFrames;
      const ex = k.clampX(cx - dir * 85);
      k.reposition((d.sx as number) + (ex - (d.sx as number)) * t,(d.sy as number) + (cy - (d.sy as number)) * t);
      e.streaks(k.x, mid(k, 0), dir, 2, 300);
      e.arcs(k.x, mid(k, 80), 2, 80);
      return;
    }
    // golpes múltiples
    const rel = f - dashEnd;
    if (rel >= 0 && rel < LE.hits * LE.hitGap) {
      if (rel % LE.hitGap === 0) {
        const i = rel / LE.hitGap; k.world.sfx.play('flashKick');
        if (i === 0) { k.hidden = false; }
        else k.rig.afterimage(BLUE, 0.6, 220);
        // alterna de lado alrededor del objetivo (par: lado de llegada, impar: lado opuesto)
        k.reposition(k.clampX(cx + (i % 2 === 0 ? -dir : dir) * 95),cy);
        k.facing = (cx >= k.x ? 1 : -1);
        k.hitList.clear();
        k.strike(LE.box, LE.hit, 'LE_HIT_' + i);
        e.glow(k.x, mid(k, 110), 240, 160);
        e.arcs((k.x + cx) / 2, mid(k, 110), 4, 90);
        d.i = i;
      }
      return;
    }
    if(f===LE_FINAL_AT-8)k.world.emitWorld?.({kind:'ULTIMATE_WINDUP',x:k.x,y:k.y,sourceId:k.charId,mass:'NORMAL',force:'MASSIVE',durationMs:150,priority:'CRITICAL'});
    // preparación del golpe final
    if (f < LE_FINAL_AT) {
      k.vx = 0;
      if (f === dashEnd + LE.hits * LE.hitGap) { k.rig.afterimage(BLUE_L, 0.6, 260); }
      if (f % 2 === 0) e.arcs(k.x, mid(k, 100), 3, 110);
      return;
    }
    if (f === LE_FINAL_AT) {
      k.world.sfx.play('superClimax');
      // El super nace donde REAPARECE Kiba, no en su posicion de salida.
      k.world.fx?.play('prod_kiba_storm', k.x + dir * 90, k.y, { facing: dir, depth: k.y - 2,phase:'impact' });
      k.reposition(k.clampX(cx - dir * 95),cy);k.facing=(cx>=k.x?1:-1);
      k.world.emitWorld?.({kind:'ULTIMATE_IMPACT',x:k.x+dir*90,y:k.y,contactHeight:110,contact:'BODY',sourceId:k.charId,mass:'NORMAL',element:'ELECTRIC',force:'MASSIVE',radius:320,cameraHandled:true,priority:'CRITICAL'});
      k.hitList.clear();
      k.strike(LE.finalBox, LE.final, 'LE_FINAL');
      e.flash(0.55, 200);
      e.glow(k.x + dir * 90, mid(k, 110), 560, 280);
      e.groundRing(k.x + dir * 80, k.y, 230, 300);
      e.arcs(k.x + dir * 90, mid(k, 110), 14, 250, dir, Math.PI * 0.9);
      e.streaks(k.x, mid(k, 0), dir, 4, 380);
      k.world.cam.hit(12, 14, dir);
    }
  },
  pose(k, f) {
    const dashEnd = LE.activation + LE.dashFrames;
    if (f < LE.activation) return 'lightning_execution_1';
    if (f < dashEnd) return 'lightning_execution_3';
    if (f < LE_FINAL_AT - 8) return LE.poses[Math.min(LE.hits - 1, Math.floor((f - dashEnd) / LE.hitGap))];
    if (f < LE_FINAL_AT) return 'lightning_execution_7';
    return 'lightning_execution_8';
  },
  done: (_k, f) => f >= LE_FINAL_AT + 8,
  recovery: { frames: LE.recovery, pose: (f) => (f < 10 ? 'lightning_execution_8' : 'lightning_execution_1') },
};

// ---------------------------------------------------------------------
//  SUPER 2 — WRATH OF THE STORM: pausa dramática → rayos sobre los enemigos cercanos → descarga.
// ---------------------------------------------------------------------
const WS = {
  freeze: 40, charge: 34, waveAt: [34, 46, 58], range: 720, maxTargets: 4,
  wave: { damage: 7, hitstun: 30, hitstop: 5, kbX: 110, kbY: 0, level: 'heavy', shake: [4, 6], radial: true, super: true } as HitSpec,
  final: { damage: 16, hitstun: 44, hitstop: 12, kbX: 780, kbY: 320, knockdown: true, level: 'finisher', shake: [14, 16], radial: true, super: true } as HitSpec,
  finalBox: B({ x: -270, w: 540, y: 0, h: 300 }), // radio ≈ 300 px: cercano, no toda la pantalla
  finalAt: 72, total: 84, recovery: 26,
};
const WRATH_OF_THE_STORM: MoveDef = {
  id: 'WRATH_OF_THE_STORM', label: 'Wrath of the Storm', state: 'SUPER', meter: 'super', cost: COST.WRATH_OF_THE_STORM, blend: 0,
  start(k) {
    k.md = {};
    k.vx = k.vy = 0; k.invuln = 999; k.depthBias = 9000;
    k.world.freezeEnemies(WS.freeze);
    k.world.effects.flash(0.45, 180);
    superBegin(k.world, 'WRATH_OF_THE_STORM', k.x, k.y);
    k.world.cam.hit(4, 10, 0);
    k.md.stormCharge=k.world.fx?.attach('prod_kiba_aura',k,{anchor:'ground',depth:k.y-2,maxLoops:8,maxDurationMs:2500});
  },
  tick(k, f) {
    k.invuln = Math.max(k.invuln, 2);
    k.vx = 0; k.vy = 0;
    const e = k.world.effects;
    superBeat(k.world, 'WRATH_OF_THE_STORM', f, k.x, k.y);
    if(f===WS.charge){k.md.stormCharge?.soltar();k.md.stormCharge=undefined;}
    if(f===WS.finalAt-8)k.world.emitWorld?.({kind:'ULTIMATE_WINDUP',x:k.x,y:k.y,sourceId:k.charId,mass:'NORMAL',force:'MASSIVE',durationMs:150,priority:'CRITICAL'});
    if (f < WS.charge) {
      if (f % 3 === 0) e.arcs(k.x, mid(k, 110), 3, 100 + f);
      if (f % 8 === 0) e.glow(k.x, mid(k, 120), 240 + f * 5, 260, 0.75);
      if (f === WS.charge - 1) k.depthBias = 0;
      return;
    }
    const wi = WS.waveAt.indexOf(f);
    if (wi >= 0) { // oleada de rayos
      k.world.sfx.play('zeusLightning');
      k.hitList.clear();
      const list = foes(k).filter((o) => Math.abs(o.x - k.x) < WS.range)
        .sort((a, b) => Math.abs(a.x - k.x) - Math.abs(b.x - k.x)).slice(0, WS.maxTargets);
      if (list.length === 0) {
        const bx = k.clampX(k.x + k.facing * (230 + wi * 150));
        k.world.fx?.play('prod_kiba_bolt',bx,k.y,{phase:'impact',depth:k.y-2});
      }
      for (const o of list) {
        const bx = o.x + (wi - 1) * 14;
        k.world.fx?.play('prod_kiba_bolt',bx,o.y,{phase:'impact',depth:o.y-2});
        k.strikeBox({ x0: o.x - 100, x1: o.x + 100, b: 0, t: 440 }, o.y, WS.wave, 'WS_BOLT_' + wi);
      }
      if (list.length < 2) {const y=Math.min(1010,Math.max(780,k.y+(wi-1)*50));k.world.fx?.play('prod_kiba_bolt',k.clampX(k.x-k.facing*(160+wi*40)),y,{phase:'impact',depth:y-2});}
      k.world.cam.hit(3, 5, 0);
    }
    if (f === WS.finalAt) {
      k.world.emitWorld?.({kind:'ULTIMATE_IMPACT',x:k.x,y:k.y,contact:'GROUND',sourceId:k.charId,mass:'NORMAL',element:'ELECTRIC',force:'MASSIVE',radius:360,cameraHandled:true,priority:'CRITICAL'});
      k.world.sfx.play('superClimax');
      k.hitList.clear();
      k.strike(WS.finalBox, WS.final, 'WS_FINAL');
      // El remate no puede ser otra oleada mas: es un golpe al suelo, y se
      // dibuja como tal para que el climax se lea distinto de lo anterior.
      // prod_kiba_ground_wave sustituye a thunder_slam (lote antiguo).
      k.world.fx?.play('prod_kiba_ground_wave', k.x, k.y, { facing: k.facing, depth: k.y + 34, scale: 1.3 });
      e.flash(0.6, 220);
      e.groundRing(k.x, k.y, 300, 340); e.groundRing(k.x, k.y, 190, 260);
      e.glow(k.x, mid(k, 110), 600, 300);
      e.arcs(k.x, mid(k, 110), 16, 280);
      e.dust(k.x, k.y, 8, 120);
      k.world.cam.hit(14, 16, 0);
    }
  },
  // WS_4/5/6 del pack vienen cortados por el borde de su celda: se usan 1, 2, 3, 7 y 8.
  pose(_k, f) {
    if (f < 12) return 'wrath_of_the_storm_1';
    if (f < 24) return 'wrath_of_the_storm_2';
    if (f < WS.charge) return 'wrath_of_the_storm_3';
    if (f < 58) return 'wrath_of_the_storm_7';
    if (f < WS.finalAt) return 'wrath_of_the_storm_3';
    return 'wrath_of_the_storm_8';
  },
  done: (_k, f) => f >= WS.total - 1,
  recovery: { frames: WS.recovery, pose: (f) => (f < 12 ? 'wrath_of_the_storm_8' : 'wrath_of_the_storm_1') },
};

export const MOVES: Record<KibaMoveId, MoveDef> = {
  FLASH_FANG, THUNDER_RISING, VOLT_BREAKER, RAIJIN_DIVE, LIGHTNING_EXECUTION, WRATH_OF_THE_STORM,
};
