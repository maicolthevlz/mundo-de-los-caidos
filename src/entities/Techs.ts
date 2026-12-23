import { ElectricArcs } from '../vfx/ElectricArc';
import { DestructibleProp } from './DestructibleProp';
import { CARRY_RULES } from '../config/carry';
import { FEEL, TICK } from '../config/gameConfig';
import { tlPick } from '../config/kibaFrames';
import type { Fighter } from '../core/Fighter';
import type { PoseFx, StrikeCfg, ThrowCfg } from '../config/techs';
import type { HitData } from '../config/types';
import { HitSpec, MoveDef, MoveHost, TechMoveId } from './KibaSpecials';
import { KIBA_ART, canonicalPose } from '../config/kibaCanonical';
import {hasSorenArt,sorenFrame,sorenContactTimeline,SOREN_ART} from '../config/sorenArt';
import { BODY_GAP } from '../core/bodyCollision';

// =====================================================================
//  TECHS — técnicas comunes implementadas UNA vez y dirigidas por config/techs.ts (TechSet por personaje).
//  Contrato MoveDef (el mismo de especiales y supers). Coste 0: no gastan energía. Estados: SPECIAL (suelo) / AIR_SPECIAL (aire).
//  Agarre: GRAB → enemigo en estado GRABBED (sin control, con timeout) → golpe / lanzamiento / slam / reposición.
// =====================================================================
const approach = (v: number, t: number, d: number) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
const mid = (k: MoveHost, h = 120) => k.y - k.z - h;
const SPEC = (s: StrikeCfg): HitSpec => ({ damage: s.dmg, hitstun: s.stun, hitstop: s.stop, kbX: s.kbX, kbY: s.kbY, knockdown: s.knockdown, level: s.level, shake: s.shake });
const setFx = (k: MoveHost, fx?: PoseFx) => { k.pfx = fx ? { ...fx } : {}; };
const lerpFx = (a: PoseFx | undefined, b: PoseFx | undefined, t: number): PoseFx => {
  const g = (v: number | undefined, d: number) => v ?? d;
  return { rot: g(a?.rot, 0) + (g(b?.rot, 0) - g(a?.rot, 0)) * t, ox: g(a?.ox, 0) + (g(b?.ox, 0) - g(a?.ox, 0)) * t, oy: g(a?.oy, 0) + (g(b?.oy, 0) - g(a?.oy, 0)) * t,
    sx: g(a?.sx, 1) + (g(b?.sx, 1) - g(a?.sx, 1)) * t, sy: g(a?.sy, 1) + (g(b?.sy, 1) - g(a?.sy, 1)) * t };
};

const base = (id: TechMoveId, label: string): Pick<MoveDef, 'id' | 'label' | 'meter' | 'cost' | 'blend'> => ({ id, label, meter: 'energy', cost: 0, blend: 1 });

// ---------------------------------------------------------------------
//  Golpe genérico (suelo / launcher / run attack / ataque a enemigos tumbados)
// ---------------------------------------------------------------------
function strikeMove(id: TechMoveId, label: string, pick: (k: MoveHost) => StrikeCfg, opts: { ground?: boolean; run?: boolean } = {}): MoveDef {
  const total = (c: StrikeCfg) => c.startup + c.active + c.recovery;
  return {
    ...base(id, label), state: 'SPECIAL',
    start(k) {
      const c = pick(k);
      k.md = { hit: false };
      const ax = k.axis();
      if (ax.x !== 0 && !opts.run) k.facing = ax.x > 0 ? 1 : -1;
      k.hitList.clear();
      if (opts.run) k.vx = k.facing * (c.lunge ?? 600);
      else k.vx = 0;
      k.vy *= 0.2;
      k.world.sfx.play(c.level === 'heavy' || c.level === 'finisher' ? 'whoosh_heavy' : 'whoosh');
    },
    tick(k, f) {
      const c = pick(k);
      const act0 = c.startup, act1 = c.startup + c.active;
      if(f===act0)k.world.sfx.play(id==='LAUNCHER'?'throwBody':id==='GROUND_ATTACK'?'landHeavy':'whoosh_heavy');
      if (f < act0) setFx(k, c.fx?.[0]); else setFx(k, lerpFx(c.fx?.[1], undefined, Math.min(1, (f - act1) / Math.max(1, c.recovery * 0.9))));
      if (opts.run) {
        k.vx = f < act1 ? k.facing * (c.lunge ?? 600) * (1 - 0.25 * (f / act1)) : approach(k.vx, 0, 4200 * TICK);
        if (f % 2 === 0 && f < act1) k.rig.afterimage(k.techs.run.trail, 0.35, 140);
      } else if (c.lunge) k.vx = f < act0 + 2 ? k.facing * c.lunge * (1 - f / (act0 + 3)) : approach(k.vx, 0, 6000 * TICK);
      else k.vx = approach(k.vx, 0, 8000 * TICK);
      k.vy = approach(k.vy, 0, 6000 * TICK);
      if (f >= act0 && f < act1) k.strike(c.box, { ...SPEC(c), ground: !!opts.ground }, id);
      // SACUDIDA DE SUELO (sólo el frame de impacto): onda a ras, NO marcada como
      // `ground`, así alcanza a los enemigos en pie y a los destruibles de alrededor.
      if (c.quake && f === act0) {
        const w = k.world, q = c.quake;
        k.strikeBox({ x0: k.x - q.r, x1: k.x + q.r, b: 0, t: 150 }, k.y,
          { damage: q.dmg, hitstun: q.stun, hitstop: 6, kbX: q.kb, kbY: 0, level: 'heavy', shake: [6, 9], radial: true, knockdown: !!q.knockdown }, `${id}_QUAKE`);
        w.effects.shock(k.x, (k.y - k.baseZ), 1.3);
        w.effects.groundRing(k.x, (k.y - k.baseZ), q.r * 0.9, 420, k.waveElement);
        w.effects.groundRing(k.x, (k.y - k.baseZ), q.r * 0.55, 300, k.waveElement);
        w.effects.dust(k.x, (k.y - k.baseZ), 9, 150);
        w.fx?.play('prod_hercules_slam',k.x,k.y,{depth:k.y-2,scale:q.r*2/520});
        w.effects.shockwave(k.x, (k.y - k.baseZ) - 30, 1.2, 0x9fd8ff, k.y);
        w.cam.hit(9, 12, 0);
        w.sfx.play('thud');
      }
    },
    onHit(k) {
      k.md.hit = true;
      const c = pick(k), w = k.world;
      if (c.impact === 'ground') { w.effects.shock(k.x + k.facing * 120, (k.y - k.baseZ), 0.8); w.effects.dust(k.x + k.facing * 120, (k.y - k.baseZ), 4, 70); }
      else if (c.impact === 'shock') w.effects.shock(k.x + k.facing * 110, (k.y - k.baseZ), 0.6);
    },
    pose: (k, f) => { const c = pick(k); return c.anim ? tlPick(c.anim, f) : f < c.startup ? c.pose[0] : c.pose[1]; },
    done: (k, f) => f >= total(pick(k)) - 1,
    canMoveCancel: (k, f) => f >= total(pick(k)) - 6,
    canAttackCancel: (k, f) => { const c = pick(k); return !!k.md.hit && f >= c.startup + c.active + 3 && id !== 'RUN_ATTACK'; },
  };
}

// ---------------------------------------------------------------------
//  Ataques aéreos: AIR_ATTACK (golpe horizontal) y AIR_DIVE (picado: patada meteoro / ancla / body slam)
// ---------------------------------------------------------------------
const GRAV_UP = 2800, GRAV_DOWN = 3900;
/** Rebote de Kiba sobre el cuerpo que acaba de clavar con el remate descendente. */
const SLAM_REBOUND = { vz: 380, vx: 90 };
const airFall = (k: MoveHost, f: number): boolean => {
  k.vy = 0;
  k.vz -= (k.vz > 0 ? GRAV_UP : GRAV_DOWN) * k.gravMul * TICK;
  k.z += k.vz * TICK;
  k.vx = approach(k.vx, 0, 500 * TICK);
  if (k.z <= 0 && f > 1) { k.z = 0; k.vz = 0; return true; }
  return false;
};

