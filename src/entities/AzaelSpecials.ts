import { HitSpec, MoveDef, MoveHost } from './KibaSpecials';
import { TICK } from '../config/gameConfig';
import {playerCharge,playerField} from '../core/PlayerProductionFx';

// =====================================================================
//  PODERES DE AZAEL — vacío y aura oscura (estilo "Segador / Vacío" de su
//  ficha canónica: 2,01 m, guadaña, tatuajes dorados, cuernos).
//
//  Identidad: Azael no persigue ni acorrala. CORTA A DISTANCIA y se reubica.
//  Es el único del reparto cuyo especial neutral alcanza casi media pantalla,
//  porque su arma es una guadaña: si tuviera además movilidad de Kiba sería
//  injusto, así que su desplazamiento es lento y su recuperación, larga.
//
//  ARTE REAL: 14 animaciones x 4 poses con su guadaña (56 frames). Su hoja
//  de personaje sigue sirviendo de referencia. Los efectos y el alcance son
//  definitivos y ya usan sus propias poses.
// =====================================================================

const VOID = 0x6a3a8a, GOLD = 0xffd98a, BLOODA = 0x8a1020;
const mid = (k: MoveHost, h: number) => k.y - k.z - h;
const approach = (v: number, t: number, d: number) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));

// ---------------------------------------------------------------- GUADAÑA
const VS = { prep: 13, swing: 7, total: 50, reach: 360, dmg: 15 };
const AZAEL_VOID_SLASH: MoveDef = {
  id: 'AZAEL_VOID_SLASH' as MoveDef['id'], label: 'Siega del Vacío', state: 'SPECIAL', meter: 'energy', cost: 24, blend: 2,
  start(k) {
    k.md = {};
    const ax = k.axis();
    if (ax.x !== 0) k.facing = ax.x > 0 ? 1 : -1;
    k.vx = 0; k.vy *= 0.2;
  },
  tick(k, f) {
    k.vx = approach(k.vx, 0, 8000 * TICK);
    k.vy = approach(k.vy, 0, 8000 * TICK);
    const w = k.world;
    if (f === 3) w.effects.glow(k.x + k.facing * 50, mid(k, 160), 150, 150, 0.5);
    if (f === VS.prep) { w.sfx.play('whoosh_heavy'); w.cam.hit(4, 7, k.facing);
      // El corte sigue el arco de la guadana, por delante del cuerpo.
      k.md.stroke=w.fx?.attach('prod_azael_radiant_arc',k,{anchor:'weapon',depth:k.y+26,followMs:VS.swing*1000/60,durationMs:280}); }
    if (f >= VS.prep && f < VS.prep + VS.swing) {
      const g = (f - VS.prep + 1) / VS.swing;
      const len = VS.reach * g;
      k.hitList.clear();
      for (const v of k.victims) k.hitList.add(v);
      const hit: HitSpec = {
        damage: VS.dmg, hitstun: 30, hitstop: 8, kbX: 420, kbY: 0,
        level: 'heavy', shake: [6, 9],
      };
      k.strike({ x: 20, w: len, y: 40, h: 250 }, hit, 'AZAEL_VOID_SLASH');
      // Impacto propio del filo al final del barrido, y una lanza de luz
      // que sale despedida: su alcance es la razon de ser del personaje.
      if (f === VS.prep + VS.swing - 1) {
        // VFX nuevo de produccion. Sustituye a azael_divine_impact, que caia
        // en el MISMO frame que la estela corrupta: dos impactos principales
        // a la vez. El antiguo sigue en el atlas como respaldo.
        const tip=k.socketAt?.(AZAEL_VOID_SLASH.pose(k,f),'weapon')??k.socket('weapon');
        if(tip)k.spawnProjectile?.({ x:tip.x, y: k.y, z:Math.max(1,k.y-tip.y), dir: k.facing,
          speed: 760, dmg: 10, fx: 'prod_azael_lance', tint: 0xffd98a, label: 'LANZA' });
      }
      if (f % 2 === 0) {
        w.effects.tintGlow(k.x + k.facing * (30 + len * 0.7), mid(k, 120), 180, VOID, 220, 0.42, k.y + 2);
      }
    }
  },
  pose: (_k, f) => `azael_special_0${f<6?1:f<VS.prep?2:f<VS.prep+VS.swing?3:4}`,
  done: (_k, f) => f >= VS.total,
  canMoveCancel: (_k, f) => f >= VS.total - 10,
};

