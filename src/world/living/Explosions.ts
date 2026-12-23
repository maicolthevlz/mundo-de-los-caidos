import Phaser from 'phaser';
import type { WorldCtx, Fighter } from '../../core/Fighter';
import type { HitData } from '../../config/types';
import type { SfxKind } from '../../core/Sfx';
import { quality } from '../../config/quality';
import { envKey, type EnvMeta } from '../envConfig';

// =====================================================================
//  EXPLOSIONES AMBIENTALES
//
//  Un solo ejecutor y perfiles de datos. No es otro motor de partículas: cada
//  capa sale del pool de Particles, del FxPlayer (familias de FX_CORE, que se
//  cargan siempre), de Effects.light, de CameraRig.hit (que ya aplica la
//  comodidad de sacudida) y del mezclador de sonido existente.
//
//  Las capas visibles son dibujos pintados del juego: humo de coche, columnas
//  de humo con brasas, chispas, polvo y restos de metal/cristal/hormigón. Los
//  círculos procedurales (fx_smoke, fx_glow) solo se usan como respaldo si la
//  textura pintada no está cargada en ese nivel.
//
//  Una explosión tiene fases con su propio retraso (ms):
//    1 anticipación  (la lleva el objeto: estado crítico)
//    2 liberación    destello + núcleo + luz            t=0
//    3 expansión     lenguas de fuego, restos, polvo     t=40..220
//    4 consecuencias cámara por distancia, impulso, humo t=0..900
//    5 residuo       humo y fuego residual del objeto    (lo lleva el objeto)
//
//  DAÑO: las explosiones NO dañan a nadie. EXPLOSION_DAMAGE es una propuesta
//  documentada y está desactivada hasta que se apruebe (no cambia el balance).
// =====================================================================

export type ExplosionId = 'small' | 'medium' | 'large' | 'vehicle' | 'metal' | 'electric'
  | 'energy' | 'stone' | 'infernal' | 'divine' | 'void';

interface DebrisSet { tex: string; n: number; speed: [number, number]; grav: number; px: number; spin: number; tint?: number; ms: [number, number] }

export interface ExplosionProfile {
  /** Destello del núcleo: familia de FxPlayer (aditiva). */
  flash?: { fam: string; scale: number; tint?: number };
  /** Lenguas de fuego/energía que se expanden: humo pintado teñido y aditivo. */
  body: { n: number; tints: number[]; radius: number; size: [number, number]; rise: number; ms: [number, number]; add: boolean };
  /**
   * Lenguas de FUEGO: columnas pintadas (prod_fire_embers, alto base 100 px) en
   * aditivo y teñidas, escalonadas hacia arriba. Es el cuerpo de la bola de fuego
   * mientras no exista una secuencia dibujada propia (pedida a Codex).
   */
  fire?: { n: number; scale: [number, number]; tint: number; spread: number; ms: number };
  /** Columna de HUMO pintada (misma familia en normal, teñida oscura) que sube despues. */
  plumes?: { n: number; scale: number; tint?: number; add?: boolean; delay?: number; ms?: number };
  /** Humo que queda subiendo (normal, afectado por el viento). */
  smoke?: { n: number; tint: number; size: [number, number]; rise: number; ms: [number, number]; delay: number };
  debris: DebrisSet[];
  /** Chispas pintadas direccionales. */
  sparks?: { n: number; tint: number; speed: number };
  /** Arcos eléctricos (solo perfiles eléctricos). */
  arcs?: { n: number; dist: number; palette: readonly [number, number] };
  /** Fractura y polvo en el suelo. */
  ground?: { fracture: boolean; dust: number; tint: number };
  /** Partículas lentas que flotan (divino, vacío). */
  motes?: { n: number; tint: number; inward: boolean; ms: number };
  light: { r: number; a: number; ms: number; color: number };
  cam: { amp: number; frames: number; reach: number };
  impulse: { radius: number; power: number };
  sfx: { key: SfxKind; delay: number }[];
}

const METAL = 'fx_car_metal_debris_01', GLASS = 'fx_car_glass_debris_01', SCRAP = 'debris_metal_scrap_01';
const CONCRETE = 'debris_concrete_small_01', CONCRETE2 = 'debris_concrete_medium_01', STONE = 'debris_stone_01', BRICK = 'debris_brick_01';
const FIRE = [0xfff2c0, 0xffc060, 0xff8a2a, 0xe0521c];