const AIR_ATTACK: MoveDef = {
  ...base('AIR_ATTACK', 'Air attack'), state: 'AIR_SPECIAL',
  start(k) {
    k.md = { landed: false, hit: false, chase: !!k.airPartner };
    const ax = k.axis();
    if (ax.x !== 0) k.facing = ax.x > 0 ? 1 : -1;
    k.hitList.clear();
    // Golpe aéreo suelto: frena el salto (patada "colgada"). En persecución conserva el
    // impulso: el muelle de altura de steerChase lo coloca a la altura del rival.
    if (!k.md.chase) k.vz = Math.max(k.vz, 140) * .6;
    if (k.charId === 'KIBA' && !k.md.chase) k.vx = k.facing * Math.max(280,Math.abs(k.vx));
    k.world.sfx.play(k.charId === 'KIBA' ? 'whoosh_heavy' : 'whoosh');
  },
  tick(k, f) {
    const c = k.techs.air.a;
    if (f < c.startup) { setFx(k, c.fx?.[0]); k.vz *= 0.9; } else setFx(k, c.fx?.[1]);
    if (f === c.startup && k.md.follow) k.world.sfx.playDetail('flashPunch', .25);
    if (airFall(k, f)) { k.md.landed = true; k.world.sfx.play('landSoft'); k.world.effects.dust(k.x, (k.y - k.baseZ), 4, 40); }
    if (f >= c.startup && f < c.startup + c.active) {
      const sweep = k.charId === 'KIBA' && !k.md.chase && !k.md.follow;
      const spec = sweep
        ? {...SPEC(c),damage:c.dmg+2,knockdown:true,level:'heavy' as const,kbX:390,kbY:110,hitstop:6,shake:[4,7] as [number,number]}
        : SPEC(c);
      if (k.md.chase) { spec.kbX = 115; spec.kbY = 270; }
      const box = sweep ? {x:34,w:160,y:44,h:148} : c.box;
      k.strike(box, spec, k.md.follow ? 'AIR_FOLLOW' : 'AIR_ATTACK');
    }
  },
  onHit(k) {
    k.md.hit = true;
    if (k.charId !== 'KIBA' || k.md.chase) k.vz = Math.max(k.vz,180);
  },
  pose(k, f) {
    const c = k.techs.air.a;
    if (k.charId === 'KIBA') {
      const pose = f < c.startup ? canonicalPose('air',0)
        : f < c.startup + c.active ? canonicalPose(k.md.chase ? 'combo4' : 'flash', k.md.chase ? 8 : 12)
        : canonicalPose('jump',16);
      if (pose) return pose;
    }
    return c.anim ? tlPick(c.anim,f) : f < c.startup ? c.pose[0] : c.pose[1];
  },
  done: (k, f) => !!k.md.landed || (k.z <= 0 && f > 6),
  canMoveCancel: (k, f) => !!k.md.landed && f > 4,
};

const AIR_FOLLOW: MoveDef = {
  ...AIR_ATTACK, id: 'AIR_FOLLOW', label: 'Segundo golpe aéreo',
  start(k) { AIR_ATTACK.start(k); k.md.follow = true; },
  pose(k, f) {
    const c = k.techs.air.a;
    const pose = f < c.startup ? canonicalPose('air',12)
      : f < c.startup + c.active ? canonicalPose('flash',12) : canonicalPose('air',0);
    return pose ?? AIR_ATTACK.pose(k,f);
  },
};

/**
 * TERCER GOLPE AÉREO — "Patada de tormenta": la patada alta cargada de rayo del
 * combo terrestre (combo4), ejecutada en suspensión. Es el golpe que DESCARGA:
 * el rayo sostiene al rival un instante (Enemy.shockT) y lo deja a la altura
 * justa para el remate descendente. Sin él la cadena aérea eran dos toques
 * iguales y un picado; ahora tiene un clímax antes del cierre.
 */
const AIR_STORM_SPEC = { dmg: 7, stun: 30, stop: 7, kbX: 150, kbY: 300, startup: 4, active: 5 };
const AIR_STORM: MoveDef = {
  ...base('AIR_STORM', 'Patada de tormenta'), state: 'AIR_SPECIAL',
  start(k) {
    k.md = { landed: false, hit: false, storm: true }; const ax = k.axis(); if (ax.x !== 0) k.facing = ax.x > 0 ? 1 : -1;
    k.hitList.clear(); k.vz = Math.max(k.vz, 260); k.world.sfx.play('whoosh_heavy');
  },
  tick(k, f) {
    const S = AIR_STORM_SPEC;
    if (f < S.startup) { k.vz = approach(k.vz, 120, 2400 * TICK); k.pfx = { rot: -6 }; }
    else k.pfx = { rot: 4 };
    if (f === S.startup) { k.world.sfx.playDetail('thunderKick', .29); k.rig.afterimage(0x7fd0ff, .25, 105); }
    if (airFall(k, f)) { k.md.landed = true; k.world.sfx.play('landSoft'); k.world.effects.dust(k.x, (k.y - k.baseZ), 4, 40); }
    if (f >= S.startup && f < S.startup + S.active)
      k.strike({ x: 20, w: 175, y: 90, h: 170 }, { damage: S.dmg, hitstun: S.stun, hitstop: S.stop, kbX: S.kbX, kbY: S.kbY, level: 'heavy', shake: [4, 7] }, 'AIR_STORM');
  },
  onHit(k) { k.md.hit = true; k.vz = Math.max(k.vz, 240); },
  // combo4: 0 = recogida · 4 = rodilla arriba · 8 = patada extendida con rayo · 13 = recuperación.
  pose(k, f) { const S = AIR_STORM_SPEC; return canonicalPose('combo4', f < 2 ? 0 : f < S.startup ? 4 : f < S.startup + S.active + 3 ? 8 : 13) ?? AIR_ATTACK.pose(k, f); },
  done: (k, f) => !!k.md.landed || (k.z <= 0 && f > 6),
  canMoveCancel: (k, f) => !!k.md.landed && f > 4,
};

/**
 * PATADA AÉREA DE DERRIBO ("Raijin Kick") — el ataque aéreo principal de Kiba.
 * Una acción completa con los dibujos reales, no una pose: recoge el cuerpo, monta la
 * rodilla con giro de cadera, extiende la pierna en diagonal descendente, empuja (follow
 * through), recoge la pierna, desciende y aterriza. La caja de golpe va donde está el PIE
 * medido en el dibujo y la electricidad recorre la pierna de la cadera al pie.
 * Contra un rival en el aire lo clava hacia el suelo; en tierra lo derriba; la masa,
 * la armadura y la guardia del rival deciden el resto (reglas de Enemy.receiveHit).
 */
