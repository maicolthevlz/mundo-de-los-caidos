import type { Fighter } from '../core/Fighter';
import { tlPick, type Timeline } from '../config/kibaFrames';
import type { AttackDefinition } from '../config/kibaMoves';
import type { RelBox } from '../config/types';
import type { HitSpec, MoveDef, MoveHost } from '../entities/KibaSpecials';
import { TICK } from '../config/gameConfig';
import { celAnchor, paintedTiming, sequenceTimeline, vividFrames, hasVividPlate } from './art';
import type { Style } from './tree';
import { clearStrikeTrail, updateStrikeTrail } from './strikeArt';

export const TECHNIQUES = [
  'crescent', 'risingfang', 'piledriver', 'talon', 'cross', 'skydance', 'backdraft',
  'arc', 'coil', 'chain', 'thunderfall', 'horizon', 'edict', 'heaven', 'cataclysm',
  'wolfAir', 'flashAir', 'divineAir', 'divineDown', 'wolfCounter', 'wolfThrow', 'divinePalm', 'divineLift', 'stormSurge', 'divineRush',
] as const;
export type Technique = typeof TECHNIQUES[number];
export type VividMoveId = `VV_${Technique}`;
export type VividCue = `vv_${Technique | 'ascend' | 'descend' | 'wolf' | 'flash' | 'divine' | 'ascensionUnlock' | 'sorenThrow' | 'sorenSweep' | 'sorenRequiem' | 'fangContact' | 'mercuryContact' | 'heavenContact' | 'heelContact'}`;

export const STORM_TICKS = 22 * 60;
export const STORM_MAX = 100;
export const moveId = (id: string): VividMoveId => `VV_${id}` as VividMoveId;

const BLUE = [0x81d1ff, 0xe6fbff] as const;
const GOLD = [0xffc86a, 0xfff8dc] as const;
const RED = [0xd76d48, 0xffbd79] as const;
const TEAL = [0x66dfd3, 0xe9fff5] as const;

const strike: HitSpec = { damage: 7, hitstun: 18, hitstop: 4, kbX: 160, kbY: 0, level: 'medium', shake: [4, 5] };
const slam: HitSpec = { damage: 14, hitstun: 27, hitstop: 8, kbX: 410, kbY: 95, knockdown: true, level: 'heavy', shake: [7, 9] };
const finish: HitSpec = { damage: 24, hitstun: 34, hitstop: 11, kbX: 560, kbY: 190, knockdown: true, level: 'finisher', shake: [9, 12], super: true };
const lift: HitSpec = { ...strike, kbX: 77, kbY: 435, hitstun: 23, damage: 9 };
const box = (x: number, w: number, y = 85, h = 166): RelBox => ({ x, w, y, h });

type Cue = readonly [tick: number, action: (k: MoveHost) => void];
interface Choreography {
  label: string;
  ticks: number;
  cost: number;
  cooldown: number;
  mode?: 'air' | 'super';
  events: readonly Cue[];
}

const airClock = (k: MoveHost) => {
  k.vz -= 1750 * TICK;
  k.z = Math.max(0, k.z + k.vz * TICK);
  if (k.z === 0 && k.vz < 0) k.vz = 0;
};
const dash = (vx: number, vz?: number) => (k: MoveHost) => {
  k.vx = vx * k.facing;
  if (vz !== undefined) k.vz = vz;
};
const worldY = (k: MoveHost) => k.y - k.baseZ;
const target = (k: MoveHost, reach: number) => k.world.fighters
  .filter(f => f.team === 'enemy' && !f.dead && f.canBeHit() && Math.abs(f.y - k.y) < 62 &&
    Math.abs(f.x - k.x) <= reach && Math.abs(f.z - k.z) <= 170)
  .sort((a, b) => Math.abs(a.x - k.x) - Math.abs(b.x - k.x))[0];

function emittingPoint(k: MoveHost, part: 'hand' | 'foot') {
  return (k.md.contactCel ? k.socketAt?.(k.md.contactCel as string, part) : undefined) ?? k.socket(part);
}