export const EXPLOSION_PROFILES: Record<ExplosionId, ExplosionProfile> = {
  small: {
    flash: { fam: 'universal_fire_impact', scale: 0.9 },
    fire: { n: 2, scale: [1.3, 1.7], tint: 0xffa848, spread: 90, ms: 750 },
    body: { n: 4, tints: FIRE, radius: 40, size: [70, 120], rise: 120, ms: [300, 420], add: true },
    smoke: { n: 3, tint: 0x6a6670, size: [90, 150], rise: 90, ms: [1100, 1500], delay: 120 },
    debris: [{ tex: SCRAP, n: 3, speed: [160, 320], grav: 1300, px: 26, spin: 8, ms: [500, 800] }],
    sparks: { n: 2, tint: 0xffd9a0, speed: 360 },
    ground: { fracture: false, dust: 4, tint: 0xb8aa98 },
    light: { r: 280, a: 0.45, ms: 260, color: 0xffb070 },
    cam: { amp: 2.5, frames: 6, reach: 900 },
    impulse: { radius: 220, power: 0.8 },
    sfx: [{ key: 'explode', delay: 0 }],
  },
  medium: {
    flash: { fam: 'universal_fire_impact', scale: 1.6 },
    body: { n: 7, tints: FIRE, radius: 80, size: [110, 190], rise: 160, ms: [380, 560], add: true },
    fire: { n: 3, scale: [1.8, 2.4], tint: 0xffa040, spread: 160, ms: 950 },
    plumes: { n: 1, scale: 2.4, tint: 0x6a6670, delay: 260, ms: 2000 },
    smoke: { n: 5, tint: 0x55525c, size: [140, 220], rise: 110, ms: [1500, 2100], delay: 160 },
    debris: [{ tex: SCRAP, n: 5, speed: [200, 440], grav: 1400, px: 30, spin: 9, ms: [600, 950] },
      { tex: CONCRETE, n: 4, speed: [160, 360], grav: 1600, px: 22, spin: 6, ms: [550, 850] }],
    sparks: { n: 3, tint: 0xffd9a0, speed: 460 },
    ground: { fracture: true, dust: 7, tint: 0xb8aa98 },
    light: { r: 460, a: 0.6, ms: 360, color: 0xffa860 },
    cam: { amp: 4, frames: 9, reach: 1100 },
    impulse: { radius: 340, power: 1.2 },
    sfx: [{ key: 'explode', delay: 0 }, { key: 'landHeavy', delay: 160 }],
  },
  large: {
    flash: { fam: 'universal_fire_impact', scale: 2.2 },
    body: { n: 11, tints: FIRE, radius: 130, size: [150, 260], rise: 200, ms: [440, 680], add: true },
    fire: { n: 5, scale: [2.4, 3.2], tint: 0xff9a38, spread: 260, ms: 1200 },
    plumes: { n: 2, scale: 3, tint: 0x4e4a54, delay: 300, ms: 2500 },
    smoke: { n: 8, tint: 0x45424c, size: [180, 300], rise: 130, ms: [1900, 2600], delay: 180 },
    debris: [{ tex: SCRAP, n: 7, speed: [260, 560], grav: 1400, px: 34, spin: 10, ms: [700, 1100] },
      { tex: CONCRETE2, n: 5, speed: [200, 420], grav: 1700, px: 30, spin: 6, ms: [650, 1000] }],
    sparks: { n: 4, tint: 0xffd9a0, speed: 560 },
    ground: { fracture: true, dust: 10, tint: 0xb8aa98 },
    light: { r: 640, a: 0.7, ms: 460, color: 0xffa050 },
    cam: { amp: 7, frames: 13, reach: 1400 },
    impulse: { radius: 460, power: 1.7 },
    sfx: [{ key: 'explode', delay: 0 }, { key: 'landHeavy', delay: 120 }, { key: 'metalBreak', delay: 260 }],
  },
  // Coche: bola de fuego, cristal y chapa saliendo del habitáculo, humo NEGRO de combustión.
  vehicle: {
    flash: { fam: 'universal_fire_impact', scale: 2.4 },
    body: { n: 12, tints: FIRE, radius: 180, size: [160, 280], rise: 210, ms: [460, 720], add: true },
    fire: { n: 6, scale: [2.8, 3.8], tint: 0xff9030, spread: 380, ms: 1450 },
    plumes: { n: 3, scale: 3.4, tint: 0x2e2c32, delay: 320, ms: 3000 },
    smoke: { n: 9, tint: 0x2c2a30, size: [200, 330], rise: 140, ms: [2200, 3000], delay: 200 },
    debris: [{ tex: METAL, n: 6, speed: [260, 600], grav: 1500, px: 64, spin: 9, ms: [750, 1150] },
      { tex: GLASS, n: 5, speed: [300, 640], grav: 1250, px: 48, spin: 12, ms: [600, 950], tint: 0xcfe2f0 },
      { tex: SCRAP, n: 4, speed: [180, 420], grav: 1600, px: 40, spin: 7, ms: [700, 1050], tint: 0x6a5a52 }],
    sparks: { n: 4, tint: 0xffcf8a, speed: 520 },
    ground: { fracture: true, dust: 10, tint: 0xa89a88 },
    light: { r: 700, a: 0.72, ms: 520, color: 0xff9a48 },
    cam: { amp: 7.5, frames: 14, reach: 1500 },
    impulse: { radius: 520, power: 1.8 },
    sfx: [{ key: 'explode', delay: 0 }, { key: 'glassBreak', delay: 70 }, { key: 'metalBreak', delay: 240 }, { key: 'landHeavy', delay: 520 }],
  },
  // Metálica: poco fuego, lluvia de chispas y chapa.
  metal: {
    flash: { fam: 'universal_fire_impact', scale: 0.8, tint: 0xfff4d8 },
    body: { n: 3, tints: [0xfff6dc, 0xffd890], radius: 40, size: [70, 120], rise: 80, ms: [220, 320], add: true },
    smoke: { n: 3, tint: 0x8a8a92, size: [100, 170], rise: 80, ms: [900, 1300], delay: 80 },
    debris: [{ tex: METAL, n: 5, speed: [300, 620], grav: 1500, px: 50, spin: 14, ms: [650, 1000] },
      { tex: SCRAP, n: 5, speed: [260, 520], grav: 1600, px: 30, spin: 12, ms: [600, 900] }],
    sparks: { n: 9, tint: 0xfff0c0, speed: 700 },
    ground: { fracture: false, dust: 4, tint: 0x9a9aa4 },
    light: { r: 360, a: 0.55, ms: 220, color: 0xfff0c8 },
    cam: { amp: 3.5, frames: 7, reach: 1000 },
    impulse: { radius: 280, power: 1 },
    sfx: [{ key: 'metalBreak', delay: 0 }, { key: 'weaponBreak', delay: 90 }],
  },
  // Eléctrica: sin fuego; arcos ramificados y luz fría breve.
  electric: {
    body: { n: 3, tints: [0xdff2ff, 0x9fd8ff], radius: 30, size: [80, 130], rise: 0, ms: [160, 240], add: true },
    debris: [{ tex: SCRAP, n: 3, speed: [200, 420], grav: 1500, px: 26, spin: 10, ms: [500, 800], tint: 0x9aa6b8 }],
    sparks: { n: 6, tint: 0xbfe6ff, speed: 600 },
    arcs: { n: 9, dist: 220, palette: [0x9fd8ff, 0xe8f6ff] },
    smoke: { n: 2, tint: 0x9aa0aa, size: [90, 140], rise: 70, ms: [800, 1100], delay: 120 },
    light: { r: 420, a: 0.75, ms: 200, color: 0xbfe6ff },
    cam: { amp: 3, frames: 6, reach: 900 },
    impulse: { radius: 240, power: 0.9 },
    sfx: [{ key: 'voltImpact', delay: 0 }, { key: 'electricCharge', delay: 140 }],
  },
  energy: {
    flash: { fam: 'universal_light_impact', scale: 2.2 },
    body: { n: 6, tints: [0xffffff, 0xcff4ff, 0x9fe0ff], radius: 70, size: [100, 170], rise: 40, ms: [300, 440], add: true },
    motes: { n: 10, tint: 0xd8f6ff, inward: false, ms: 1300 },
    debris: [],
    light: { r: 480, a: 0.6, ms: 360, color: 0xd8f6ff },
    cam: { amp: 4, frames: 8, reach: 1100 },
    impulse: { radius: 320, power: 1.1 },
    sfx: [{ key: 'superClimax', delay: 0 }],
  },
  // Pétrea: casi sin fuego; polvo mineral pesado, fractura y piedra.
  stone: {
    body: { n: 2, tints: [0xffd9a8], radius: 30, size: [70, 110], rise: 40, ms: [180, 260], add: true },
    smoke: { n: 7, tint: 0xb8ad9c, size: [160, 260], rise: 60, ms: [1300, 1900], delay: 40 },
    debris: [{ tex: STONE, n: 6, speed: [220, 480], grav: 1800, px: 36, spin: 6, ms: [700, 1050] },
      { tex: CONCRETE2, n: 4, speed: [180, 400], grav: 1900, px: 32, spin: 5, ms: [700, 1000] },
      { tex: BRICK, n: 3, speed: [160, 360], grav: 1900, px: 26, spin: 7, ms: [600, 950] }],
    ground: { fracture: true, dust: 14, tint: 0xc8bba8 },
    light: { r: 260, a: 0.3, ms: 220, color: 0xffd8a8 },
    cam: { amp: 6, frames: 12, reach: 1300 },
    impulse: { radius: 420, power: 1.5 },
    sfx: [{ key: 'seismicSlam', delay: 0 }, { key: 'landHeavy', delay: 200 }],
  },
  // Infernal: fuego carmesí y humo casi negro que sube despacio con brasas.
  infernal: {
    flash: { fam: 'universal_fire_impact', scale: 1.3, tint: 0xff6a4a },
    body: { n: 10, tints: [0xffb08a, 0xff4a2a, 0xc0201a, 0x7a0e14], radius: 120, size: [140, 240], rise: 230, ms: [500, 760], add: true },
    fire: { n: 6, scale: [2.6, 3.6], tint: 0xff3a1e, spread: 340, ms: 1500 },
    plumes: { n: 3, scale: 3.2, tint: 0x1e1418, delay: 300, ms: 3000 },
    smoke: { n: 8, tint: 0x1e1418, size: [190, 300], rise: 160, ms: [2200, 3000], delay: 160 },
    debris: [{ tex: STONE, n: 5, speed: [220, 460], grav: 1500, px: 32, spin: 7, ms: [700, 1050], tint: 0x5a2a24 }],
    sparks: { n: 4, tint: 0xff8a5a, speed: 460 },
    ground: { fracture: true, dust: 6, tint: 0x6a3a30 },
    light: { r: 620, a: 0.7, ms: 520, color: 0xff4a2a },
    cam: { amp: 6.5, frames: 12, reach: 1400 },
    impulse: { radius: 440, power: 1.6 },
    sfx: [{ key: 'explode', delay: 0 }, { key: 'herculesSlam', delay: 140 }],
  },
  // Divina: oro y blanco, sin humo; motas doradas que ascienden.
  divine: {
    flash: { fam: 'universal_divine_impact', scale: 2.2 },
    body: { n: 7, tints: [0xffffff, 0xfff2c0, 0xffd870], radius: 90, size: [120, 200], rise: 120, ms: [360, 520], add: true },
    motes: { n: 14, tint: 0xffe6a0, inward: false, ms: 1600 },
    debris: [{ tex: STONE, n: 3, speed: [200, 380], grav: 1500, px: 28, spin: 5, ms: [600, 900], tint: 0xf0e8d8 }],
    light: { r: 560, a: 0.65, ms: 480, color: 0xffe6a0 },
    cam: { amp: 4.5, frames: 9, reach: 1200 },
    impulse: { radius: 360, power: 1.2 },
    sfx: [{ key: 'divineCast', delay: 0 }, { key: 'thorHammer', delay: 100 }],
  },
  // Vacío: silenciosa y lenta; las motas convergen hacia el centro en vez de salir.
  void: {
    flash: { fam: 'universal_void_impact', scale: 2 },
    body: { n: 5, tints: [0xe0d8ff, 0xa898e0, 0x6a5aa8], radius: 70, size: [110, 180], rise: -20, ms: [600, 900], add: true },
    motes: { n: 16, tint: 0xd0c8ff, inward: true, ms: 1400 },
    debris: [{ tex: STONE, n: 3, speed: [60, 140], grav: -60, px: 26, spin: 1.5, ms: [1400, 2000], tint: 0xc8c0e8 }],
    light: { r: 420, a: 0.45, ms: 700, color: 0xc8b8ff },
    cam: { amp: 2, frames: 10, reach: 900 },
    impulse: { radius: 300, power: 0.7 },
    sfx: [{ key: 'warp', delay: 0 }],
  },
};