const AIR_KICK_SPEC = { dmg: 9, stun: 30, stop: 7, kbX: 430, kbY: 160, tuck: 3, chamber: 6, extend: 8, hit: [8, 13] as const, follow: 14, retract: 19 };
const RUNATK_T = [0, 2, 4, 7, 10, 16];
const hipOf = (k: MoveHost) => () => ({ x: k.x + k.facing * 12, y: k.y - k.z - 150 });
const footOf = (k: MoveHost) => () => k.socket('foot') ?? { x: k.x + k.facing * 150, y: k.y - k.z - 120 };
const AIR_KICK: MoveDef = {
  ...base('AIR_KICK', 'Patada aérea de derribo'), state: 'AIR_SPECIAL',
  start(k) {
    k.md = { landed: false, hit: false };
    const ax = k.axis(); if (ax.x !== 0) k.facing = ax.x > 0 ? 1 : -1;
    k.hitList.clear();
    k.vz = Math.max(k.vz, 80) * 0.55;                    // suspensión breve: el cuerpo se recoge
    k.world.sfx.play('whoosh');
  },
  tick(k, f) {
    const S = AIR_KICK_SPEC, w = k.world;
    if (f < S.tuck) k.vz *= 0.9;
    if (f === S.extend) {
      // la pierna se dispara hacia abajo-delante y arrastra al cuerpo con ella
      k.vz = Math.min(k.vz, -240); k.vx = k.facing * Math.max(Math.abs(k.vx), 320);
      w.sfx.playDetail('thunderKick', .3); w.sfx.play('whoosh_heavy');
      k.rig.afterimage(0x7fd0ff, .22, 110);
      ElectricArcs.of(w.scene).spawn({ from: hipOf(k), to: footOf(k), appear: 40, charge: 30,
        release: (S.hit[1] - S.hit[0]) * 17, fade: 150, power: 0.75, branches: 0.9, depth: () => k.y + 20 });
    }
    // giro de cadera: se carga hacia atrás, suelta hacia delante y empuja en el contacto
    k.pfx = { rot: f < S.tuck ? -3 : f < S.chamber ? -8 + (f - S.tuck) : f < S.extend ? 4 : f < S.follow ? 12 - (f - S.extend) * 0.5 : f < S.retract ? 4 : 0 };
    if (airFall(k, f)) { k.md.landed = true; w.sfx.play('landSoft'); w.effects.dust(k.x, k.y - k.baseZ, 4, 40); return; }
    if (f >= S.hit[0] && f < S.hit[1]) {
      const foot = footOf(k)(), fwd = (foot.x - k.x) * k.facing, h = (k.y - k.z - k.baseZ) - foot.y;
      k.strike({ x: fwd - 62, w: 124, y: h - 72, h: 144 }, { damage: S.dmg, hitstun: S.stun, hitstop: S.stop, kbX: S.kbX, kbY: S.kbY,
        knockdown: true, level: 'heavy', shake: [4, 8] }, 'AIR_KICK');
    }
  },
  onHit(k) {
    if (k.md.hit) return;
    k.md.hit = true;
    // transferencia de fuerza: el pie se clava y el cuerpo de Kiba rebota un poco hacia atrás
    k.vz = Math.max(k.vz, 160); k.vx = -k.facing * 90;
    const foot = footOf(k)(), arcs = ElectricArcs.of(k.world.scene);
    for (let i = 0; i < 3; i++) {
      const a = -0.6 + i * 0.6, l = 46 + i * 10;
      arcs.spawn({ from: () => foot, to: () => ({ x: foot.x + k.facing * Math.cos(a) * l, y: foot.y + Math.sin(a) * l + 20 }), appear: 20, charge: 20, release: 70, fade: 140, power: 0.6, branches: 0.6, depth: () => k.y + 30 });
    }
  },
  pose(k, f) {
    const S = AIR_KICK_SPEC;
    const pose = f < S.tuck ? canonicalPose('air', 0)
      : f < S.chamber ? canonicalPose('runatk', RUNATK_T[1])
      : f < S.extend ? canonicalPose('runatk', RUNATK_T[2])
      : f < S.follow ? canonicalPose('runatk', RUNATK_T[3])
      : f < S.retract ? canonicalPose('air', 12)
      : canonicalPose('jump', 14);
    return pose ?? AIR_ATTACK.pose(k, f);
  },
  done: (k, f) => !!k.md.landed || (k.z <= 0 && f > 6),
  canMoveCancel: (k, f) => !!k.md.landed && f > 4,
};

const AIR_DIVE: MoveDef = {
  ...base('AIR_DIVE', 'Air dive'), state: 'AIR_SPECIAL',
  start(k) { k.md = { phase: 0, landF: -1, slam: !!k.airPartner }; const ax = k.axis(); if (ax.x !== 0) k.facing = ax.x > 0 ? 1 : -1; k.hitList.clear(); k.vx = k.facing * 120; k.vz *= 0.1; },
  tick(k, f) {
    const D = k.techs.air.dive, d = k.md, w = k.world;
    k.vy = 0;
    if (d.phase === 0) { // suspensión breve: se ve la anticipación
      k.vz = approach(k.vz, 0, 6000 * TICK); k.z += k.vz * TICK; k.pfx = { rot: -D.rot * 0.4 };
      if (f >= 4) {
        d.phase = 1;
        d.diveF = f;
        const target = d.slam ? k.airPartner : null;
        const ahead = target ? (target.x - k.x) * k.facing : 0;
        k.vx = k.facing * Math.max(260, Math.min(540, (ahead - 75) * 7));
        k.vz = D.vz;
        k.hitList.clear();
        w.sfx.play('whoosh_heavy');
      }
      return;
    }
    if (d.phase === 1) {
      k.pfx = { rot: k.charId === 'KIBA' ? 24 : D.rot, ox: 8 };
      // Tras clavar al rival, Kiba rebota sobre su cuerpo: el enemigo llega antes al suelo
      // (golpe seco + rebote) y Kiba aterriza un instante después con su onda.
      if (d.rebound) k.vz -= GRAV_DOWN * k.gravMul * TICK;
      k.z += k.vz * TICK;
      if ((f - (d.diveF as number)) % (d.slam ? 4 : 2) === 0)
        k.rig.afterimage(k.techs.run.trail, d.slam ? .18 : .4, d.slam ? 70 : 130);
      const slam = !!d.slam;
      k.strike(D.box, { damage: D.dmg, hitstun: D.stun, hitstop: 6, kbX: D.kbX, kbY: D.kbY,
        level: slam ? 'finisher' : D.level, shake: D.shake, knockdown: slam || D.level === 'finisher' }, slam ? 'AIR_SLAM' : 'AIR_DIVE');
      if (k.z <= 0 || f - (d.diveF as number) > 40) {
        k.z = 0; k.vz = 0; k.vx = 0; d.phase = 2; d.landF = f; k.hitList.clear();
        const e = w.effects;
        const fam=k.charId==='SOREN'?'prod_soren_vortex':k.charId==='LUNA'?'prod_luna_inferno':k.charId==='AZAEL'?'prod_azael_seal':k.charId==='BRANN'?'prod_hercules_slam':'prod_kiba_ground_wave';
        const nominal=k.charId==='SOREN'?580:k.charId==='LUNA'?840:k.charId==='AZAEL'?600:k.charId==='BRANN'?520:300;
        const ground = k.y - k.baseZ;
        w.fx?.play(fam,k.x,ground,{phase:k.charId==='SOREN'||k.charId==='LUNA'||k.charId==='AZAEL'?'impact':undefined,depth:k.y-2,scale:D.landR*2/nominal});
        e.dust(k.x, ground, 5, D.landR * 0.5);
        e.groundRing(k.x, ground, D.landR * 0.55, 260, k.waveElement);
        w.cam.hit(D.shake[0], D.shake[1], k.facing); k.hitstop = Math.max(k.hitstop, 4);
        w.sfx.play('landHeavy');
        w.emitWorld?.({kind:'GROUND_IMPACT',x:k.x,y:k.y,contactHeight:k.baseZ,
          source:k as unknown as Fighter,contact:'GROUND',force:'HEAVY',power:.7,radius:D.landR,
          direction:k.facing,cameraHandled:true});
        k.strike({ x: -D.landR, w: D.landR * 2, y: 0, h: 150 }, { damage: D.landDmg, hitstun: 26, hitstop: 5, kbX: 320, kbY: 160, level: 'heavy', shake: [4, 7], radial: true, knockdown: D.level === 'finisher' }, 'AIR_DIVE_LAND');
      }
      return;
    }
    k.pfx = {}; k.vx = approach(k.vx, 0, 9000 * TICK);
  },
  onHit(k) {
    const d = k.md;
    if (!d.slam || d.rebound || d.phase !== 1 || k.z < 60) return;
    d.rebound = true;
    k.vz = SLAM_REBOUND.vz;
    k.vx = -k.facing * SLAM_REBOUND.vx;
  },
  pose(k, f) {
    if (k.charId === 'KIBA') {
      const pose = k.md.phase === 2 ? canonicalPose('landing', f - k.md.landF)
        : f < 4 ? canonicalPose('jump', 12) : canonicalPose('flash', 12);
      if (pose) return pose;
    }
    return k.md.phase === 2 ? k.techs.air.dive.poseLand : f < 4 ? k.techs.air.a.pose[0] : k.techs.air.dive.pose;
  },
  done: (k, f) => k.md.phase === 2 && f >= (k.md.landF as number) + 12,
  canMoveCancel: (k, f) => k.md.phase === 2 && f >= (k.md.landF as number) + 6,
};

// ---------------------------------------------------------------------
//  AGARRE (GRAB) — enemigo GRABBED, timeout, golpes, lanzamientos delante/atrás, slam (Brann), arrastre (Soren)
// ---------------------------------------------------------------------
const foes = (k: MoveHost): Fighter[] => k.world.fighters.filter((f) => f.team === 'enemy' && !f.dead);