function impact(k: MoveHost, id: string, r: RelBox, spec: HitSpec, color: readonly [number, number], hand = true): void {
  k.hitList.clear();
  k.strike(r, spec, id);
  const point = emittingPoint(k, hand ? 'hand' : 'foot');
  const x = point?.x ?? k.x + (r.x + r.w * .68) * k.facing;
  const y = point?.y ?? worldY(k) - k.z - r.y - r.h * .45;
  k.world.effects.arcs(x, y, spec.level === 'finisher' ? 5 : 3, spec.level === 'finisher' ? 132 : 62, k.facing === 1 ? 0 : Math.PI, 2.2, color);
}

function ring(k: MoveHost, id: string, reach: number, spec: HitSpec, color: readonly [number, number], ahead = 0): void {
  k.hitList.clear();
  const x = k.x + k.facing * ahead;
  k.strikeBox({ x0: x - reach, x1: x + reach, b: k.baseZ, t: k.baseZ + 225 }, k.y, { ...spec, radial: true }, id);
  k.world.effects.groundRing(x, worldY(k), reach, 260);
  k.world.effects.arcs(x, worldY(k) - 90, 5, reach * .72, 0, Math.PI * 2, color);
}

function grab(k: MoveHost, reach: number): void {
  const f = k.world.fighters.filter(f => f.team === 'enemy' && !f.dead && f.canBeHit() &&
    f.grabbable(k.techs.grab.heavy) && Math.abs(f.y - k.y) < 54 && Math.abs(f.z - k.z) < 60 &&
    (f.x - k.x) * k.facing >= -20 && (f.x - k.x) * k.facing < reach)
    .sort((a, b) => Math.abs(a.x - k.x) - Math.abs(b.x - k.x))[0];
  if (!f) return;
  k.md.held = f;
  f.onGrabbed(k as unknown as Fighter);
  k.world.sfx.play('grabCatch');
}

function followGrip(k: MoveHost, held: Fighter, tick: number): void {
  const cel = k.md.contactCel as string;
  const point = celAnchor(cel, 'hand') && k.socketAt?.(cel, 'hand');
  const reach = point ? Math.max(64, Math.min(176, (point.x - k.x) * k.facing + 19))
    : 104 + (k.md.high ? tick * 1.7 : -tick * .8);
  const lift = point ? Math.max(0, Math.min(130, worldY(k) - k.z - point.y - held.bodyHeight * .43))
    : k.md.high ? Math.max(0, Math.min(120, (tick - 9) * 8)) : Math.max(0, 64 - Math.abs(tick - 15) * 11);
  held.x = k.clampX(k.x + k.facing * reach);
  held.y = k.y;
  held.z = k.z + lift;
  held.vx = held.vy = held.vz = 0;
}

function throwHeld(k: MoveHost, id: string, high: boolean): void {
  const f = k.md.held as Fighter | undefined;
  if (!f) return;
  k.md.held = undefined;
  k.world.directHit?.(k as unknown as Fighter, f, {
    damage: high ? 24 : 18, hitstun: 27, hitstop: 6, knockbackX: 0, knockbackY: 0, knockdown: false,
    level: 'heavy', shake: { amp: 7, frames: 9 }, dir: k.facing, px: f.x, py: f.baseZ + f.z + 140,
    attackId: id, fxBlue: high,
  });
  if (!high) f.z = Math.min(f.z, 34);
  f.onThrown({ dir: k.facing, vx: high ? 760 : 350, vz: high ? 430 : -260, power: high ? 1.7 : 1.35,
    knockdown: true, from: k as unknown as Fighter, electric: high });
  k.world.effects.shock(f.x, worldY(k) - f.z, high ? 1.25 : .9);
}

function projectile(k: MoveHost, id: string, speed: number, damage: number): void {
  const anchor = emittingPoint(k, 'hand');
  k.spawnProjectile?.({ x: anchor?.x ?? k.x + 72 * k.facing, y: k.y,
    z: Math.max(k.z + 65, anchor ? worldY(k) - anchor.y : k.z + 155),
    dir: k.facing, speed, dmg: damage, tint: BLUE[0], blue: true, label: id, size: .8, life: 65 });
}

