import { TICK } from '../config/gameConfig';
import type { Fighter } from '../core/Fighter';
import {hasSorenArt,sorenFrame,SOREN_ART} from '../config/sorenArt';
import { COST, HitSpec, HITSTOP, MoveDef, MoveHost, SorenMoveId } from './KibaSpecials';
import {playerField} from '../core/PlayerProductionFx';

// =====================================================================
//  ESPECIALES DE SOREN — mismo contrato MoveDef que los de Kiba (el controlador no distingue).
//  Cajas y velocidades en px de juego. Tiempos en frames de sim @60Hz.
//  Los PNG de Void Chain Pull / Crimson Maelstrom son prototipos: la lógica (enganche, arrastre,
//  posicionado, cancel) vive aquí y no en las imágenes.
// =====================================================================

const approach = (v: number, t: number, d: number) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
const RED = 0xff3b3b;
const foes = (k: MoveHost): Fighter[] => k.world.fighters.filter((f) => f.team === 'enemy' && !f.dead);
const mid = (k: MoveHost, h: number) => k.y - k.z - h;

// ---------------------------------------------------------------------
//  VOID CHAIN PULL — lanza la cadena en línea recta (alcance largo). Si engancha: hitstop, ARRASTRA a todos
//  los enganchados hasta delante de Soren y remata con un golpe que deja continuar el combo.
// ---------------------------------------------------------------------
const VP = {
  prep: 9, throwF: 5, ext1: 5, ext2: 8, pull: 11, wrap1: 6, wrap2: 6, recHit: 14, recMiss: 15,
  reach: 360, dragSpeed: 1500, stopDist: 105,
  hit: { damage: 5, hitstun: 44, hitstop: HITSTOP.special - 1, kbX: 0, kbY: 0, level: 'medium', shake: [3, 6] } as HitSpec,
  finish: { damage: 8, hitstun: 26, hitstop: 8, kbX: 340, kbY: 0, level: 'heavy', shake: [6, 9] } as HitSpec,
};
// fases: 0 prep, 1 throw, 2 extend, 3 pull, 4 wrap, 5 recover
const VOID_CHAIN_PULL: MoveDef = {
  id: 'VOID_CHAIN_PULL', label: 'Void Chain Pull', state: 'SPECIAL', meter: 'energy', cost: COST.VOID_CHAIN_PULL, blend: 1,
  start(k) {
    k.md = { phase: 0, pf: 0, pose: 1, engaged: false };
    const ax = k.axis();
    if (ax.x !== 0) k.facing = ax.x > 0 ? 1 : -1;
    k.vx = 0; k.vy *= 0.2;
  },
  tick(k, _f) {
    const d = k.md as Record<string, number | boolean>;
    const ph = d.phase as number;
    const pf = d.pf as number;
    const next = (p: number) => { d.phase = p; d.pf = -1; };
    k.vx = approach(k.vx, 0, 9000 * TICK);
    k.vy = approach(k.vy, 0, 9000 * TICK);
    if (ph === 0) {
      d.pose = 1;
      if (pf === 2) k.world.effects.chainTrail(k.x, mid(k, 70), k.x - k.facing * 60, mid(k, 20), 160, 0x9a0f1a);
      if (pf + 1 >= VP.prep) next(1);
    } else if (ph === 1) {
      d.pose = 2;
      if (pf === 0) { k.world.sfx.play('chainCast'); k.world.effects.glow(k.x + k.facing * 40, mid(k, 150), 160, 150, 0.6); k.world.cam.hit(1.5, 4, k.facing);
        // Marca del vacio en el suelo: avisa de donde va a tirar la cadena.
        k.md.chainEnergy=k.world.fx?.attach('prod_soren_void_arc',k,{anchor:'weapon',depth:k.y+24,durationMs:300,followMs:180}); }
      if (pf + 1 >= VP.throwF) next(2);
    } else if (ph === 2) {
      d.pose = pf < VP.ext1 ? 3 : 4;
      const grow = Math.min(1, (pf + 1) / VP.ext1);
      const len = VP.reach * grow;
      // El latigazo SIGUE LA PUNTA de la cadena mientras se extiende, en vez
      // de dibujarse una vez en un sitio fijo: tres pasadas sobre el recorrido
      // real, cada una mas larga, es lo que hace que se lea como un latigo.
      // The drawn chain is the weapon. Only independent void filaments
      // accompany its measured tip; no second chain contradicts the pose.
      // el golpe es una caja fina y larga a la altura del pecho; crece con la cadena (sincronizado con la pose 3→4)
      k.hitList.clear();
      for (const f of k.victims) k.hitList.add(f);
      k.strike({ x: 30, w: len, y: 105, h: 100 }, VP.hit, 'VOID_CHAIN_PULL');
      if (k.victims.length) { d.engaged = true; next(3); }
      else if (pf + 1 >= VP.ext1 + VP.ext2) next(5);
    } else if (ph === 3) {
      if(pf===0)k.world.sfx.play('chainPull');
      d.pose = 5;
      // arrastre: cada enganchado se acerca hasta quedar delante; se alinea en profundidad
      let all = true;
      for (const f of k.victims) {
        if (f.dead) continue;
        const target = k.x + k.facing * VP.stopDist;
        const dx = target - f.x;
        const stepX=Math.abs(dx)>6?Math.sign(dx)*Math.min(Math.abs(dx),VP.dragSpeed*TICK):0;
        if(Math.abs(dx)>6)all=false;
        f.nudge(stepX,Math.sign(k.y-f.y)*Math.min(Math.abs(k.y-f.y),400*TICK));
        f.vx = 0;
      }
      if (pf % 2 === 0) k.world.effects.chainTrail(k.x + k.facing * 50, mid(k, 130), k.x + k.facing * VP.stopDist, mid(k, 120), 80, RED);
      if ((all && pf >= 5) || pf + 1 >= VP.pull) next(4);
    } else if (ph === 4) {
      d.pose = pf < VP.wrap1 ? 6 : 7;
      if (pf === 1) { // golpe de remate: vuelve a poder golpear a los arrastrados
        k.world.sfx.play('chainFinisher');
        // El corte del vacio acompana al remate de la cadena.
        // RETIRADO: soren_void_slash caia en el mismo frame que el impacto de
        // cadena. Dos explosiones principales a la vez no se leen como una
        // sola accion. El corte lo aporta ya prod_soren_void_arc en el inicio.
        k.hitList.clear();
        k.strike({ x: 10, w: 190, y: 40, h: 200 }, VP.finish, 'VOID_CHAIN_PULL');
        k.world.effects.heavyChainImpact(k.x + k.facing * 110, k.y);
        k.world.emitWorld?.({kind:'CHAIN_IMPACT',x:k.x+k.facing*110,y:k.y,sourceId:'SOREN',force:'HEAVY',element:'VOID',radius:180,contact:'GROUND',direction:k.facing,cameraHandled:true});
      }
      if (pf + 1 >= VP.wrap1 + VP.wrap2) next(5);
    } else {
      d.pose = 8;
    }
    d.pf = (d.pf as number) + 1;
  },
  onHit() { /* el enganche se detecta con k.victims en tick */ },
  pose: (k) => hasSorenArt()?sorenFrame('void_chain_pull',(SOREN_ART.animations.void_chain_pull.frames.length===4?[0,1,1,1,2,2,2,3]:[0,1,2,2,3,4,4,5])[Math.max(0,Math.min(7,((k.md.pose as number)||1)-1))])!:`soren_pull_${(k.md.pose as number) || 1}`,
  done: (k) => k.md.phase === 5 && (k.md.pf as number) >= (k.md.engaged ? VP.recHit : VP.recMiss),
  canMoveCancel: (k) => k.md.phase === 5 && (k.md.pf as number) >= 8,
  canAttackCancel: (k) => k.md.phase === 5 && !!k.md.engaged && (k.md.pf as number) >= 3 || k.md.phase === 4 && (k.md.pf as number) >= 9,
};