function findGrab(k: MoveHost): Fighter | null {
  const G = k.techs.grab; let best: Fighter | null = null, bd = 1e9;
  for (const f of foes(k)) {
    const dx = (f.x - k.x) * k.facing;
    const reach=Math.max(G.reach,(k.bodyHalfW??64)+f.bodyHalfW+BODY_GAP+2);
    if (dx < -24 || dx > reach || Math.abs(f.y - k.y) > G.dy
        || Math.abs(f.baseZ + f.z - k.baseZ) > 50 || !f.grabbable(G.heavy)) continue;
    if (dx < bd) { bd = dx; best = f; }
  }
  return best;
}
/** ¿Hay algo agarrable frente al jugador? (para que la carrera/ataque contextual lo sepa) */
export const canGrabSomething = (k: MoveHost): boolean => !!findGrab(k);

const hitFor = (k: MoveHost, dmg: number, stun: number, stop: number, shake: [number, number], px: number, py: number, id: string): HitData =>
  ({ damage: dmg, hitstun: stun, hitstop: stop, knockbackX: 0, knockbackY: 0, knockdown: false, level: 'medium', shake: { amp: shake[0], frames: shake[1] }, dir: k.facing, px, py, attackId: id });

const ELECTRIC_THROW_COST = 16;

// ---------------------------------------------------------------- AGARRE ELÉCTRICO DE KIBA
/** Coste y tope de las descargas de contacto dentro de un mismo agarre. */
const SHOCK = { cost: 8, max: 2, pulses: 3, gap: 7, dmg: 3, stop: 4 };
/** Tick del evento de un dibujo (contacto, lanzamiento…): la acción ocurre cuando la animación lo comunica. */
function animEvent(name: string, type: string, fallback: number): number {
  const ev = (KIBA_ART.animations as Record<string, { impactEvents?: { tick: number; type: string }[] }>)[name]?.impactEvents;
  return ev?.find((e) => e.type === type)?.tick ?? fallback;
}
/** Mano de Kiba en el dibujo actual (si el frame no la tiene medida, delante del pecho). */
const handOf = (k: MoveHost) => () => k.socket('hand') ?? { x: k.x + k.facing * 62, y: k.y - k.z - 190 };
/** Pecho del agarrado, leído en cada frame. */
const chestOf = (f: Fighter) => () => {
  // agarrado no tiene hurtbox: la altura del cuerpo físico da el pecho real (no la cadera)
  const hb = f.getHurtbox(), h = hb ? (hb.t - hb.b) : Math.max(220, f.bodyHeight * 0.92);
  return { x: f.x, y: f.y - f.baseZ - f.z - h * 0.66 };
};
/** ¿Toca nacer un rayo? Uno por pulso, sincronizado con el contacto del dibujo. */
const p0 = (pf: number, contact: number) => pf >= contact && (pf - contact) % SHOCK.gap === 0 && (pf - contact) / SHOCK.gap < SHOCK.pulses;
/** Chisporroteo que queda en la mano tras una descarga fuerte (electricidad residual). */
export function residualCrackle(k: MoveHost, n = 3): void {
  const arcs = ElectricArcs.of(k.world.scene), hand = handOf(k), time = k.world.scene?.time;
  if (typeof time?.delayedCall !== 'function') return;
  for (let i = 0; i < n; i++) time.delayedCall(90 + i * 140, () => {
    const a = (Math.random() - 0.5) * 2.2, l = 34 + Math.random() * 22;
    arcs.spawn({ from: hand, to: () => { const h = hand(); return h ? { x: h.x - k.facing * Math.cos(a) * l, y: h.y + Math.sin(a) * l } : null; },
      appear: 30, charge: 40, release: 60, fade: 120, power: 0.42, branches: 0.4, depth: () => k.y + 30 });
  });
}

function latchGrab(k: MoveHost, target: Fighter): void {
  k.md.target = target;
  target.onGrabbed(k as unknown as Fighter);
  const grip = k.socketAt?.(GRAB.pose(k,0),'hand') ?? k.socket('hand');
  if (grip) k.world.fx?.play('prod_grab_contact',grip.x,grip.y,{facing:k.facing,depth:k.y+24});
  k.world.sfx.play('grabCatch');
}