function cross(k: MoveHost, spark = true): void {
  const f = target(k, 230);
  if (!f) return;
  const side = k.facing;
  k.reposition(k.clampX(f.x + side * (f.bodyHalfW + (k.bodyHalfW ?? 62) + 7)), k.y);
  k.facing = side === 1 ? -1 : 1;
  k.vx = 0;
  if (spark) k.world.effects.arcs(f.x, worldY(k) - 135, 6, 125, 0, Math.PI * 2, TEAL);
}

function contact(k: MoveHost, id: string, r: RelBox, spec: HitSpec): void {
  k.hitList.clear();
  k.strike(r, spec, id);
}

const moves: Record<Technique, Choreography> = {
  crescent: { label: 'Media Luna', ticks: 43, cost: 18, cooldown: 108, events: [
    [5, dash(330)], [13, k => impact(k, 'VV_CRESCENT_1', box(-35, 235, 51, 144), strike, RED, false)],
    [23, k => ring(k, 'VV_CRESCENT_2', 196, slam, RED)],
  ] },
  risingfang: { label: 'Diente Ascendente', ticks: 33, cost: 17, cooldown: 90, events: [
    [4, dash(440)], [11, k => impact(k, 'VV_RISINGFANG', box(38, 134, 10, 280), lift, RED, false)],
  ] },
  piledriver: { label: 'Quiebrasuelos', ticks: 45, cost: 25, cooldown: 144, events: [
    [5, dash(510)], [11, k => { k.vx = 0; grab(k, 192); }], [21, k => throwHeld(k, 'VV_PILEDRIVER', false)],
    [22, k => ring(k, 'VV_PILE_WAVE', 164, { ...slam, damage: 6 }, RED, 45)],
  ] },
  talon: { label: 'Zarpa Descendente', ticks: 43, cost: 19, cooldown: 116, mode: 'air', events: [
    [1, dash(122, 145)], [11, dash(655, -1020)],
    [14, k => contact(k, 'VV_TALON', box(10, 185, -28, 144), { ...slam, kbY: 0 })],
    [20, k => { k.vx *= .37; }],
  ] },
  cross: { label: 'Paso de Mercurio', ticks: 31, cost: 20, cooldown: 105, events: [
    [3, k => { k.rig.afterimage(0x8affee, .22, 85); dash(850)(k); }],
    [8, k => { k.rig.afterimage(0x72d8ca, .28, 110); cross(k, false); }],
    [12, k => contact(k, 'VV_CROSS', box(-62, 227), { ...strike, hitstun: 26 })],
    [15, k => { k.vx *= .22; }],
  ] },
  skydance: { label: 'Órbita Fugaz', ticks: 40, cost: 21, cooldown: 118, mode: 'air', events: [
    [1, dash(400, 205)], [9, cross], [13, k => impact(k, 'VV_ORBIT_1', box(10, 160, 5, 203), lift, TEAL, false)],
    [22, dash(480, 80)], [25, k => impact(k, 'VV_ORBIT_2', box(-15, 190, 0, 177), strike, TEAL, false)],
  ] },
  backdraft: { label: 'Retorno del Vendaval', ticks: 38, cost: 18, cooldown: 105, events: [
    [2, dash(-570)], [11, k => {
      const f = target(k, 290);
      if (f && (f.x - k.x) * k.facing > 0) {
        f.vx = -k.facing * 460;
        k.world.effects.chainTrail(k.x, worldY(k) - 118, f.x, f.y - f.baseZ - 118, 140, TEAL[0]);
      }
    }],
    [16, dash(730)], [20, k => impact(k, 'VV_BACKDRAFT', box(8, 225, 50), slam, TEAL)],
  ] },
  arc: { label: 'Lanza de Arco', ticks: 34, cost: 18, cooldown: 94, events: [
    [10, k => projectile(k, 'VV_ARC', 980, 13)], [11, dash(-215)],
  ] },
  coil: { label: 'Bobina Ascendente', ticks: 41, cost: 23, cooldown: 110, events: [
    [8, k => impact(k, 'VV_COIL_1', box(24, 146, 45, 155), { ...lift, kbY: 225 }, BLUE)],
    [18, k => impact(k, 'VV_COIL_2', box(24, 170, 118, 250), { ...lift, damage: 11 }, BLUE)],
  ] },
  chain: { label: 'Cadena de Zeus', ticks: 43, cost: 26, cooldown: 137, events: [
    [10, k => impact(k, 'VV_CHAIN', box(32, 216), strike, BLUE)],
    [20, k => {
      const origin = k.victims[0];
      if (!origin) return;
      const others = k.world.fighters.filter(f => f.team === 'enemy' && f !== origin && f.canBeHit() &&
        Math.abs(f.y - origin.y) < 148 && Math.abs(f.x - origin.x) < 310)
        .sort((a, b) => Math.abs(a.x - origin.x) - Math.abs(b.x - origin.x)).slice(0, 2);
      for (const f of others) {
        k.world.effects.chainTrail(origin.x, origin.y - origin.baseZ - origin.z - 136, f.x, f.y - f.baseZ - f.z - 136, 220, BLUE[0]);
        k.strikeBox({ x0: f.x - 44, x1: f.x + 44, b: f.baseZ + f.z, t: f.baseZ + f.z + 260 },
          f.y, { ...strike, damage: 10, hitstop: 6, radial: true }, 'VV_CHAIN_LINK');
      }
    }],
  ] },
  thunderfall: { label: 'Cisma de Tormenta', ticks: 44, cost: 26, cooldown: 143, mode: 'air', events: [
    [7, k => { projectile(k, 'VV_THUNDERFALL', 660, 8); k.md.mark = k.x + k.facing * 238; }],
    [12, dash(-170, -880)], [24, k => ring(k, 'VV_THUNDERFALL_MARK', 145, slam, BLUE, (k.md.mark - k.x) * k.facing)],
  ] },
  horizon: { label: 'Horizonte Partido', ticks: 70, cost: 62, cooldown: 270, mode: 'super', events: [
    [15, k => ring(k, 'VV_HORIZON_1', 135, { ...strike, super: true }, BLUE, 130)],
    [27, k => ring(k, 'VV_HORIZON_2', 158, { ...lift, super: true }, BLUE, 310)],
    [39, k => ring(k, 'VV_HORIZON_3', 190, finish, GOLD, 520)],
  ] },
  edict: { label: 'Edicto Celeste', ticks: 45, cost: 22, cooldown: 130, events: [
    [14, k => ring(k, 'VV_EDICT_IN', 128, { ...lift, kbY: 156 }, GOLD)],
    [26, k => ring(k, 'VV_EDICT_OUT', 267, slam, GOLD)],
  ] },
  heaven: { label: 'Presa del Cielo', ticks: 47, cost: 26, cooldown: 156, events: [
    [3, dash(525)], [11, k => { k.vx = 0; grab(k, 215); k.md.high = true; }],
    [16, k => { if (k.md.held) { k.vz = 320; k.md.grabJump = true; } }],
    [24, k => throwHeld(k, 'VV_HEAVEN', true)],
    [25, k => contact(k, 'VV_HEAVEN_FAN', box(50, 240, 45, 245), lift)],
  ] },
  cataclysm: { label: 'Cielo sin Trono', ticks: 77, cost: 70, cooldown: 420, mode: 'super', events: [
    [14, k => { k.world.cam.punchZoom(.075, 9, 7, 24); ring(k, 'VV_CIELO_1', 160, lift, GOLD); }],
    [27, k => ring(k, 'VV_CIELO_2', 225, { ...strike, kbX: 0, kbY: 165 }, BLUE)],
    [41, k => ring(k, 'VV_CIELO_3', 278, { ...strike, kbX: 0, kbY: 165 }, GOLD)],
    [53, k => { k.world.effects.flash(.24, 180); ring(k, 'VV_CIELO_FINAL', 422, finish, GOLD); }],
  ] },
  wolfAir: { label: 'Patada de presa', ticks: 34, cost: 0, cooldown: 24, mode: 'air', events: [
    [4, dash(505, -420)], [10, k => impact(k, 'VV_WOLF_AIR', box(8, 170, -42, 183), slam, RED, false)],
  ] },
  flashAir: { label: 'Descarga de paso', ticks: 30, cost: 0, cooldown: 24, mode: 'air', events: [
    [3, dash(690, 130)], [9, k => impact(k, 'VV_FLASH_AIR', box(-12, 172, 34, 150), strike, TEAL)],
    [16, dash(-360, -180)],
  ] },
  divineAir: { label: 'Caída del Trono', ticks: 33, cost: 0, cooldown: 24, mode: 'air', events: [
    [5, dash(280, -615)], [13, k => impact(k, 'VV_DIVINE_AIR', box(0, 232, 10, 190), slam, GOLD, false)],
  ] },
  divineDown: { label: 'Mandato de Tierra', ticks: 39, cost: 16, cooldown: 93, events: [
    [12, k => ring(k, 'VV_DIVINE_DOWN', 194, slam, GOLD, 96)],
  ] },
  wolfCounter: { label: 'Réplica del Colmillo', ticks: 31, cost: 0, cooldown: 62, events: [
    [2, dash(-95)], [7, dash(377)], [11, k => contact(k, 'VV_WOLF_COUNTER', box(18, 174, 53, 165), {
      ...slam, damage: 11, kbX: 252, hitstop: 7,
    })], [14, k => { k.vx *= .3; }],
  ] },
  wolfThrow: { label: 'Derribo de cadera', ticks: 37, cost: 0, cooldown: 78, events: [
    [4, dash(250)], [9, k => { k.vx = 0; grab(k, 158); }],
    [20, k => throwHeld(k, 'VV_WOLF_THROW', false)],
  ] },
  divinePalm: { label: 'Palma del Firmamento', ticks: 28, cost: 12, cooldown: 74, events: [
    [5, dash(325)], [12, k => impact(k, 'VV_DIVINE_PALM', box(40, 208, 65), {
      ...strike, damage: 11, hitstop: 6, kbX: 330,
    }, GOLD)],
  ] },
  divineRush: { label: 'Palma divina en carrera', ticks: 30, cost: 0, cooldown: 0, events: [
    [0,dash(460)], [3,dash(530)], [6,dash(570)], [11,dash(225)],
    [12,k=>{
      const palm=emittingPoint(k,'hand');
      const reach=palm?Math.max(78,(palm.x-k.x)*k.facing):132;
      const height=palm?worldY(k)-k.z-palm.y:164;
      contact(k,'VV_DIVINE_RUSH',box(reach-48,100,Math.max(22,height-60),120),
        {...strike,damage:12,kbX:295,hitstop:6});
    }],
    [14,k=>{k.vx*=.36;}],
    [18,k=>{k.vx=0;}],
  ] },
  divineLift: { label: 'Tracción divina', ticks: 34, cost: 14, cooldown: 88, events: [
    [9, k => { grab(k, 178); k.md.high = true; }],
    [13, k => { if (k.md.held) { k.vz = 285; k.md.grabJump = true; } }],
    [19, k => {
      if (k.md.held) throwHeld(k, 'VV_DIVINE_LIFT', true);
      else impact(k, 'VV_DIVINE_LIFT_UP', box(22, 156, 70, 220), lift, GOLD);
    }],
  ] },
  stormSurge: { label: 'Juicio del Firmamento', ticks: 56, cost: 50, cooldown: 247, mode: 'super', events: [
    [17, k => {
      k.world.cam.punchZoom(.047, 4, 6, 17);
      ring(k, 'VV_STORM_SURGE_LIFT', 140, { ...lift, super: true }, GOLD, 110);
    }],
    [32, k => ring(k, 'VV_STORM_SURGE_IMPACT', 235, finish, GOLD, 190)],
  ] },
};

