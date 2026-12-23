import Phaser from 'phaser';
import type { Fighter, WorldCtx } from '../core/Fighter';
import { comodidad } from '../config/comfort';
import { quality } from '../config/quality';
import palette from './phase4Palette.json';

export type EnergyRamp = keyof typeof palette;
type Shape = 'bolt' | 'crescent' | 'sigil' | 'orb' | 'pillar' | 'burst' | 'dust';
type Point = {x:number;y:number};
const FPS = 12;
const PALETTES = Object.fromEntries(Object.entries(palette).map(([id,ramp]) =>
  [id, ramp.map(hex => Number.parseInt(hex.slice(1),16))])) as Record<EnergyRamp,number[]>;
const managers = new WeakMap<Phaser.Scene, Set<Effect>>();
const sweeps = new WeakMap<Fighter, Effect>();
const legacy = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('phase4') === 'legacy';
export const rgbEnergy = (ramp:EnergyRamp,index:number) => PALETTES[ramp][index];

interface Options {
  shape: Shape;
  ramp: EnergyRamp;
  anchor: () => Point | null;
  depth: number;
  facing?: number;
  size?: number;
  start?: number;
  end?: number;
  durationMs?: number;
  loop?: () => boolean;
}
interface Effect { alive: boolean; cancel: () => void; advance: (dt:number) => void }

export function energySweep(actor:Fighter,effect?:Effect):void {
  sweeps.get(actor)?.cancel();
  if(effect)sweeps.set(actor,effect);
  else sweeps.delete(actor);
}

function setFor(scene:Phaser.Scene):Set<Effect> {
  const known = managers.get(scene);
  if (known) return known;
  const effects = new Set<Effect>();
  managers.set(scene,effects);
  const update = (_time:number,dt:number) => { for (const effect of effects) effect.advance(Math.min(50,dt)); };
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE,update);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN,() => {
    scene.events.off(Phaser.Scenes.Events.POST_UPDATE,update);
    for (const effect of effects) effect.cancel();
    managers.delete(scene);
  });
  return effects;
}

type Vertex = [number,number];
function line(g:Phaser.GameObjects.Graphics,points:readonly Vertex[],width:number,color:number,alpha=1):void {
  g.lineStyle(width,color,alpha).beginPath().moveTo(...points[0]);
  for (const point of points.slice(1)) g.lineTo(...point);
  g.strokePath();
}

/** Redraw the four shapes on twos. Position follows the live socket each render. */
function geometry(shape:Shape,cel:number,seed:number):Vertex[][] {
  const time = cel+seed*7;
  const flicker = Math.sin(time*2.19);
  const extent = cel < 3 ? .32 + cel*.17 : cel < 5 ? 1 : 1-(cel-5)*.081;
  if (shape==='bolt'||shape==='pillar') {
    const tracks:Vertex[][]=[[[0,0],[26,-12-flicker*13],[45,12+flicker*21],[68,-20],[94,6-flicker*12],[121,-17]]];
    for (let i=1;i<=3;i++) {
      const [x,y] = tracks[0][i], sign=(time+i)%2===0?1:-1;
      tracks.push([[x,y],[x+17,y+13*sign],[x+31,y+(28+i*6)*sign]]);
    }
    return tracks.map(branch=>branch.map(([x,y])=>
      shape==='pillar'?[y*extent,-x*1.65*extent]:[x*extent,y*extent]));
  }
  if (shape==='orb' || shape==='sigil' || shape==='crescent') {
    const points:Vertex[][]=[];
    const paths = shape==='sigil'?3:2;
    for (let j=0;j<paths;j++) {
      const contour:Vertex[]=[];
      for (let i=0;i<=16;i++) {
        const theta=shape==='crescent' ? -Math.PI*.82+cel*.13+j*.095+i*Math.PI*.92/16 :
          time*.31+j*Math.PI/2+i*Math.PI*(shape==='orb'?2:1.8)/16;
        const r=extent*((shape==='orb'?23:86)-j*7+Math.sin(theta*5+time)*3);
        contour.push([Math.cos(theta)*r+(shape==='crescent'?12:0), Math.sin(theta)*r*(shape==='sigil'?.44:1)]);
      }
      points.push(contour);
    }
    if (shape==='sigil') for(let i=0;i<6;i++){
      const angle=i*Math.PI/3+time*.2,x=66*Math.cos(angle)*extent,y=27*Math.sin(angle)*extent;
      points.push([[x-5,y],[x,y-7],[x+5,y],[x,y+6],[x-5,y]]);
    }
    return points;
  }
  return Array.from({length:shape==='dust'?5:9},(_,i) => {
    const angle=i*.72+time*.12, r=(20+((i*17+time)%48))*extent;
    const x=Math.cos(angle)*r, y=Math.sin(angle)*r*(shape==='dust'?.24:1);
    return [[x*.35,y*.32],[x*.76-4,y*.66+5],[x,y]];
  });
}