const GRAB: MoveDef = {
  ...base('GRAB', 'Agarre'), state: 'SPECIAL',
  start(k) {
    const G = k.techs.grab;
    const ax = k.axis(); if (ax.x !== 0) k.facing = ax.x > 0 ? 1 : -1;
    const authoredReach = k.charId === 'KIBA' && !!KIBA_ART.animations.grab;
    k.md = { phase:'reach',pf:0,t:0,strikes:0,target:null,throwCfg:null,released:false,authoredReach };
    k.vx = 0; k.vy = 0;
    const target = authoredReach ? null : findGrab(k);
    if (target) latchGrab(k,target);
    else k.world.sfx.play('whoosh');
    if (G.reach > 200) k.world.effects.chainTrail(k.x + k.facing * 40, mid(k, 140), k.x + k.facing * Math.min(G.reach, 320), mid(k, 140), 120, k.techs.run.trail);
  },
  tick(k, _f) {
    const G = k.techs.grab, d = k.md;
    const ph = d.phase as string; const tg = d.target as Fighter | null;
    const place = (dist: number, lift = 0) => {
      if (!tg) return;
      tg.x += (k.x + k.facing * dist - tg.x) * 0.6; tg.y += (k.y - tg.y) * 0.5; tg.z = lift; tg.vx = 0; tg.vy = 0; tg.vz = 0;
    };
    const advance = (p: string) => { d.phase = p; d.pf = 0; };
    d.pf = (d.pf as number) + 1;
    const pf = d.pf as number;
    k.vy = approach(k.vy, 0, 8000 * TICK);

    if (ph === 'reach') {
      k.vx = approach(k.vx, 0, 8000 * TICK);
      setFx(k, G.holdFx);
      if (d.authoredReach && pf === 2) {
        const target = findGrab(k);
        if (target) latchGrab(k,target);
      }
      if (tg) { place(G.holdDist); if (pf >= G.reachFrames) advance('hold'); }
      else if (pf >= G.whiffFrames) { advance('done'); d.recov = 6; }
      return;
    }
    if (ph === 'hold') {
      d.t = (d.t as number) + 1;
      setFx(k, G.holdFx);
      if (!tg || tg.dead) { advance('done'); return; }
      const ax = k.axis();
      if (G.drag && ax.x !== 0) { k.vx = approach(k.vx, ax.x * 190, 6000 * TICK); k.vy = approach(k.vy, ax.y * 120, 6000 * TICK); }
      else { k.vx = approach(k.vx, 0, 9000 * TICK); }
      place(G.holdDist);
      // --- entradas dentro del agarre
      if (k.consume('grab')) {
        const back = ax.x !== 0 && Math.sign(ax.x) !== k.facing;
        d.throwCfg = back ? G.throwB : G.throwF; advance('throw'); return;
      }
      // KIBA + ESPECIAL dentro del agarre: ↑ lo eleva con un impulso eléctrico (continúa en el aire),
      // ↓ lo estrella contra el suelo, ←/→ lo proyecta electrificado, sin dirección descarga sin soltar.
      if (k.charId === 'KIBA' && ax.y < -0.5 && !tg.dead && k.pressed?.('special') && k.spendEnergy?.(ELECTRIC_THROW_COST)) {
        k.consume('special'); advance('volt'); k.world.sfx.playDetail('electricCharge', .3); return;
      }
      if (k.charId === 'KIBA' && ax.y > 0.5 && k.pressed?.('special') && k.spendEnergy?.(ELECTRIC_THROW_COST)) {
        k.consume('special'); advance('slamE'); k.world.sfx.playDetail('electricCharge', .3); return;
      }
      if (k.charId === 'KIBA' && Math.abs(ax.x) < .4 && (d.shocks ?? 0) < SHOCK.max && k.pressed?.('special') && k.spendEnergy?.(SHOCK.cost)) {
        k.consume('special'); d.shocks = (d.shocks ?? 0) + 1; advance('shock'); return;
      }
      if (k.charId === 'KIBA' && k.consume('special') && k.spendEnergy?.(ELECTRIC_THROW_COST)) {
        d.electricThrow = true;
        d.throwCfg = ax.x * k.facing < -.4 ? G.throwB : G.throwF;
        k.world.fx?.attach('kiba_electric_charge',k as unknown as Fighter,{anchor:'hand',phase:'spawn',
          phaseOnly:true,durationMs:125,maxDurationMs:145,depth:k.y+24,scale:.65});
        k.world.sfx.playDetail('electricCharge',.32);
        advance('throw');
        return;
      }
      if (k.consume('attack')) {
        if (G.strike && (d.strikes as number) < G.strike.max) { d.strikes = (d.strikes as number) + 1; advance('strike'); return; }
        d.throwCfg = G.slam ?? G.throwF; advance('throw'); return;
      }
      if ((d.t as number) >= G.hold) { // timeout: se zafa (antibloqueo)
        k.world.sfx.play('grabEscape');
        k.world.effects.damageText(tg.x, tg.y - 260, '¡SE ZAFA!', '#ffb070');
        tg.onGrabEnd('escape', (-k.facing) as 1 | -1); d.target = null; advance('done'); d.recov = 10; return;
      }
      return;
    }
    if (ph === 'shock') {
      // DESCARGA DE CONTACTO: el brazo empuja el rayo hacia el pecho del agarrado; tres pulsos.
      k.vx = approach(k.vx, 0, 9000 * TICK);
      if (!tg || tg.dead) { advance('done'); return; }
      place(G.holdDist);
      const contact = animEvent('grabstrike', 'grabStrike', 4);
      if (p0(pf, contact)) {
        // el rayo nace en la mano y se reparte por el cuerpo del agarrado (pecho → cadera)
        const arcs = ElectricArcs.of(k.world.scene), hand = handOf(k), chest = chestOf(tg);
        const hip = () => { const c = chest(); return c ? { x: c.x + k.facing * 10, y: c.y + 70 } : null; };
        arcs.spawn({ from: hand, to: chest, appear: 50, charge: 50, release: SHOCK.gap * 17, fade: 120, power: 1, branches: 1.6, depth: () => tg.y + 30 });
        arcs.spawn({ from: chest, to: hip, appear: 70, charge: 30, release: SHOCK.gap * 14, fade: 140, power: 0.7, branches: 1.2, depth: () => tg.y + 30 });
      }
      const p = pf - contact;
      if (p >= 0 && p % SHOCK.gap === 0 && p / SHOCK.gap < SHOCK.pulses) {
        const last = p / SHOCK.gap === SHOCK.pulses - 1;
        // el contacto está en la MANO que agarra (cuello/pecho), no a la altura fija de la cadera
        const hand = handOf(k)(), hy = hand ? Math.max(60, k.y - hand.y) : tg.baseZ + tg.z + 220;
        const h = hitFor(k, SHOCK.dmg + (last ? 2 : 0), 30, SHOCK.stop, last ? [4, 7] : [2, 4], hand?.x ?? tg.x, hy, 'GRAB_ELECTRIC_STRIKE');
        h.fxBlue = true; h.level = last ? 'heavy' : 'medium';
        k.world.directHit?.(k as unknown as Fighter, tg, h);
        (tg as Fighter & { shockT?: number }).shockT = 10;
        k.world.sfx.playDetail('electricCharge', last ? .34 : .22);
        k.pfx = { ox: (p / SHOCK.gap) % 2 ? 2 : -2 };
        d.t = Math.max(0, (d.t as number) - 25); // el rayo lo paraliza: no se zafa durante la descarga
        if (tg.dead) { tg.onGrabEnd('killed', k.facing); d.target = null; advance('done'); return; }
      }
      if (pf >= contact + SHOCK.gap * SHOCK.pulses + 4) { residualCrackle(k, 2); advance('hold'); }
      return;
    }
    if (ph === 'volt' || ph === 'slamE') {
      // PROYECCIÓN ELÉCTRICA VERTICAL (gancho que lo alza) o CONTRA EL SUELO (golpe descendente).
      const vertical = ph === 'volt', anim = vertical ? 'launcher' : 'ground';
      const release = vertical ? animEvent('launcher', 'launch', 5) : animEvent('ground', 'groundStrike', 6);
      k.vx = approach(k.vx, 0, 9000 * TICK);
      if (tg && !d.released) {
        const t = Math.min(1, pf / release);
        place(G.holdDist * (vertical ? 0.92 : 0.85), vertical ? 40 * t : 70 * (1 - t) + 30 * Math.sin(t * Math.PI));
        if (pf === 1) ElectricArcs.of(k.world.scene).spawn({ from: handOf(k), to: chestOf(tg), appear: 40, charge: release * 15, release: 90, fade: 140, power: 0.9, branches: 1.2, depth: () => tg.y + 30 });
      }
      if (pf === release && tg && !d.released) {
        d.released = true;
        const w = k.world, dir = k.facing as 1 | -1, e = tg as Fighter & { invuln: number };
        tg.onGrabEnd('drop', dir); e.invuln = 0;
        if (vertical) {
          const h = hitFor(k, 8, 46, 7, [5, 8], tg.x, tg.baseZ + tg.z + 160, 'VOLT_LIFT');
          h.knockbackY = 640; h.knockbackX = 70; h.level = 'heavy'; h.fxBlue = true; h.dir = dir;
          tg.receiveHit(h, k as unknown as Fighter);
          k.markChase?.(tg);
          w.sfx.play('voltImpact'); w.cam.hit(5, 8, 0); w.cam.impulse?.(0, -1, 6);
          w.effects.spark(tg.x, tg.y, tg.baseZ + 160, 'heavy', dir, true);
          ElectricArcs.of(w.scene).spawn({ from: handOf(k), to: chestOf(tg), appear: 20, charge: 20, release: 120, fade: 220, power: 1.25, branches: 2, depth: () => tg.y + 30 });
        } else {
          const h = hitFor(k, 12, 40, 8, [8, 12], tg.x, 40, 'VOLT_SLAM');
          h.level = 'finisher'; h.fxBlue = true; h.dir = dir;
          w.directHit?.(k as unknown as Fighter, tg, h);
          tg.z = 0;
          tg.onThrown({ dir, vx: 90, vz: 430, power: 1.3, knockdown: true, from: k as unknown as Fighter, electric: true });
          w.sfx.play('voltImpact'); w.sfx.play('seismicSlam');
          w.cam.hit(9, 12, 0); w.effects.shock(tg.x, tg.y, 1.2); w.effects.dust(tg.x, tg.y, 8, 120);
          w.effects.groundRing(tg.x, tg.y, 200, 300, k.waveElement);
          w.emitWorld?.({ kind: 'GROUND_IMPACT', x: tg.x, y: tg.y, contactHeight: 0, source: k as unknown as Fighter, contact: 'GROUND', force: 'MASSIVE', power: 1, radius: 220, cameraHandled: true });
          // la descarga corre por el suelo desde el cuerpo estrellado
          const arcs = ElectricArcs.of(w.scene), gx = tg.x, gy = tg.y;
          for (const side of [-1, 1, -1, 1]) {
            const reach = 140 + Math.random() * 120, dy = (Math.random() - 0.5) * 50;
            arcs.spawn({ from: () => ({ x: gx, y: gy - 6 }), to: () => ({ x: gx + side * reach, y: gy + dy }), appear: 50, charge: 20, release: 90, fade: 200, power: 0.8, branches: 1.5, depth: () => gy + 2 });
          }
          k.hitList.clear();
          k.strike({ x: -200, w: 400, y: 0, h: 150 }, { damage: 6, hitstun: 26, hitstop: 5, kbX: 360, kbY: 160, level: 'heavy', shake: [4, 7], radial: true, knockdown: true }, 'GRAB_SLAM_WAVE');
          k.hitList.add(tg);
        }
        residualCrackle(k, 3);
        d.target = null;
      }
      // tras alzarlo: SALTO (o seguir pulsando ataque, en táctil) persigue al rival en el aire
      if (vertical && d.released && pf > release + 2 && (k.consume('jump') || k.pressed?.('attack'))) { if (k.chaseJump?.()) return; }
      const total = vertical ? 9 + 12 : 9 + 14;
      if (pf >= total) advance('done');
      return;
    }
    if (ph === 'strike') {
      const S = G.strike!;
      k.vx = approach(k.vx, 0, 9000 * TICK);
      setFx(k, pf < 5 ? S.fx?.[0] : S.fx?.[1]);
      if (tg) place(G.holdDist);
      if (pf === 4 && tg) {
        const electric = k.charId === 'KIBA';
        const h = hitFor(k, S.dmg, S.stun, S.stop, [2, 4], tg.x - k.facing * 20, tg.baseZ + tg.z + 150,
          electric ? 'GRAB_ELECTRIC_STRIKE' : 'GRAB_STRIKE');
        h.fxBlue = electric;
        k.world.directHit?.(k as unknown as Fighter, tg, h);
        if (!electric) k.world.effects.shock(tg.x, tg.y, .5);
        if (tg.dead) { tg.onGrabEnd('killed', k.facing); d.target = null; advance('done'); return; }
      }
      if (pf >= S.gap) {
        if ((d.strikes as number) >= S.max) { d.throwCfg = G.throwF; advance('throw'); } else advance('hold');
      }
      return;
    }
    if (ph === 'throw') {
      const T = d.throwCfg as ThrowCfg;
      const sorenThrow = k.charId === 'SOREN' && SOREN_ART.animations.throw?.frames.length === 9;
      k.vx = approach(k.vx, 0, 9000 * TICK);
      setFx(k, pf < T.startup ? T.fx?.[0] : T.fx?.[1]);
      const lift = T === G.slam ? Math.min(150, pf * (150 / Math.max(1, T.startup))) : T.dir === 'front' ? 0 : 0;
      if (tg && !d.released) {
        const lead = T.dir === 'back' ? Math.max(-0.6, -Math.min(1, pf / T.startup) * 0.9) : 1;
        const frame = sorenThrow && T.dir === 'front' ? tlPick(sorenContactTimeline('throw', T.startup, 2, T.recovery), pf) : undefined;
        const hand = frame ? k.socketAt?.(frame, 'hand') : undefined;
        const distance = hand ? Math.max(65, Math.min(164, (hand.x - k.x) * k.facing + 18)) : G.holdDist * lead;
        place(distance, lift);
        if (T === G.slam) k.pfx = { ...(k.pfx), oy: -Math.min(26, pf * 2) };
      }
      if (pf === T.startup && tg && !d.released) {
        d.released = true;
        const w = k.world;
        const electric = d.electricThrow === true;
        w.sfx.play(electric ? 'voltImpact' : T===G.slam ? 'seismicSlam' : sorenThrow ? 'vv_sorenThrow' : 'throwBody');
        if (!electric) w.cam.hit(T.shake[0], T.shake[1], k.facing);
        const dirSign = (T.dir === 'back' ? -k.facing : k.facing) as 1 | -1;
        if (!electric) w.fx?.play('prod_throw_release',tg.x,tg.y-tg.baseZ-tg.z-120,{facing:dirSign,depth:tg.y+24});
        if (T.dir === 'reposition') {
          // Soren: reposiciona al enemigo DETRÁS de él, aturdido y de cara
          const h = hitFor(k, T.dmg, 38, 4, T.shake, tg.x, 150, 'GRAB_REPOS');
          w.directHit?.(k as unknown as Fighter, tg, h);
          tg.x = k.clampX(k.x - k.facing * 150); tg.y = k.y;
          tg.onGrabEnd('drop', dirSign); tg.vx = dirSign * 160;
          w.effects.chainTrail(k.x, mid(k, 130), tg.x, mid(k, 110), 120, k.techs.run.trail);
        } else {
          const h = hitFor(k, T.dmg+(electric?3:0), 40, 7, T.shake, tg.x, tg.baseZ+tg.z+150,
            electric ? 'GRAB_ELECTRIC_THROW' : 'GRAB_THROW');
          h.level = electric ? 'finisher' : 'heavy';
          h.dir = dirSign;
          h.fxBlue = electric;
          w.directHit?.(k as unknown as Fighter, tg, h);
          if (T === G.slam) { // slam: estrella al enemigo contra el suelo + onda que alcanza a los cercanos
            tg.z = 0; w.effects.shock(tg.x, tg.y, 1.2); w.effects.groundRing(tg.x, tg.y, 200, 300, k.waveElement); w.effects.dust(tg.x, tg.y, 8, 120);
            w.cam.hit(9, 12, 0);
            k.hitList.clear();
            k.strike({ x: -190, w: 380, y: 0, h: 150 }, { damage: 6, hitstun: 26, hitstop: 5, kbX: 360, kbY: 120, level: 'heavy', shake: [4, 7], radial: true, knockdown: true }, 'GRAB_SLAM_WAVE');
            k.hitList.add(tg);
          }
          tg.x = k.clampX(tg.x);
          tg.onThrown({dir:dirSign,vx:T.vx*(electric?1.12:1),vz:T.vz,power:T.power+(electric?.45:0),
            knockdown:T.knockdown,from:k as unknown as Fighter,electric});
          if (k.charId === 'KIBA' && T.dir === 'back') k.facing = dirSign;
          w.effects.streaks?.(tg.x, tg.y - 120, dirSign, 1, 200);
        }
        d.target = null;
      }
      if (pf >= T.startup + T.recovery) advance('done');
      return;
    }
    // done: recuperación (si el agarre falló o se zafó)
    k.vx = approach(k.vx, 0, 9000 * TICK);
    setFx(k, undefined);
  },
  pose: (k, f) => {
    const G = k.techs.grab, d = k.md, ph = d.phase as string;
    if(k.charId==='SOREN'&&hasSorenArt()&&ph==='throw'){const t=d.throwCfg as ThrowCfg;return tlPick(sorenContactTimeline('throw',t.startup,2,t.recovery),d.pf as number);}
    if (k.charId === 'KIBA' && ph === 'strike' && KIBA_ART.animations.grabstrike) return canonicalPose('grabstrike', d.pf as number)!;
    if (k.charId === 'KIBA' && ph === 'shock' && KIBA_ART.animations.grabstrike) {
      // el brazo llega al contacto y se queda empujando la descarga; al final se recoge
      const end = animEvent('grabstrike', 'grabStrike', 4) + SHOCK.gap * SHOCK.pulses;
      return canonicalPose('grabstrike', (d.pf as number) < end ? Math.min(d.pf as number, 5) : 7)!;
    }
    if (k.charId === 'KIBA' && (ph === 'volt' || ph === 'slamE')) {
      const pose = canonicalPose(ph === 'volt' ? 'launcher' : 'ground', d.pf as number);
      if (pose) return pose;
    }
    if (k.charId === 'KIBA' && ph === 'throw') {
      const t = d.throwCfg as ThrowCfg;
      const tick = (d.pf as number) + 7 - t.startup;
      const pose = canonicalPose(t.dir === 'back' ? 'throwback' : 'throwenemy', Math.max(0,tick))
        ?? canonicalPose('throwenemy',Math.max(0,tick));
      if (pose) return pose;
    }
    if (ph === 'strike') return G.strike!.pose[(d.pf as number) < 5 ? 0 : 1];
    if (ph === 'throw') { const T = d.throwCfg as ThrowCfg; return T.pose[(d.pf as number) < T.startup ? 0 : 1]; }
    if (ph === 'reach' && G.reachAnim) return tlPick(G.reachAnim, d.pf as number);
    if (ph === 'hold' && G.holdAnim) return tlPick(G.holdAnim, Math.floor((d.t as number) / (G.holdCycle ?? 18)) % 2);
    return G.holdPose;
  },
  done: (k) => k.md.phase === 'done' && (k.md.pf as number) >= ((k.md.recov as number) ?? 1),
  canMoveCancel: (k) => k.md.phase === 'done' && (k.md.pf as number) >= 1,
  end(k) {
    const held = k.md.target as Fighter | null;
    if (held && !k.md.released) held.onGrabEnd('escape',k.facing);
    k.md.target = null;
  },
};