// Contact keys are placed on simulation ticks so the rendered cel and the
// active volume are sampled from the same part of each choreography.
const CONTACT_KEYS: Record<Technique, readonly (readonly [tick: number, cel: number])[]> = {
  crescent: [[13, 4], [23, 9]], risingfang: [[11, 5]], piledriver: [[11, 4], [21, 7]],
  talon: [[14, 6]], cross: [[12, 7]], skydance: [[13, 4], [25, 7]], backdraft: [[20, 8]],
  arc: [[10, 6]], coil: [[8, 4], [18, 7]], chain: [[10, 4], [20, 7]],
  thunderfall: [[7, 4], [24, 8]], horizon: [[15, 6], [27, 8], [39, 10]],
  edict: [[14, 5], [26, 7]], heaven: [[11, 3], [24, 8]],
  cataclysm: [[14, 5], [27, 7], [41, 10], [53, 12]],
  wolfAir: [[10, 4]], flashAir: [[9, 4]], divineAir: [[13, 6]], divineDown: [[12, 5]],
  wolfCounter: [[11, 4]], wolfThrow: [[9, 2], [20, 5]], divinePalm: [[12, 4]],
  divineLift: [[9, 2], [19, 5]], stormSurge: [[17, 3], [32, 6]], divineRush:[[12,7]],
};