/**
 * REGLAS EXPERIMENTALES (Cataclismo Vivo II, fase 1). Todo APAGADO en producción
 * hasta aprobar el balance; se encienden en QA con qa.danoExplosiones(true) o con
 * ?qa=1&explosion_damage=1.
 *
 * - Daño: radio 260 px (elipse: la profundidad cuenta doble), 18 puntos, derribo y
 *   empuje radial. UNA vez por objetivo y evento, por directHit (respeta
 *   invulnerabilidad, derribo, transformación y la vía de agarres de los enemigos).
 * - No es inevitable: con el daño encendido el coche no estalla al romperse sino tras
 *   una mecha (`fuseMs`) con el anillo de aviso del radio exacto en el suelo.
 * - Cadena: destructibles dentro del radio reciben daño por material; los coches con
 *   `burst` estallan a su vez con su mecha. Profundidad máx. 2 y 3 detonaciones
 *   encadenadas por evento; un evento nunca vuelve a golpear al mismo objeto.
 */
export const EXPLOSION_RULES = {
  damage: false,
  chain: false,
  profiles: ['vehicle'] as ExplosionId[],
  radius: 260, damage_: 18, knockdown: true,
  fuseMs: 1100,
  maxChainDepth: 2, maxChainPerEvent: 3,
  /** Daño a destructibles por material (en "niveles de golpe" de DestructibleProp). */
  propDamage: { car: 6, crate_wood: 3, crate_ind: 2, barrel: 3, drum: 2, sign: 3, barricade: 3, streetlamp: 2, panel: 2 } as Record<string, number>,
};
/** Alias histórico (informe Caos Ambiental). */
export const EXPLOSION_DAMAGE = EXPLOSION_RULES;
export const experimentalExplosions = (on: boolean): void => { EXPLOSION_RULES.damage = on; EXPLOSION_RULES.chain = on; };
if (typeof location !== 'undefined') { const q = new URLSearchParams(location.search); if (q.get('qa') === '1' && q.get('explosion_damage') === '1') experimentalExplosions(true); }