// ---------------------------------------------------------------------
//  ARMAS: golpe con arma (combo de 3), lanzamiento
// ---------------------------------------------------------------------
const WEAPON_SWING: MoveDef = {
  ...base('WEAPON_SWING', 'Arma'), state: 'SPECIAL',
  start(k) {
    const ax = k.axis(); if (ax.x !== 0) k.facing = ax.x > 0 ? 1 : -1;
    k.md = { n: k.weaponN % 3, hit: false }; k.weaponN++; k.hitList.clear(); k.vx = k.facing * 160; k.vy *= 0.2;
    k.world.sfx.play('whoosh_heavy');
  },
  tick(k, f) {
    const W = k.weapon; if (!W) return;
    const n = k.md.n as number, sp = k.techs.weapon.speed;
    const st = Math.round((n === 2 ? 9 : 6) / sp), act = 4, rec = Math.round((n === 2 ? 20 : 11) / sp);
    k.md.st = st; k.md.rec = rec;
    // ángulo del arma: arriba → abajo (estocada en lanzas: recto)
    const spear = W.def.kind === 'spear';
    const a0 = spear ? -10 : -125, a1 = spear ? 0 : 75;
    const t = f < st ? f / st : Math.min(1, (f - st) / (act + 2));
    const ang = f < st ? a0 * (0.6 + 0.4 * t) : a0 + (a1 - a0) * t;
    k.pfx = { rot: f < st ? -4 : 8, ox: f < st ? -6 : 12, wang: ang } as PoseFx;
    k.vx = f < st + act ? k.facing * 140 * (1 - f / (st + act + 1)) : approach(k.vx, 0, 5000 * TICK);
    if (f >= st && f < st + act) {
      const reach = Math.round(W.def.reach * k.techs.weapon.reach);
      const dmg = Math.round(W.def.dmg * k.techs.weapon.dmg * (n === 2 ? 1.4 : 1));
      k.strike({ x: 20, w: reach, y: spear ? 90 : 40, h: spear ? 120 : 220 },
        { damage: dmg, hitstun: 26, hitstop: n === 2 ? 9 : 5, kbX: W.def.kb * (n === 2 ? 1.4 : 1), kbY: n === 2 ? 220 : 0, level: n === 2 ? 'finisher' : 'heavy', shake: n === 2 ? [7, 10] : [3, 6], knockdown: n === 2 }, 'WEAPON_' + W.def.id);
    }
  },
  onHit(k) { k.md.hit = true; k.weaponHit(); },
  pose: (k, f) => { const c = k.techs.air.a; const st = (k.md.st as number) ?? 6; return f < st ? c.pose[0] : c.pose[1]; },
  done: (k, f) => !k.weapon || f >= ((k.md.st as number) ?? 6) + 4 + ((k.md.rec as number) ?? 11),
  canMoveCancel: (k, f) => f >= ((k.md.st as number) ?? 6) + 4 + 4,
  canAttackCancel: (k, f) => !!k.weapon && f >= ((k.md.st as number) ?? 6) + 4 + 1,
};