const PLATE_CONTACTS: Partial<typeof CONTACT_KEYS> = {
  crescent: [[13, 4], [23, 6]], risingfang: [[11, 4]], piledriver: [[11, 3], [21, 6]],
  talon: [[14, 4]], cross: [[12, 5]], skydance: [[13, 3], [25, 5]], backdraft: [[20, 6]],
  arc: [[10, 5]], coil: [[8, 3], [18, 5]], chain: [[10, 3], [20, 5]], thunderfall: [[7, 3], [24, 7]],
  horizon: [[15, 3], [27, 5], [39, 6]], edict: [[14, 3], [26, 5]], heaven: [[11, 2], [24, 6]],
  cataclysm: [[14, 2], [27, 3], [41, 5], [53, 6]],
};

function choreography(name: Technique, total: number): Timeline {
  const cells = vividFrames(name);
  const timing = paintedTiming(name);
  if (timing?.cadence?.length === cells.length) return cells.map((cell, index) => [cell, timing.cadence![index]]);
  const markings = timing?.beats ??
    (hasVividPlate(name) ? PLATE_CONTACTS[name] : undefined) ?? CONTACT_KEYS[name];
  const contacts = markings.filter(([, cel]) => cel < cells.length);
  const anchors = [[0, 0], ...contacts, [total, cells.length]] as const;
  return cells.map((cell, i) => {
    let segment = 0;
    while (i >= anchors[segment + 1][1]) segment++;
    const [t0, c0] = anchors[segment];
    const [t1, c1] = anchors[segment + 1];
    return [cell, Math.floor(t0 + (t1 - t0) * (i - c0) / (c1 - c0))];
  });
}

