import type Phaser from 'phaser';
import type {Fighter} from '../../core/Fighter';
import type {Effects} from '../../core/Effects';
import {environmentAt} from './environmentProfiles';
import type {WorldEvent} from './types';
type BackgroundFigure={x:number;y:number;kind:'survivor'|'guardian';phase:number;panic:number};
const FIGURES:Record<number,BackgroundFigure[]>={
 1:[{x:5900,y:730,kind:'survivor',phase:1,panic:0}],
 3:[{x:2200,y:710,kind:'guardian',phase:0,panic:0},{x:2280,y:710,kind:'guardian',phase:2,panic:0}],
};
/** Small background figures + sparse weather/status overlays. Uses one graphics object and the FX pool. */
export class LivingAmbience {
 private time=0;private particleAt=0;private figures:BackgroundFigure[];
 constructor(private graphics:Phaser.GameObjects.Graphics,private effects:Effects,private level:number){
  this.figures=(FIGURES[level]??[]).map(f=>({...f}));graphics.setDepth(749);
 }
 react(ev:WorldEvent):void {if(['ULTIMATE_START','HEAVY_IMPACT','BOSS_PHASE'].includes(ev.kind))for(const f of this.figures)if(f.kind==='survivor'&&Math.abs(f.x-ev.x)<900)f.panic=1800;}
 update(dt:number,scroll:number,fighters:readonly Fighter[],intensity=0):void {
  this.time+=dt;const g=this.graphics;g.clear();
  for(const f of this.figures){if(f.x<scroll-200||f.x>scroll+2100)continue;f.panic=Math.max(0,f.panic-dt);
   const fleeing=f.panic>0,x=f.x+(fleeing?Math.sin(this.time/600+f.phase)*90:Math.sin(this.time/1800+f.phase)*6),y=f.y;
   g.fillStyle(f.kind==='guardian'?0x474656:0x171922,f.kind==='guardian'?.5:.65);g.fillCircle(x,y-42,5);g.fillTriangle(x,y-36,x-8,y-12,x+8,y-12);
   const gait=Math.sin(this.time/(fleeing?70:500)+f.phase)*(fleeing?9:1);g.lineStyle(4,0x171922,.65).lineBetween(x-3,y-14,x-5+gait,y).lineBetween(x+3,y-14,x+5-gait,y);
  }
  if(this.time<this.particleAt)return;this.particleAt=this.time+(intensity>.7?150:220);
  let budget=4;
  for(const f of fighters){if(budget<=0)break;if(f.dead||f.x<scroll-100||f.x>scroll+2020)continue;
   const statuses=f.status.active;
   if(statuses.length&&!f.world.hasMicroReactions){const s=statuses[Math.floor(this.time/220)%statuses.length],color=s==='electrified'?0x80ccff:s==='burning'?0xf88e43:s==='timeMarked'?0x91cfa5:0x9b6ab7;
    this.effects.parts.emit({tex:'fx_px',x:f.x+Math.sin(this.time/100)*30,y:f.y-f.z-130,vx:Math.sin(this.time/73)*20,vy:-35,ms:350,w:s==='timeMarked'?7:3,h:3,s0:1,s1:.2,a0:.8,a1:0,tint:color,add:true,depth:f.y+1});budget--;
   }
   if(f.team!=='player'||budget<=0)continue;
   const env=environmentAt(this.level,f.x);
   if(env.rainIntensity>.3||env.ashIntensity>.1||env.heat>.5||env.divineEnergy>.5){
    const rain=env.rainIntensity>.3;
    this.effects.parts.emit({tex:'fx_px',x:f.x-45+Math.sin(this.time/300)*35,y:f.y-f.z-240,vx:env.windStrength*25,vy:rain?160:env.heat>.5?-45:14,ms:rain?320:600,w:rain?1:2,h:rain?5:2,s0:1,s1:.5,a0:.3,a1:0,tint:rain?0x9bb9ce:env.heat>.5?0xdb8b60:env.divineEnergy>.5?0xdccb9a:0xaaa5b4,depth:f.y+1,windK:.6});budget--;
   }
  }
 }
 destroy():void {this.graphics.destroy();this.figures=[];}
}