const WEAPON_THROW: MoveDef = {
  ...base('WEAPON_THROW', 'Lanzar arma'), state: 'SPECIAL',
  start(k) { const ax = k.axis(); if (ax.x !== 0) k.facing = ax.x > 0 ? 1 : -1; k.md = { thrown: false }; k.vx = 0; },
  tick(k, f) {
    k.vx = approach(k.vx, 0, 8000 * TICK);
    k.pfx = k.charId === 'KIBA' && KIBA_ART.animations.objthrow ? { wang: f < 6 ? -150 : -20 } : { rot: f < 6 ? -6 : 10, ox: f < 6 ? -8 : 16, wang: f < 6 ? -150 : -20 } as PoseFx;
    if (f === 6 && k.weapon && !k.md.thrown) {
      k.md.thrown = true;
      const W = k.weapon;
      const pose = k.charId === 'KIBA' ? canonicalPose('objthrow', f) : undefined;
      const anchor = pose ? k.attachmentFor?.(pose) : null;
      // ThrownWeapon draws the grip 60 px above its simulated centre.
      const releaseZ = k.baseZ + k.z + (anchor ? anchor.height - 60 : 0);
      k.world.throwWeapon?.(W.def, anchor?.x ?? k.x + k.facing * 60, k.y, releaseZ, k.facing, Math.round(W.def.throwDmg * k.techs.weapon.dmg), W.dur);
      k.weapon = null; k.world.sfx.play('weaponThrow');
    }
  },
  pose: (k, f) => (k.charId === 'KIBA' ? canonicalPose('objthrow', f) : undefined) ?? (f < 6 ? k.techs.grab.throwF.pose[0] : k.techs.grab.throwF.pose[1]),
  done: (_k, f) => f >= 16,
  canMoveCancel: (_k, f) => f >= 12,
};

// ---------------------------------------------------------------------
//  VICTORIA — pose propia del personaje tras un jefe / final de encuentro importante
// ---------------------------------------------------------------------
const VICTORY: MoveDef = {
  ...base('VICTORY', 'Victoria'), state: 'SPECIAL', blend: 3,
  start(k) { k.md = {}; k.vx = k.vy = 0; k.invuln = Math.max(k.invuln, 200); },
  tick(k, f) {
    const V = k.techs.victory;
    k.vx = approach(k.vx, 0, 6000 * TICK); k.vy = 0;
    if (!((k.charId === 'KIBA' && KIBA_ART.animations.victory || k.charId==='SOREN'&&hasSorenArt()) && f >= V.frames)) k.invuln = Math.max(k.invuln, 2);
    const p = Math.min(1, f / 18);
    k.pfx = { rot: V.rot * p, oy: V.oy, ox: V.ox + Math.sin(f / 9) * 0.6 };
    const w = k.world;
    if (V.fx === 'arcs' && f % 8 === 0 && f < 90) w.effects.arcs(k.x, mid(k, 130), 3, 90 + f);
    if (V.fx === 'chain' && f % 14 === 4 && f < 100) w.effects.chainTrail(k.x - 40, mid(k, 150), k.x + k.facing * 200 * Math.min(1, f / 24), mid(k, 40), 160, k.techs.run.trail);
    if (V.fx === 'quake' && (f === 16 || f === 40)) { w.cam.hit(5, 8, 0); w.effects.groundRing(k.x, (k.y - k.baseZ), 160, 320, k.waveElement); w.effects.dust(k.x, (k.y - k.baseZ), 6, 90); w.sfx.play('thud'); }
    if (f === 0) w.effects.glow(k.x, mid(k, 130), 300, 380, 0.7);
  },
  pose: (k, f) => { const V = k.techs.victory; return V.anim ? tlPick(V.anim, f) : V.poses[f < 40 ? 0 : f < 90 ? 1 : 2] ?? V.poses[0]; },
  done: (k, f) => !(k.charId === 'KIBA' && KIBA_ART.animations.victory || k.charId==='SOREN'&&hasSorenArt()) && f >= k.techs.victory.frames,
  canMoveCancel: (_k, f) => f >= 40,
};

// ---------------------------------------------------------------------
//  Especial de Brann: SEISMIC SLAM (energía)
// ---------------------------------------------------------------------
const SEISMIC_SLAM: MoveDef = {
  ...base('SEISMIC_SLAM', 'Seismic Slam'), state: 'SPECIAL', cost: 28,
  start(k) { k.md = {}; k.vx = k.vy = 0; k.hitList.clear(); },
  tick(k, f) {
    k.vx = approach(k.vx, 0, 9000 * TICK);
    k.pfx = f < 18 ? { oy: -Math.min(40, f * 3), rot: -8 } : { oy: 6, rot: 14, ox: 10 };
    if (f === 18) {
      const w = k.world;
      w.fx?.play('prod_hercules_slam',k.x,k.y,{depth:k.y-2,scale:600/520});
      w.effects.shock(k.x, (k.y - k.baseZ), 1.5); w.effects.groundRing(k.x, (k.y - k.baseZ), 300, 380, k.waveElement); w.effects.groundRing(k.x, (k.y - k.baseZ), 180, 300, k.waveElement); w.effects.dust(k.x, (k.y - k.baseZ), 10, 160);
      w.cam.hit(12, 14, 0); w.sfx.play('seismicSlam'); k.invuln = Math.max(k.invuln, 6);
      k.strike({ x: -300, w: 600, y: 0, h: 200 }, { damage: 12, hitstun: 36, hitstop: 10, kbX: 520, kbY: 300, level: 'finisher', shake: [10, 12], radial: true, knockdown: true }, 'SEISMIC_SLAM');
    }
  },
  pose: (_k, f) => (f < 18 ? 'combo_3' : 'combo_5'),
  done: (_k, f) => f >= 42,
  canMoveCancel: (_k, f) => f >= 36,
};