// ---------------------------------------------------------------------
//  CRIMSON MAELSTROM — remolino de cadenas: 4 barridos radiales que ATRAEN hacia el centro (control de grupo)
//  y un remate que lanza a todos. Invulnerable mientras gira.
// ---------------------------------------------------------------------
const CM = {
  prep1: 8, prep2: 6, spinPose: 5, spinPoses: 6, final: 7, recover: 18,
  radius: 290, pullSpeed: 260,
  spin: { damage: 4, hitstun: 22, hitstop: 3, kbX: 60, kbY: 0, level: 'medium', shake: [2, 4], radial: true } as HitSpec,
  last: { damage: 10, hitstun: 40, hitstop: HITSTOP.special + 3, kbX: 560, kbY: 400, knockdown: true, level: 'finisher', shake: [9, 12], radial: true } as HitSpec,
};
const CM_SPIN_START = CM.prep1 + CM.prep2;
const CM_SPIN_END = CM_SPIN_START + CM.spinPose * CM.spinPoses;
const CM_TOTAL = CM_SPIN_END + CM.final + CM.recover;
const CRIMSON_MAELSTROM: MoveDef = {
  id: 'CRIMSON_MAELSTROM', label: 'Crimson Maelstrom', state: 'SPECIAL', meter: 'energy', cost: COST.CRIMSON_MAELSTROM, blend: 1,
  start(k) { k.md = {}; k.vx = 0; k.vy *= 0.2;k.md.vortex=playerField(k,'prod_soren_vortex',CM.radius*2,{phase:'spawn',phaseOnly:true,durationMs:CM_SPIN_START*1000/60}); },
  tick(k, f) {
    const spinning = f >= CM_SPIN_START - 2 && f < CM_SPIN_END + CM.final;
    if (spinning) k.invuln = Math.max(k.invuln, 2);
    k.vx = approach(k.vx, 0, 7000 * TICK);
    k.vy = approach(k.vy, 0, 7000 * TICK);
    if (f === CM.prep1) { k.world.cam.hit(2, 5, k.facing); k.world.sfx.play('chain'); }
    if(f===CM_SPIN_START){k.md.vortex?.parar();k.md.vortex=playerField(k,'prod_soren_vortex',CM.radius*2,{phase:'loop',maxLoops:6});}
    if (f >= CM_SPIN_START && f < CM_SPIN_END) {
      const s = f - CM_SPIN_START;
      // atracción hacia el centro (sólo en profundidad cercana)
      for (const e of foes(k)) {
        const dx = k.x - e.x;
        if (Math.abs(dx) < CM.radius && Math.abs(k.y - e.y) < 70 && Math.abs(dx) > 70) e.nudge(Math.sign(dx)*CM.pullSpeed*TICK,0);
      }
      if (s % CM.spinPose === 1) { // un barrido por pose
        k.hitList.clear();
        k.strike({ x: -CM.radius, w: CM.radius * 2, y: 10, h: 230 }, CM.spin, 'CRIMSON_MAELSTROM');
        k.world.sfx.play(SOREN_ART.animations.crimson_maelstrom?.frames.length === 9 ? 'vv_sorenSweep' : 'chainWhirl');
        // La cadena girando, un barrido por pose. Antes aqui se lanzaba el
        // colapso del vacio, pero su propio comentario decia "al CERRAR el
        // torbellino": se disparaba en cada vuelta y se gastaba el remate.
        // RETIRADO: chain_spin era del lote antiguo (6 dibujos que solo crecen
        // y decrecen). El barrido lo lleva prod_soren_void_arc.
        k.world.effects.dust(k.x, (k.y - k.baseZ), 2, 80);
      }
    } else if (f === CM_SPIN_END) {
      k.world.sfx.play('chainFinisher');
      k.hitList.clear();
      k.strike({ x: -CM.radius - 20, w: (CM.radius + 20) * 2, y: 0, h: 260 }, CM.last, 'CRIMSON_MAELSTROM');
      // AQUI cierra el torbellino: el colapso del vacio y el latigazo final.
      // El remate no tenia ninguna familia animada propia, solo arte procedural.
      k.md.vortex?.parar();k.md.vortex=playerField(k,'prod_soren_vortex',(CM.radius+20)*2,{phase:'impact'});
      // RETIRADO: infernal_chain era del lote antiguo y caia en el mismo
      // frame que el colapso del vacio, que es el remate real de la tecnica.
      k.world.effects.heavyChainImpact(k.x + k.facing * 140, k.y);
      k.world.emitWorld?.({kind:'CHAIN_IMPACT',x:k.x+k.facing*140,y:k.y,sourceId:'SOREN',force:'MASSIVE',element:'VOID',radius:250,contact:'GROUND',direction:k.facing,cameraHandled:true});
      k.world.cam.hit(5, 10, k.facing);
    }
  },
  onHit() {},
  pose(_k, f) {
    if(hasSorenArt()){
      const frames = SOREN_ART.animations.crimson_maelstrom.frames;
      if (frames.length === 9) {
        if (f < CM.prep1) return frames[0];
        if (f < CM_SPIN_START) return frames[1];
        if (f < CM_SPIN_END) return frames[2 + Math.floor((f - CM_SPIN_START) / CM.spinPose)];
        return f < CM_SPIN_END + CM.final ? frames[8] : sorenFrame('idle', 0)!;
      }
      if(frames.length===4)return f<14?sorenFrame('crimson_maelstrom',0)!:f<CM_SPIN_END?sorenFrame('crimson_maelstrom',1+Math.floor((f-14)/5)%2)!:f<CM_SPIN_END+7?sorenFrame('crimson_maelstrom',3)!:sorenFrame('idle',0)!;
      return sorenFrame('crimson_maelstrom',f<8?0:f<14?1:f<CM_SPIN_END?2+Math.floor((f-14)/5)%2:f<CM_SPIN_END+CM.final?4:5)!;
    }
    if (f < CM.prep1) return 'soren_mael_1';
    if (f < CM_SPIN_START) return 'soren_mael_2';
    if (f < CM_SPIN_END) return `soren_mael_${3 + Math.min(CM.spinPoses - 1, Math.floor((f - CM_SPIN_START) / CM.spinPose))}`;
    if (f < CM_SPIN_END + CM.final) return 'soren_mael_9';
    return 'soren_mael_10';
  },
  done: (_k, f) => f >= CM_TOTAL - 1,
  canMoveCancel: (_k, f) => f >= CM_TOTAL - 8,
  canAttackCancel: (_k, f) => f >= CM_TOTAL - 12,
};