export function energyEffect(world:Pick<WorldCtx,'scene'>,opts:Options):Effect|undefined {
  const scene=world.scene;
  if(legacy || !scene?.textures?.exists('phase4_punch_1_body') || typeof scene.events?.on!=='function') return;
  const pos=opts.anchor();
  if(!pos) return;
  const active=setFor(scene);
  if(active.size >= (quality.level==='low'?5:15)) active.values().next().value?.cancel();
  const layers=['glow','body','core','particles'].map((name,i)=> scene.add.graphics()
    .setName(`phase4_${opts.shape}_${name}`).setDepth(opts.depth+i*.012)
    .setBlendMode(name==='body'||name==='particles'&&opts.shape==='dust'?Phaser.BlendModes.NORMAL:Phaser.BlendModes.ADD));
  const ramp=PALETTES[opts.ramp], seed=Math.floor(Math.random()*3), start=opts.start??0,end=opts.end??12;
  const scale=(opts.size??1)*(.9+Math.random()*.2);
  const celMs=(opts.durationMs??((end-start)*1000/FPS))/(end-start);
  const flip=opts.facing??1;
  let age=0,last=-1;
  const effect:Effect={
    alive:true,
    cancel(){
      if(!active.delete(effect))return;
      effect.alive=false;
      for(const layer of layers)layer.destroy();
    },
    advance(dt){
      age+=dt;
      let index=start+Math.floor(age/celMs);
      if(index>=end) {
        if(opts.loop?.()) index=start+(index-start)%(end-start);
        else {effect.cancel();return;}
      }
      const point=opts.anchor();
      if(!point){effect.cancel();return;}
      for(const layer of layers)layer.setPosition(point.x,point.y).setScale(scale*flip,scale);
      if(index===last)return;
      last=index;
      for(const layer of layers)layer.clear();
      const [glow,body,core,particles]=layers;
      const lines=geometry(opts.shape,index,seed), tail=Math.max(0,index-8);
      for(let i=0;i<lines.length;i++){
        const path=lines[i];
        if(index>=9&&(index+i)%4===0)continue;
        const w=(index===3||index===4?11:7)*(i===0?1:.55)-tail;
        if(w<1)continue;
        if(quality.q.lights&&opts.shape!=='dust') {
          line(glow,path,w+16,ramp[3],.11*comodidad.destellos);
          line(glow,path,w+8,ramp[2],.25*comodidad.destellos);
        }
        line(body,path,w,ramp[index>=9?4:3]);
        line(body,path,Math.max(1,w*.63),ramp[index>=9?3:2]);
        if(index<9&&opts.shape!=='dust')line(core,path,Math.max(1,w*.27),ramp[index<3?1:0]);
        const [x,y]=path[path.length-1];
        particles.fillStyle(ramp[i%4===0?5:2],.95-tail*.21).fillTriangle(x,y,x+4+index,y-2,x+3,y+4);
      }
    }
  };
  active.add(effect);
  effect.advance(0);
  return effect;
}

export const powerAnchor = (actor:Fighter,part:'hand'|'foot'|'chest'|'weapon'='hand') =>
  () => !actor.dead && actor.rig.main.active ? actor.socket(part) ??
    {x:actor.x+actor.facing*(part==='chest'?0:65),y:actor.y-actor.z-actor.baseZ-(part==='foot'?35:140)} : null;

const castGroups: [EnergyRamp,RegExp][] = [
  ['enemyThor',/thor/],
  ['enemyZeus',/zeus/],
  ['enemySusanoo',/susanoo/],
  ['enemyBuda',/buda/],
  ['enemyAzael',/azael/],
  ['enemyHercules',/hercules/],
  ['enemyStorm',/thor|zeus|susanoo|herald|sentinel/],
  ['enemyToxic',/ashen|ashpriest|widow|priest|siren/],
  ['enemyVoid',/void|oracle|shadow|echo|rift/],
  ['enemyInfernal',/infernal|warlock|ember|hellknight/],
  ['enemyIce',/glacial|buda/],
  ['enemyCenith',/acolyte|cenith|custodian|ascended|azael|celestial/],
];

export const enemyEnergyRamp = (name:string):EnergyRamp|undefined =>
  castGroups.find(([,pattern])=>pattern.test(name.toLowerCase()))?.[0];

export function energySparks(world:WorldCtx,point:Point,depth:number,ramp:EnergyRamp,count:number):void {
  for(let i=0;i<quality.n(count);i++){
    const theta=Math.random()*Math.PI*2,speed=90+Math.random()*242;
    world.effects.parts.emit({tex:'fx_px',x:point.x,y:point.y,vx:Math.cos(theta)*speed,vy:Math.sin(theta)*speed-35,
      grav:150,drag:.62,ms:160+Math.random()*190,w:3+Math.random()*4,h:2,add:ramp!=='dust',
      align:true,depth,a0:.94,a1:0,s1:.38,tintRamp:PALETTES[ramp].slice(0,5),category:'impact'});
  }
}