export const VIVID_MOVES: Partial<Record<VividMoveId, MoveDef>> = {};
export const VIVID_COOLDOWN: Partial<Record<VividMoveId, number>> = {};

for (const name of TECHNIQUES) {
  const def = moves[name];
  const id = moveId(name);
  const timeline = choreography(name, def.ticks);
  VIVID_COOLDOWN[id] = def.cooldown;
  VIVID_MOVES[id] = {
    id, label: def.label, state: def.mode === 'air' ? 'AIR_SPECIAL' : def.mode === 'super' ? 'SUPER' : 'SPECIAL',
    meter: def.mode === 'super' ? 'super' : 'energy', cost: def.cost, blend: 0,
    start(k) {
      k.vx = 0;
      k.vy = 0;
      k.world.sfx.play(`vv_${name}`);
      if (def.mode === 'super') k.invuln = Math.max(k.invuln, def.ticks);
    },
    tick(k, f) {
      k.vx *= .87;
      k.md.contactCel = tlPick(timeline, f);
      if (k.md.grabJump) airClock(k);
      const held = k.md.held as Fighter | undefined;
      if (held) followGrip(k, held, f);
      for (const [at, action] of def.events) if (f === at) action(k);
      if (!held && k.md.held) followGrip(k, k.md.held as Fighter, f);
      if (def.mode === 'air') {
        const was = k.z;
        airClock(k);
        if (was > 0 && k.z === 0 && name === 'talon') ring(k, 'VV_TALON_LAND', 145, slam, RED);
        if (was > 0 && k.z === 0 && name === 'divineAir') ring(k, 'VV_DIVINE_LAND', 195, slam, GOLD);
      }
      updateStrikeTrail(name, k, f, k.md.contactCel);
    },
    done: (_k, f) => f + 1 >= def.ticks,
    pose: (_k, f) => tlPick(timeline, f),
    canAttackCancel: (_k, f) => def.mode === undefined && f >= def.ticks - 6,
    end(k) {
      clearStrikeTrail(k);
      const held = k.md.held as Fighter | undefined;
      held?.onGrabEnd('drop', k.facing);
      k.md.held = undefined;
    },
  };
}