const SOREN_ULTIMATE:MoveDef={
 id:'SOREN_ULTIMATE',label:'Requiem del Vacío',state:'SUPER',meter:'super',cost:100,blend:0,
 start(k){k.md={};k.vx=k.vy=0;k.world.sfx.play('chainCast');k.md.vortex=playerField(k,'prod_soren_vortex',560,{phase:'spawn',phaseOnly:true,durationMs:800});},
 tick(k,f){
  k.vx=k.vy=0;k.invuln=Math.max(k.invuln,2);
  if(f===40)k.world.emitWorld?.({kind:'ULTIMATE_WINDUP',sourceId:'SOREN',x:k.x,y:k.y,element:'VOID',force:'MASSIVE',priority:'CRITICAL'});
  if(f===48){
   k.md.vortex?.parar();k.md.vortex=playerField(k,'prod_soren_vortex',560,{phase:'impact'});
   const last=f===48;k.hitList.clear();
   k.strike({x:-280,w:560,y:0,h:300},{damage:36,hitstun:42,hitstop:12,kbX:720,kbY:280,knockdown:true,level:'finisher',shake:[10,13],radial:true,super:true},'SOREN_ULT_'+f);
   k.world.effects.chainTrail(k.x-260,k.y-k.z-100,k.x+260,k.y-k.z-130,150,0xa84280);
   k.world.sfx.play(SOREN_ART.animations.ultimate?.frames.length === 9 ? 'vv_sorenRequiem' : 'chainFinisher');
   if(last)k.world.emitWorld?.({kind:'ULTIMATE_IMPACT',sourceId:'SOREN',x:k.x,y:k.y,contact:'GROUND',element:'VOID',force:'MASSIVE',radius:310,cameraHandled:true,priority:'CRITICAL'});
  }
 },
 pose(_k,f) {
  const frames = SOREN_ART.animations.ultimate?.frames;
  if (frames?.length === 9) {
   const beats = [0, 7, 15, 24, 32, 40, 44, 48, 58];
   let index = 0;
   while (index + 1 < beats.length && f >= beats[index + 1]) index++;
   return frames[index];
  }
  return sorenFrame('ultimate', f < 20 ? 0 : f < 48 ? 1 : f < 56 ? 2 : 3)!;
 },
 done:(_k,f)=>f>=68,
 recovery:{frames:16,pose:()=>sorenFrame('ultimate',SOREN_ART.animations.ultimate?.frames.length === 9 ? 8 : 5)!},
};
export const SOREN_MOVES: Record<SorenMoveId, MoveDef> = { VOID_CHAIN_PULL, CRIMSON_MAELSTROM,SOREN_ULTIMATE };