/** Lo que una explosión necesita saber de un destructible (sin importar la clase: evita ciclos). */
interface ChainTarget { family?: string; burst?: ExplosionId; hp?: number; fusing?: boolean; dead: boolean; x: number; y: number; explosionHit?(ev: ExplosionEvent, levels: number): void }
export interface ExplosionEvent { id: number; depth: number; chained: number; hit: Set<unknown>; root: { chained: number } }
let eventSeq = 0;

const R = Phaser.Math.FloatBetween, B = Phaser.Math.Between;
/** Detonaciones en curso (para QA y para no apilar dos en el mismo punto y tick). */
const recent: { x: number; y: number; t: number }[] = [];
export const explosionStats = { detonated: 0, suppressedDuplicates: 0, characterHits: 0, propHits: 0, chained: 0, chainBlocked: 0 };
/** Traza acotada de los últimos eventos de explosión con reglas (QA). */
export const explosionLog: { id: number; depth: number; parent: number | null; x: number; profile: ExplosionId; hits?: string[] }[] = [];

function painted(scene: Phaser.Scene, id: string): { key: string; k: number } | null {
  const key = envKey(id);
  if (!scene.textures.exists(key)) return null;
  const meta = scene.registry.get('env') as EnvMeta | undefined;
  return { key, k: 1 / (meta?.[id]?.t ?? 1) };
}