// ---------------------------------------------------------------- GRIETA
const RF = { prep: 16, open: 10, total: 62, radius: 300 };
const AZAEL_RIFT: MoveDef = {
  id: 'AZAEL_RIFT' as MoveDef['id'], label: 'Grieta', state: 'SPECIAL', meter: 'energy', cost: 28, blend: 2,
  start(k) { k.md = {}; k.vx = 0; k.vy *= 0.2;k.md.seal=playerField(k,'prod_azael_seal',RF.radius*2,{phase:'spawn',phaseOnly:true,durationMs:RF.prep*1000/60}); },
  tick(k, f) {
    k.vx = approach(k.vx, 0, 9000 * TICK);
    k.vy = approach(k.vy, 0, 9000 * TICK);
    const w = k.world;
    if (f === 5) w.effects.glow(k.x, mid(k, 150), 150, 170, 0.5);
    if (f === RF.prep) {
      // El sello queda marcado en el suelo mientras la grieta esta abierta.
      k.md.seal?.parar();k.md.seal=playerField(k,'prod_azael_seal',RF.radius*2,{phase:'loop',maxLoops:2});
      w.sfx.play('riftOpen');
      w.cam.hit(7, 11, 0);
      w.effects.groundRing(k.x, (k.y - k.baseZ), RF.radius, 600, 'divine');
      w.effects.tintGlow(k.x, mid(k, 110), RF.radius * 1.5, VOID, 560, 0.5, k.y + 2);
    }
    if (f >= RF.prep && f < RF.prep + RF.open) {
      k.hitList.clear();
      for (const v of k.victims) k.hitList.add(v);
      const hit: HitSpec = {
        damage: 12, hitstun: 28, hitstop: 7, kbX: 260, kbY: 0,
        level: 'heavy', shake: [6, 9], radial: true,
      };
      k.strike({ x: -RF.radius, w: RF.radius * 2, y: 20, h: 260 }, hit, 'AZAEL_RIFT');
      if (f === RF.prep + 1) {
        for (const v of k.victims) {
          const s = (v as unknown as { status?: { apply(id: string, n: number): void } }).status;
          s?.apply('voidMarked', 1);
        }
      }
    }
    if (f % 5 === 0 && f < RF.total - 10) w.effects.arcs(k.x, mid(k, 130), 3, 170, 0, Math.PI * 2, [VOID, GOLD]);
  },
  pose: (k, f) => (f < RF.prep ? 'azael_special_01' : f < RF.prep + RF.open ? 'azael_special_03' : 'azael_special_04'),
  done: (_k, f) => f >= RF.total,
  canMoveCancel: (_k, f) => f >= RF.total - 12,
};

// ---------------------------------------------------------------- SUPER
const OJ = { prep: 22, hits: [38, 50, 64], total: 110, radius: 440 };
const AZAEL_JUDGMENT: MoveDef = {
  id: 'AZAEL_JUDGMENT' as MoveDef['id'], label: 'Juicio del Exiliado', state: 'SUPER', meter: 'super', cost: 100, blend: 2,
  start(k) { k.md = {}; k.vx = 0; k.vy = 0; k.world.freezeEnemies(28);k.md.judgment=playerField(k,'prod_azael_judgment',OJ.radius*2,{phase:'spawn',phaseOnly:true,durationMs:OJ.prep*1000/60}); },
  tick(k, f) {
    k.vx = approach(k.vx, 0, 12000 * TICK);
    const w = k.world;
    if (f === 6) { w.sfx.play('superReady'); w.effects.glow(k.x, mid(k, 180), 230, 250, 0.72); }
    if (f === OJ.prep) {
      k.md.judgment?.parar();k.md.judgment=playerField(k,'prod_azael_judgment',OJ.radius*2,{phase:'loop',maxLoops:12});
      w.sfx.play('originIntro');
      w.cam.hit(13, 19, 0);
      w.effects.shock(k.x, (k.y - k.baseZ), 2.1);
      w.screen?.pulseVignette?.(0.54, 950);
      // halo roto: el motivo visual de su ficha
      w.effects.groundRing(k.x, (k.y - k.baseZ), OJ.radius * 0.5, 520, 'divine');
    }
    for (const at of OJ.hits) {
      if (f === at) {
        const n = OJ.hits.indexOf(at), ultimo = n === OJ.hits.length - 1;
        k.hitList.clear();
        k.md.judgment?.parar();k.md.judgment=playerField(k,'prod_azael_judgment',OJ.radius*2,{phase:'impact'});
        const hit: HitSpec = {
          damage: ultimo ? 28 : 15, hitstun: ultimo ? 46 : 26, hitstop: ultimo ? 13 : 8,
          kbX: ultimo ? 740 : 240, kbY: ultimo ? 360 : 0, knockdown: ultimo,
          level: ultimo ? 'finisher' : 'heavy', shake: ultimo ? [13, 17] : [7, 10],
          radial: true, super: true,
        };
        k.strike({ x: -OJ.radius, w: OJ.radius * 2, y: 10, h: 320 }, hit, 'AZAEL_JUDGMENT');
        w.effects.groundRing(k.x, (k.y - k.baseZ), OJ.radius * (0.6 + n * 0.22), 560, 'divine');
        w.effects.tintGlow(k.x, mid(k, 140), OJ.radius * (1.2 + n * 0.3), n === 1 ? BLOODA : VOID, 540, 0.55, k.y + 2);
        w.cam.hit(ultimo ? 17 : 8, ultimo ? 23 : 11, 0);
      }
    }
    if (f % 3 === 0 && f > OJ.prep && f < OJ.total - 14) {
      w.effects.arcs(k.x, mid(k, 150), 4, 230, 0, Math.PI * 2, [VOID, GOLD]);
    }
  },
  pose: (_k, f) => `azael_super_0${f<11?1:f<OJ.hits[0]?2:f<=OJ.hits[2]?3:4}`,
  done: (_k, f) => f >= OJ.total,
};

export const AZAEL_MOVES: Record<string, MoveDef> = {
  AZAEL_VOID_SLASH, AZAEL_RIFT, AZAEL_JUDGMENT,
};