export const VIVID_LAUNCH_WINDOWS: Partial<Record<VividMoveId, readonly [number, number]>> = {
  VV_risingfang: [12, 30], VV_coil: [19, 36], VV_divineLift: [20, 31],
};
export const STORM_MOVES = {
  neutral: 'VV_divinePalm', upper: 'VV_divineLift', down: 'VV_divineDown',
  air: 'VV_divineAir', ultimate: 'VV_stormSurge',
} as const;

export function styleAir(style: Style): VividMoveId | undefined {
  if (style === 'original') return;
  return moveId(`${style}Air`);
}

const styleData = {
  wolf: [[7, 3, 15, 9, 159, 88], [10, 4, 15, 13, 178, 180], [12, 4, 21, 18, 238, 365]],
  flash: [[4, 3, 9, 6, 151, 48], [5, 3, 10, 7, 181, 72], [6, 3, 10, 8, 175, 110], [8, 4, 14, 12, 243, 300]],
  divine: [[7, 4, 11, 11, 188, 80], [8, 4, 13, 13, 200, 175], [11, 5, 19, 19, 266, 330]],
} as const;
const comboContactFrames = { wolf: [2, 4, 4], flash: [2, 2, 3, 4] } as const;
type ActiveStyle = keyof typeof styleData;
const tables = new Map<ActiveStyle, Record<string, AttackDefinition>>();

export function styleAttacks(style: Style, base: Record<string, AttackDefinition>): Record<string, AttackDefinition> {
  if (style === 'original') return base;
  const existing = tables.get(style);
  if (existing) return existing;
  const chain = styleData[style];
  const result: Record<string, AttackDefinition> = {};
  chain.forEach(([baseStartup, active, baseRecovery, damage, reach, knockbackY], index) => {
    const id = `ATTACK_${index + 1}` as AttackDefinition['id'];
    const last = index === chain.length - 1;
    const name = `${style}Combo${index + 1}`;
    const painted = paintedTiming(name);
    const startup = Math.max(baseStartup, painted?.contact ?? 0);
    const remaining = painted?.contact === undefined ? 0 : vividFrames(name).length - painted.contact;
    const recovery = Math.max(baseRecovery, remaining - active);
    const total = startup + active + recovery;
    const contactFrame = painted?.contact ??
      (style !== 'divine' && hasVividPlate(name) ? comboContactFrames[style][index] : undefined);
    const anim = sequenceTimeline(name, total, startup, contactFrame);
    result[id] = {
      ...base.ATTACK_1, id, startup, active, recovery, damage, knockbackY,
      animation: tlPick(anim, startup), anim,
      hitbox: box(style === 'wolf' && last ? -36 : 17, reach, style === 'wolf' ? 35 : 70, 170),
      hitboxByFrame: undefined, poses: undefined,
      level: last ? 'finisher' : style === 'flash' ? 'light' : 'medium',
      hitstop: last ? 9 : 4, hitstun: last ? 28 : 17,
      shake: { amp: last ? 7 : 3, frames: last ? 9 : 5 },
      knockdown: last, knockbackX: last ? 405 : 90,
      comboWindow: [startup + active - 1, total - 3],
      moveCancelAt: total - 4,
      lunge: { speed: style === 'flash' ? 570 + index * 45 : 300 + index * 55, frames: startup + 1 },
      cancelInto: last ? [] : [`ATTACK_${index + 2}` as AttackDefinition['id']],
    };
  });
  tables.set(style, result);
  return result;
}