/** Distancia del jugador al origen → factor 0..1 para cámara y sonido. */
function nearness(world: WorldCtx, x: number, y: number, reach: number): number {
  const p = world.fighters.find((f) => f.team === 'player' && !f.dead);
  if (!p) return 1;
  const d = Math.hypot(p.x - x, (p.y - y) * 1.6);
  return Math.max(0, Math.min(1, 1 - d / reach));
}

/**
 * Detona una explosión del perfil indicado en (x, y suelo). `h` = altura del
 * núcleo sobre el suelo. Devuelve false si se suprimió por duplicada.
 */
export function detonate(world: WorldCtx, id: ExplosionId, x: number, y: number, h = 110, dir = 0,
  o: { source?: Fighter; parent?: ExplosionEvent } = {}): boolean {
  const P = EXPLOSION_PROFILES[id];
  const sc = world.scene, now = sc.time.now;
  for (let i = recent.length - 1; i >= 0; i--) if (now - recent[i].t > 120) recent.splice(i, 1);
  if (recent.some((r) => Math.abs(r.x - x) < 40 && Math.abs(r.y - y) < 40)) { explosionStats.suppressedDuplicates++; return false; }
  recent.push({ x, y, t: now });
  explosionStats.detonated++;
  if (o.parent) explosionStats.chained++;
  const parts = world.effects.parts, fx = world.fx, cy = y - h, n = (k: number) => quality.n(k);
  const later = (ms: number, f: () => void) => { if (ms <= 0) f(); else sc.time.delayedCall(ms, f); };
  const smokeTex = painted(sc, 'fx_car_smoke_vfx'), dustTex = painted(sc, 'fx_generic_dust_vfx'), sparkTex = painted(sc, 'fx_streetlamp_sparks_vfx');

  // ---- fase 2: liberación (destello + núcleo + luz)
  if (P.flash && fx?.disponible(P.flash.fam)) fx.play(P.flash.fam, x, cy, { scale: P.flash.scale, tint: P.flash.tint, depth: y + 40, blend: 'add', durationMs: 420 });
  world.effects.light(x, cy, P.light.r, P.light.a, P.light.ms, P.light.color);
  parts.reserveImportant = Math.max(parts.reserveImportant, 260);

  // ---- fase 3: expansión
  const body = P.body;
  for (let i = 0; i < n(body.n); i++) {
    const a = R(-Math.PI, 0) + R(-0.4, 0.4), r = R(0.2, 1) * body.radius, size = R(body.size[0], body.size[1]);
    const tex = smokeTex?.key ?? 'fx_smoke', base = smokeTex ? 512 : 96;
    later(B(0, 90), () => parts.emit({ tex, x: x + Math.cos(a) * r * 0.4, y: cy + Math.sin(a) * r * 0.3,
      vx: Math.cos(a) * r * 2.2, vy: Math.sin(a) * r * 1.4 - body.rise, drag: 1.6, ms: B(body.ms[0], body.ms[1]),
      s0: size * 0.45 / base, s1: size / base, a0: 0.95, a1: 0, tint: body.tints[i % body.tints.length], add: body.add,
      rot: R(0, 6.28), spin: R(-1.2, 1.2), depth: y + 30 + i * 0.01, priority: 'IMPORTANT', category: 'impact' }));
  }
  if (P.fire && fx?.disponible('prod_fire_embers')) {
    const F = P.fire;
    for (let i = 0; i < F.n; i++) {
      const u = F.n > 1 ? i / (F.n - 1) - 0.5 : 0;
      fx.play('prod_fire_embers', x + u * F.spread + R(-20, 20), y + 6 - Math.abs(u) * 10, { scale: R(F.scale[0], F.scale[1]) * (1 - Math.abs(u) * 0.5),
        tint: F.tint, delay: i % 2 ? 40 : 0, depth: y + 32, blend: 'add', durationMs: F.ms * R(0.85, 1.1), facing: u < 0 ? -1 : 1 });
    }
  }
  if (P.plumes && fx?.disponible('prod_fire_embers')) {
    for (let i = 0; i < P.plumes.n; i++) {
      fx.play('prod_fire_embers', x + (i - (P.plumes.n - 1) / 2) * 110, y - 10, { scale: P.plumes.scale * R(0.85, 1.1), tint: P.plumes.tint,
        delay: (P.plumes.delay ?? 60) + i * 90, depth: y + 20, blend: P.plumes.add ? 'add' : 'normal', durationMs: P.plumes.ms ?? 1300, facing: i % 2 ? -1 : 1 });
    }
  }
  for (const d of P.debris) {
    const t = painted(sc, d.tex);
    for (let i = 0; i < n(d.n); i++) {
      const a = R(-Math.PI * 0.95, -Math.PI * 0.05) + (dir ? dir * 0.25 : 0), sp = R(d.speed[0], d.speed[1]);
      later(B(30, 120), () => parts.emit({ tex: t?.key ?? 'fx_px', x: x + R(-40, 40), y: cy + R(-30, 20), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        grav: d.grav, drag: 0.4, ms: B(d.ms[0], d.ms[1]), ...(t ? { s0: (d.px / 300) * R(0.7, 1.2) * t.k, s1: (d.px / 300) * 0.9 * t.k } : { w: d.px * 0.3, h: d.px * 0.2 }),
        a0: 1, a1: 0.2, tint: d.tint, rot: R(0, 6.28), spin: R(-d.spin, d.spin), depth: y + 35, category: 'debris', priority: 'NORMAL', windK: 0.05 }));
    }
  }
  if (P.sparks) {
    for (let i = 0; i < n(P.sparks.n); i++) {
      const a = R(-Math.PI, 0), sp = P.sparks.speed * R(0.5, 1);
      later(B(20, 160), () => parts.emit({ tex: sparkTex?.key ?? 'fx_spark', x: x + R(-60, 60), y: cy + R(-40, 20), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, grav: 700, drag: 1.2,
        ms: B(220, 380), s0: 0.22 * (sparkTex?.k ?? 1), s1: 0.1 * (sparkTex?.k ?? 1), a0: 1, a1: 0, tint: P.sparks!.tint, add: true, rot: R(0, 6.28), spin: R(-8, 8), depth: y + 45, priority: 'IMPORTANT' }));
    }
  }
  if (P.arcs) world.effects.arcs(x, cy, P.arcs.n, P.arcs.dist, 0, Math.PI * 2, P.arcs.palette);
  if (P.ground) {
    if (P.ground.fracture && fx?.disponible('cc_ground_break')) fx.play('cc_ground_break', x, y, { scale: 1.4, depth: y + 2, delay: 30 });
    for (let i = 0; i < n(P.ground.dust); i++) {
      const sgn = i % 2 ? 1 : -1;
      parts.emit({ tex: dustTex?.key ?? 'fx_dust', x: x + sgn * B(20, 90), y: y - 10, vx: sgn * B(260, 620), vy: -B(10, 70), drag: 2.6, ms: B(500, 900),
        s0: 0.35 * (dustTex?.k ?? 1), s1: 0.9 * (dustTex?.k ?? 1), a0: 0.55, a1: 0, tint: P.ground.tint, depth: y + 3, windK: 0.4, category: 'ambient', priority: 'NORMAL' });
    }
  }
  if (P.motes) {
    for (let i = 0; i < n(P.motes.n); i++) {
      const a = R(0, 6.28), r = R(60, 200);
      const sx = P.motes.inward ? x + Math.cos(a) * r : x, sy = P.motes.inward ? cy + Math.sin(a) * r * 0.6 : cy;
      parts.emit({ tex: sparkTex?.key ?? 'fx_spark', x: sx, y: sy, vx: (P.motes.inward ? -Math.cos(a) * r : Math.cos(a) * r) * 0.9,
        vy: (P.motes.inward ? -Math.sin(a) * r * 0.6 : Math.sin(a) * r * 0.5 - 90) * 0.9, drag: 1.1, ms: P.motes.ms * R(0.7, 1.1),
        s0: 0.12 * (sparkTex?.k ?? 1), s1: 0.04 * (sparkTex?.k ?? 1), a0: 0.9, a1: 0, tint: P.motes.tint, add: true, rot: R(0, 6.28), spin: R(-2, 2), depth: y + 46, category: 'ambient' });
    }
  }

  // ---- fase 4: consecuencias (cámara por distancia, impulso, humo)
  const near = nearness(world, x, y, P.cam.reach);
  if (near > 0.05) world.cam.hit(P.cam.amp * (0.35 + 0.65 * near), Math.round(P.cam.frames * (0.6 + 0.4 * near)), dir);
  world.effects.onImpulse?.(x, cy, P.impulse.power, dir);
  parts.impulse(x, y - 60, P.impulse.radius, P.impulse.power, dir);
  // Reacción visual del mundo por el bus semántico existente (destructibles que tiemblan,
  // charcos, papeles, luz, enemigos que lo registran). Sin bus: sacudida directa.
  const hot = id === 'vehicle' || id === 'large' || id === 'medium' || id === 'small' || id === 'infernal';
  if (world.emitWorld) world.emitWorld({ kind: hot ? 'FIRE_BLAST' : 'HEAVY_IMPACT', x, y, radius: P.impulse.radius, power: P.impulse.power, force: 'MASSIVE', priority: 'IMPORTANT', cameraHandled: true, contactHeight: h } as never);
  else for (const f of world.fighters) {
    const r = f as unknown as { reactToImpulse?: (p: number) => void; dead?: boolean };
    if (!r.reactToImpulse || r.dead) continue;
    const d = Math.hypot(f.x - x, (f.y - y) * 2);
    if (d > 1 && d < P.impulse.radius) r.reactToImpulse(P.impulse.power * (1 - d / P.impulse.radius));
  }
  applyRules(world, id, x, y, dir, o);
  if (P.smoke) {
    const s = P.smoke;
    for (let i = 0; i < n(s.n); i++) {
      const size = R(s.size[0], s.size[1]);
      later(s.delay + i * 70, () => parts.emit({ tex: smokeTex?.key ?? 'fx_smoke', x: x + R(-90, 90), y: cy + R(-30, 30), vx: R(-50, 50), vy: -s.rise * R(0.7, 1.2),
        drag: 0.35, ms: B(s.ms[0], s.ms[1]), s0: size * 0.9 / (smokeTex ? 512 : 96), s1: size * 2.2 / (smokeTex ? 512 : 96), a0: 1, a1: 0,
        tint: s.tint, rot: R(0, 6.28), spin: R(-0.5, 0.5), depth: y + 25, windK: 0.55, category: 'ambient', priority: 'NORMAL' }));
    }
  }
  // Sonido: capas con prioridad del mezclador; atenuado por distancia vía la propia selección.
  for (const s of P.sfx) later(s.delay, () => { if (near > 0.02 || s.delay === 0) world.sfx.play(s.key); });
  return true;
}

