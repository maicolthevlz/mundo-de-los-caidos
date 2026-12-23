import type { Fighter } from '../../core/Fighter';
import { quality } from '../../config/quality';
import { SURFACES,surfaceAt } from './materials';
import type { SurfaceZone } from './types';
import {massClass} from './ImpactResponseSystem';

/** Actual travel, never animation frame count; one owner for player and important enemies. */
export class FootstepSystem {
 private tracks=new WeakMap<Fighter,{x:number;y:number;distance:number;last:number;step:number}>();
 private elapsed=0;
 emitted=0;
 constructor(private level:number,private zones:SurfaceZone[]=[]){ }
 update(fighters:readonly Fighter[],dt:number,camX:number,viewW:number):void {
  this.elapsed+=dt;
  for(const f of fighters){
   const old=this.tracks.get(f),next={x:f.x,y:f.y,distance:old?.distance??0,last:old?.last??-1000,step:old?.step??0};this.tracks.set(f,next);
   const enemy=f as Fighter&{def?:{boss?:boolean;armor?:boolean};state?:string;stateFrame?:number};
   if(!old||f.dead||f.z>1||f.x<camX-120||f.x>camX+viewW+120||f.team!=='player'&&!enemy.def?.boss&&!enemy.def?.armor)continue;
   const sidestep = f.team === 'player' && enemy.state === 'DASH';
   if(!sidestep&&!/WALK|RUN|APPROACH|POSITION|MOVE/.test(enemy.state??'')){next.distance=0;continue;}
   const d=Math.hypot(f.x-old.x,(f.y-old.y)*1.4);if(d>90||d<.1)continue;
   next.distance+=d;
   const stride=f.team==='player'?95:140;
   if (sidestep ? enemy.stateFrame !== 4 : next.distance < stride || this.elapsed-next.last < 180) continue;
   next.distance%=stride;next.last=this.elapsed;this.emitted++;
   const data=SURFACES[surfaceAt(this.level,f.x,f.y,this.zones)];
   const mass=massClass(f);next.step++;
   if(f.world.hasMicroReactions){f.world.sfx.playMass(data.sound,mass);f.world.emitWorld?.({kind:'FOOTSTEP',x:f.x+(next.step%2?12:-12),y:f.y,contactHeight:0,source:f,mass,force:'LIGHT',contact:'GROUND',radius:55,step:next.step,direction:Math.sign(f.vx)||f.facing,power:mass==='GIANT'?.65:mass==='HEAVY'?.4:.2});continue;}
   f.world.sfx.play(data.sound);
   for(let i=0;i<Math.min(data.particles,quality.level==='low'?1:2);i++)f.world.effects.parts.emit({tex:data.tex,x:f.x+(i?14:-14),y:f.y-3,vx:(i?1:-1)*18,vy:-20,grav:70,ms:260,s0:data.tex==='fx_smoke'?.07:.9,s1:data.tex==='fx_smoke'?.14:.3,a0:.18,a1:0,tint:data.tint,depth:f.y+1,w:data.tex==='fx_px'?3:undefined,h:data.tex==='fx_px'?2:undefined});
  }
 }
}