// =====================================================================
//  OBJETO PESADO: agacharse, cogerlo del suelo, alzarlo al pecho, sostenerlo
//  y lanzarlo a dos manos (config/carry.ts). Con los dibujos reales de Kiba:
//  pickup 0-2 (agacharse y llegar al suelo) · throwenemy 0-1 (objeto contra el
//  pecho) · throwenemy 2-5 (empuje a dos manos y recuperación). La masa del
//  objeto alarga el gesto, baja las manos e inclina el cuerpo.
// =====================================================================
const PICKUP_T = [0, 3, 6, 10, 15], THROW_T = [0, 3, 7, 10, 14, 18];
const lerpN = (a: number, b: number, t: number) => a + (b - a) * t;
const easeIO = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
function holdPoint(k: MoveHost, p: DestructibleProp, push = 0): { x: number; y: number; z: number } {
  const S = p.carrySpec!, R = CARRY_RULES;
  return { x: k.x + k.facing * (R.holdAhead + p.def.hurt.w * 0.42 + push), y: k.y + 1, z: R.holdZ * (1.06 - 0.12 * S.mass) };
}
export function liftablePropFor(k: MoveHost): DestructibleProp | null {
  const R = CARRY_RULES; let best: DestructibleProp | null = null, bestD = Infinity;
  for (const f of k.world.fighters) {
    if (!(f instanceof DestructibleProp) || !f.liftable) continue;
    const dx = (f.x - k.x) * k.facing, dy = Math.abs(f.y - k.y);
    if (dx < R.minReach || dx > R.reach || dy > R.depth) continue;
    const d = dx + dy * 2; if (d < bestD) { bestD = d; best = f; }
  }
  return best;
}
const HEAVY_CARRY: MoveDef = {
  ...base('HEAVY_CARRY', 'Levantar objeto pesado'), state: 'SPECIAL',
  start(k) { k.vx = k.vy = 0; k.md.phase = 'lift'; k.md.t0 = 0; },
  tick(k, f) {
    const d = k.md, p = d.prop as DestructibleProp | undefined;
    k.vx = approach(k.vx, 0, 8000 * TICK); k.vy = 0;
    if (!p && d.phase !== 'throw') { d.phase = 'done'; return; }
    d.mass ??= p!.carrySpec!.mass;
    const R = CARRY_RULES, m = d.mass as number;
    if (d.phase === 'lift' && p) {
      const L = Math.round(R.liftTicks * m), grab = Math.round(L * 0.44);
      if (f === 0) { d.from = { x: p.x, y: p.y }; k.world.sfx.playDetail?.('cloth', 0.2); }
      if (f === grab) {
        p.liftBy(k as unknown as Fighter);
        // agarre físico + el material al despegarse del asfalto (no la campanita de recoger objetos)
        k.world.sfx.play('grabCatch');
        k.world.sfx.playDetail?.(p.carrySpec!.material === 'metal' ? 'footstepMetal' : 'footstepWood', 0.3);
        k.world.effects.dust(p.x, p.y, 3, 46);
      }
      if (f >= grab) {
        const t = easeIO((f - grab) / (L - grab)), h = holdPoint(k, p);
        p.holdAt(lerpN(d.from.x, h.x, t), lerpN(d.from.y, h.y, t), lerpN(0, h.z, t), k.y - 0.3, lerpN(0, -0.05 * k.facing, t));
      }
      // el peso tira del cuerpo hacia delante al despegarlo del suelo
      k.pfx = f >= grab ? { rot: 3 * m * (1 - easeIO((f - grab) / (L - grab))), sy: 1 - 0.02 * m } : {};
      if (f >= L) { d.phase = 'hold'; d.t0 = f; }
    } else if (d.phase === 'hold' && p) {
      const ax = k.axis(), g = f - d.t0;
      if (ax.x !== 0) k.facing = ax.x > 0 ? 1 : -1;
      const h = holdPoint(k, p), breath = Math.sin(g * 0.11) * 2.2 * m;
      p.holdAt(h.x, h.y, h.z + breath, k.y - 0.3, -0.05 * k.facing);
      k.pfx = { sy: 1 - 0.018 * m + Math.sin(g * 0.11) * 0.006, oy: 2 * m };
      if (k.consume('jump')) { p.release(k.facing * 90, 60); d.prop = null; d.phase = 'done'; return; }
      if (k.consume('attack') || k.consume('grab') || g > R.maxHold) {
        d.phase = 'throw'; d.t0 = f; d.aimY = ax.y; k.world.sfx.play('whoosh_heavy');
      }
    } else if (d.phase === 'throw') {
      const T = Math.round(R.throwTicks * m), rel = Math.round(T * R.releaseAt), g = f - d.t0;
      if (g < rel && p) { // recoge hacia atrás y empuja
        const t = g / rel, h = holdPoint(k, p, lerpN(-18, 26, easeIO(t)));
        p.holdAt(h.x, h.y, h.z + 6 * Math.sin(t * Math.PI), k.y - 0.3, -0.05 * k.facing);
        k.pfx = { rot: -2 + 4 * t };
      }
      if (g === rel && p) {
        const S = p.carrySpec!;
        p.release(k.facing * S.throwVx, S.throwVz, (d.aimY ?? 0) * 260);
        d.prop = null; d.thrown = true;
        k.world.sfx.play('throwBody'); k.world.cam.hit(2 * m, 5, k.facing);
        k.world.effects.dust(k.x - k.facing * 20, k.y, 3, 40);
      }
      if (g >= T) d.phase = 'done';
    }
  },
  pose(k, f) {
    const d = k.md, m = (d.mass as number | undefined) ?? (d.prop as DestructibleProp | undefined)?.carrySpec?.mass ?? 1;
    const pick = (name: string, i: number, T: number[]) => canonicalPose(name, T[i]) ?? 'k_grab_1';
    if (d.phase === 'lift') {
      const t = f / Math.round(CARRY_RULES.liftTicks * m);
      return t < 0.18 ? pick('pickup', 0, PICKUP_T) : t < 0.36 ? pick('pickup', 1, PICKUP_T) : t < 0.6 ? pick('pickup', 2, PICKUP_T)
        : t < 0.8 ? pick('throwenemy', 0, THROW_T) : pick('throwenemy', 1, THROW_T);
    }
    if (d.phase === 'hold') return pick('throwenemy', 1, THROW_T);
    const T = Math.round(CARRY_RULES.throwTicks * m), g = f - (d.t0 ?? 0);
    return canonicalPose('throwenemy', Math.min(20, Math.round(g / T * 21))) ?? 'k_grab_1';
  },
  done: (k) => k.md.phase === 'done',
  canMoveCancel: (k) => k.md.phase === 'done',
  end(k) { const p = k.md.prop as DestructibleProp | undefined; if (p && p.carry === 'held') p.release(k.facing * 70, 120); k.md.prop = null; },
};

export const TECH_MOVES: Record<TechMoveId, MoveDef> = {
  HEAVY_CARRY,
  PICK_UP: {
    ...base('PICK_UP', 'Recoger objeto'), state: 'SPECIAL',
    start(k) { k.md = {}; k.vx = k.vy = 0; },
    tick(k) { k.vx = approach(k.vx, 0, 8000 * TICK); k.vy = 0; k.pfx = {}; },
    pose: (_k, f) => canonicalPose('pickup', f) ?? 'k_grab_1',
    done: (_k, f) => f >= 18,
  },
  GRAB,
  RUN_ATTACK: strikeMove('RUN_ATTACK', 'Run attack', (k) => k.techs.runAtk, { run: true }),
  LAUNCHER: strikeMove('LAUNCHER', 'Launcher', (k) => k.techs.launcher),
  GROUND_ATTACK: strikeMove('GROUND_ATTACK', 'Ataque de suelo', (k) => k.techs.ground, { ground: true }),
  AIR_ATTACK, AIR_FOLLOW, AIR_STORM, AIR_DIVE, AIR_KICK, WEAPON_SWING, WEAPON_THROW, VICTORY, SEISMIC_SLAM,
};