/** Distancia elíptica (la profundidad cuenta doble, como el resto del juego). */
export const blastDistance = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, (ay - by) * 2);

/** Fase 1 experimental: daño una vez por objetivo y cadena acotada. */
function applyRules(world: WorldCtx, id: ExplosionId, x: number, y: number, dir: number, o: { source?: Fighter; parent?: ExplosionEvent }): void {
  const R_ = EXPLOSION_RULES;
  if (!R_.profiles.includes(id) || (!R_.damage && !R_.chain)) return;
  const root = o.parent?.root ?? { chained: 0 };
  const ev: ExplosionEvent = { id: ++eventSeq, depth: (o.parent?.depth ?? -1) + 1, chained: 0, hit: new Set([o.source]), root };
  explosionLog.push({ id: ev.id, depth: ev.depth, parent: o.parent?.id ?? null, x: Math.round(x), profile: id }); if (explosionLog.length > 40) explosionLog.shift();
  for (const f of [...world.fighters]) {
    if (ev.hit.has(f) || f.dead) continue;
    const d = blastDistance(f.x, f.y, x, y);
    if (d > R_.radius) continue;
    ev.hit.add(f);
    const t = f as unknown as ChainTarget;
    if (t.explosionHit) {
      if (!R_.chain) continue;
      if (t.fusing) continue; // ya está en su mecha: ni daño ni cupo nuevo
      const lv = R_.propDamage[t.family ?? ''] ?? 0;
      if (lv <= 0) continue;
      // El cupo de cadena se RESERVA al dar el golpe letal (no al estallar tras la mecha):
      // si no, varios coches alcanzados a la vez pasaban el control antes de contar.
      if (t.burst && (t.hp ?? 0) <= lv) {
        if (ev.depth + 1 > R_.maxChainDepth || root.chained >= R_.maxChainPerEvent) { explosionStats.chainBlocked++; continue; }
        root.chained++;
      }
      explosionStats.propHits++;
      t.explosionHit(ev, lv);
      continue;
    }
    if (!R_.damage || (f.team !== 'player' && f.team !== 'enemy') || !o.source || !world.directHit) continue;
    const away = (Math.sign(f.x - x) || dir || 1) as 1 | -1, k = 1 - d / R_.radius;
    const hit: HitData = {
      damage: Math.max(1, Math.round(R_.damage_ * (0.6 + 0.4 * k))), hitstun: 30, hitstop: 6,
      knockbackX: 420 + 260 * k, knockbackY: 340, knockdown: R_.knockdown, level: 'heavy',
      shake: { amp: 4, frames: 8 }, dir: away, px: f.x, py: 120, attackId: `explosion:${ev.id}`, radial: true, fire: true, vfxElement: 'fire',
    };
    const hp0 = f.hp, ok = world.directHit(o.source, f, hit);
    if (ok) explosionStats.characterHits++;
    const entry = explosionLog.find((e) => e.id === ev.id);
    if (entry) (entry.hits ??= []).push(`${f.team}:${Math.round(d)}px:${ok ? Math.round(hp0 - f.hp) : 'rechazado'}`);
  }
}
