import type Phaser from 'phaser';
import type {Fighter} from '../../core/Fighter';
import type {Effects} from '../../core/Effects';
import {quality} from '../../config/quality';
import {SurfaceReactionSystem} from './SurfaceReactionSystem';
import {WaterReactionSystem} from './WaterReactionSystem';
import {ProceduralDecals} from './ProceduralDecals';
import {WorldPresentationState} from './WorldPresentationState';
import {MassCameraResponse} from './MassCameraResponse';
import {FORCE_POWER,ImpactResponseSystem,massClass} from './ImpactResponseSystem';
import type {WorldEvent} from './types';
type Trace={x:number;y:number;height:number;radius:number;age:number;life:number;kind:'ring'|'bolt'|'slash'|'clock';color:number;direction:number;seed:number;priority:number};
export interface MicroHost {fighters():readonly Fighter[];camera(amp:number,frames:number):void;audio(ev:WorldEvent):void;debris?(ev:WorldEvent,material:'wood'|'metal'|'stone'):void;}
/** Surface-aware presentation only: never applies damage, stun, knockback or enemy input decisions. */
export class MicroReactionSystem {
 readonly surfaces:SurfaceReactionSystem;readonly water:WaterReactionSystem;readonly decals:ProceduralDecals;
 readonly environment=new WorldPresentationState();readonly massCamera=new MassCameraResponse();
 private traces:Trace[]=[];private clock=0;private statusSoundAt=0;private statusAt=new WeakMap<Fighter,number>();private burned=new WeakSet<Fighter>();private deadBurned=new WeakSet<Fighter>();
 private flight=new WeakMap<Fighter,{air:boolean;warned:boolean}>();processed=0;lastImpact:WorldEvent|null=null;
 private foreground:Phaser.GameObjects.Graphics;
 constructor(scene:Phaser.Scene,private effects:Effects,level:number,private host:MicroHost,private graphics:Phaser.GameObjects.Graphics){
  this.surfaces=new SurfaceReactionSystem(level);this.water=new WaterReactionSystem(effects,level);this.decals=new ProceduralDecals(scene,quality.level==='low'?20:30);
  graphics.setDepth(13);this.foreground=scene.add.graphics().setDepth(9004);effects.parts.environmentSampler=this.environment.sample;
 }
 private trace(ev:WorldEvent,kind:Trace['kind'],radius:number,color:number,life=400):void {
  const priority=ev.priority==='CRITICAL'||ev.force==='DIVINE'||ev.force==='MASSIVE'?3:ev.priority==='AMBIENT'?0:1;
  if(this.traces.length>=(quality.level==='low'?8:16)){const victim=this.traces.findIndex(t=>t.priority<=priority);if(victim<0)return;this.traces.splice(victim,1);}
  this.traces.push({x:ev.x,y:ev.y,height:ev.contactHeight??0,radius,age:0,life,kind,color,direction:ev.direction??1,seed:Math.round(ev.x+ev.y),priority});
 }
 onEvent(input:WorldEvent):void {
  const ev=ImpactResponseSystem.normalize(input);
  ev.power??=FORCE_POWER[ev.force];this.lastImpact=ev;this.processed++;this.environment.onEvent(ev);
  if(ev.kind.startsWith('ENCOUNTER'))return;
  if(this.environment.criticalMs>0)this.effects.parts.reserveImportant=Math.max(this.effects.parts.reserveImportant,600);
  const r=this.surfaces.response(ev),color=ev.element==='FIRE'?0xf3a34e:ev.element==='VOID'?0x9e619e:ev.element==='WIND'?0xb7d9d0:ev.sourceId.toLowerCase()==='zeus'?0xe8f4ff:0x8bcfff;
  if(ev.sourceId.toLowerCase()==='buda'&&(ev.kind==='BOSS_PHASE'||ev.kind==='BOSS_CHARGE')){this.trace(ev,'clock',65,0xd8c9a0,550);this.host.audio(ev);return;}
  if(ev.kind==='TIME_STOP'||ev.kind==='TIME_SLOW'||ev.kind==='TIME_RESUME'){
   this.trace(ev,'clock',ev.kind==='TIME_RESUME'?65:95,0xcfc8a3,ev.kind==='TIME_RESUME'?300:900);this.host.audio(ev);return;
  }
  if(ev.kind==='ULTIMATE_WINDUP'||ev.kind==='PERFECT_DODGE'){this.host.audio(ev);return;}
  if(ev.kind==='ULTIMATE_START'||ev.kind==='BOSS_CHARGE'||ev.kind==='TRANSFORMATION_START'){
   this.trace(ev,ev.element==='VOID'?'slash':'ring',ev.kind==='BOSS_CHARGE'?65:90,color,500);this.effects.parts.impulse(ev.x,ev.y,ev.radius??350,.5,ev.direction);this.host.audio(ev);return;
  }
  if(ev.kind==='FOOTSTEP'){
   if(r.footprint)this.decals.add({...ev,priority:'AMBIENT'},r.surface,'foot');
   this.water.impact(ev);
   const running=ev.mass!=='HEAVY'||!ev.source||Math.hypot(ev.source.vx,ev.source.vy)>300;
   const camera=running?this.massCamera.step(ev.mass,this.clock,ev.step??0):null;if(camera)this.host.camera(camera.amp,camera.frames);
   if(r.surface!=='water')this.dust(ev,r.tint,ev.mass==='NORMAL'||ev.mass==='LIGHT'?1:2,true);
   return;
  }
  if(ev.kind==='TELEPORT_DEPART'||ev.kind==='TELEPORT_ARRIVE'){
   this.trace(ev,ev.element==='WIND'?'slash':ev.element==='TIME'?'clock':'bolt',65,color,140);this.water.impact(ev);this.dust(ev,r.tint,2);return;
  }
  if(ev.kind==='WIND_BLAST')this.trace(ev,'slash',Math.min(240,ev.radius??180),0xc1dcd4,240);
  if(ev.kind==='FIRE_BLAST'&&this.environment.sample(ev.x,ev.y).rainSuppression>.2)this.effects.parts.emit({tex:'fx_smoke',x:ev.x,y:ev.y-(ev.contactHeight??0),vy:-60,ms:600,s0:.12,s1:.3,a0:.2,a1:0,tint:0xc8c5c3,category:'ambient',priority:'NORMAL'});
  this.water.impact(ev);
  const strong=['HEAVY','MASSIVE','DIVINE'].includes(ev.force);
  if(r.makeCrack&&ev.kind!=='ENEMY_ENTRY'&&ev.element!=='WIND')this.decals.add(ev,r.surface);
  if(r.burn)this.decals.add({...ev,element:'FIRE'},r.surface,'burn');
  if(ev.element==='WIND'&&ev.contact==='GROUND')this.decals.add({...ev,element:'WIND'},r.surface,'cut');
  if(ev.contact!=='BODY'&&strong){
   if(r.surface!=='water')this.host.debris?.(ev,r.debris);
   if(r.surface!=='water')this.effects.parts.impulse(ev.x,ev.y,ev.radius??180,ev.power,ev.direction);
   this.dust(ev,r.tint,r.surface==='water'||r.surface==='metal'?0:Math.min(5,Math.ceil(ev.power*3)));
   if(ev.force==='MASSIVE'||ev.force==='DIVINE'||ev.kind==='TRANSFORMATION_COMPLETE')this.trace(ev,'ring',Math.min(280,70+ev.power*100),r.tint,420);
  }
  if(r.surface==='metal'&&ev.contact!=='BODY'||ev.element==='ELECTRIC'||ev.element==='VOID')this.trace(ev,ev.element==='VOID'?'slash':'bolt',ev.contact==='BODY'?28:55,color,150);
  if(ev.element==='ELECTRIC'||ev.force==='DIVINE'){
   for(const f of this.host.fighters()){const d=Math.hypot(f.x-ev.x,(f.y-ev.y)*2);if(d>(ev.radius??250))continue;f.shadowLight={direction:Math.sign(f.x-ev.x),strength:1-d/(ev.radius??250),leftMs:140};}
  }
  if((ev.kind==='HEAVY_LANDING'||ev.kind==='DIVINE_LANDING')&&!ev.cameraHandled){const c=MassCameraResponse.landing(ev.mass,ev.force);this.host.camera(c.amp,c.frames);}
  this.host.audio(ev);
 }
 private dust(ev:WorldEvent,color:number,n:number,step=false):void {
  for(let i=0;i<n;i++){const angle=(i/Math.max(1,n))*Math.PI*2;this.effects.parts.emit({tex:'fx_smoke',x:ev.x,y:ev.y-(ev.contactHeight??0),vx:Math.cos(angle)*(step?12:40)*(ev.power??1)-(step?(ev.direction??0)*20:0),vy:-15+Math.sin(angle)*8,ms:step?260:500,s0:step?.055:.08,s1:step?.1:.18,a0:.16,a1:0,tint:color,depth:ev.contact==='BODY'?ev.y+1:14,category:'ambient',priority:step?'AMBIENT':'NORMAL',windK:.5});}
 }
 update(dt:number,scroll:number):void {
  this.clock+=dt;this.environment.update(dt);this.water.update(dt);this.decals.update(dt,scroll);
  for(const f of this.host.fighters()){
   if(f.shadowLight){f.shadowLight.leftMs-=dt;if(f.shadowLight.leftMs<=0)f.shadowLight=undefined;}
   if(f.x<scroll-100||f.x>scroll+2020)continue;
   const air=f.z>20,previous=this.flight.get(f);this.flight.set(f,{air,warned:previous?.warned&&air||false});
   if(air&&f.vz<0&&f.z<110&&!previous?.warned&&massClass(f)==='GIANT'){
    this.flight.set(f,{air:true,warned:true});this.host.audio({kind:'HEAVY_LANDING',x:f.x,y:f.y,mass:'GIANT',power:.2,id:'anticipation'});
   }
   if(f.status.has('burning'))this.burned.add(f);else if(!f.dead)this.burned.delete(f);
   if(f.dead){if(this.burned.has(f)&&!this.deadBurned.has(f)){this.deadBurned.add(f);this.embers(f,3);}continue;}
   if(this.clock<(this.statusAt.get(f)??0))continue;
   this.statusAt.set(f,this.clock+500+Math.random()*400);
   if(f.status.has('electrified')){this.trace({kind:'ELECTRIC_DISCHARGE',x:f.x,y:f.y,contactHeight:f.z+130,priority:'AMBIENT'},'bolt',28,0xa9e1ff,90);
    if(this.clock>=this.statusSoundAt){this.statusSoundAt=this.clock+2400+Math.random()*1400;this.host.audio({kind:'ELECTRIC_DISCHARGE',x:f.x,y:f.y,id:'status-electric',priority:'AMBIENT'});}
   }
   if(f.status.has('burning')){this.embers(f,2);this.effects.parts.emit({tex:'fx_smoke',x:f.x,y:f.y-f.z-110,vy:-35,ms:500,s0:.045,s1:.11,a0:.15,a1:0,tint:0x65505a,category:'ambient',priority:'AMBIENT'});}
   if(f.status.has('timeMarked'))this.trace({kind:'TIME_SLOW',x:f.x,y:f.y,contactHeight:f.z+f.bodyHeight+12},'clock',14,0xc4cdb6,500);
  }
  this.graphics.clear();this.foreground.clear();this.water.draw(this.graphics);
  for(const t of this.traces){t.age+=dt;if(t.age>=t.life)continue;const g=t.height>0||t.kind==='bolt'?this.foreground:this.graphics,p=t.age/t.life,a=1-p,y=t.y-t.height;g.lineStyle(t.kind==='bolt'?2:1.5,t.color,a*.55);
   if(t.kind==='ring')g.strokeEllipse(t.x,y,t.radius*(.3+p)*2,t.radius*(.3+p)*.5);
   if(t.kind==='clock'){g.strokeCircle(t.x,y,t.radius);g.lineBetween(t.x,y-t.radius*.6,t.x,y).lineBetween(t.x,y,t.x+t.radius*.4,y);for(let i=0;i<8;i++){const a=i*Math.PI/4;g.lineBetween(t.x+Math.cos(a)*t.radius*.8,y+Math.sin(a)*t.radius*.8,t.x+Math.cos(a)*t.radius,y+Math.sin(a)*t.radius);}}
   if(t.kind==='slash'){let px=t.x-t.radius,py=y+12;for(let i=1;i<=8;i++){const u=i/8,x=t.x-t.radius+2*t.radius*u,ny=y+12*(1-u)+4*u-Math.sin(u*Math.PI)*t.radius*.2;g.lineBetween(px,py,x,ny);px=x;py=ny;}}
   if(t.kind==='bolt'){let px=t.x-t.radius*.5,py=y;for(let i=1;i<=5;i++){const x=t.x-t.radius*.5+t.radius*i/5,ny=y+Math.sin(t.seed+i*7)*8;g.lineBetween(px,py,x,ny);if(i===3)g.lineBetween(x,ny,x+8,ny-12);px=x;py=ny;}}
  }
  this.traces=this.traces.filter(t=>t.age<t.life);
 }
 private embers(f:Fighter,n:number):void {for(let i=0;i<n;i++)this.effects.parts.emit({tex:'fx_px',x:f.x+(i-1)*10,y:f.y-f.z-(f.dead?5:100),vx:(Math.random()-.5)*20,vy:-20-Math.random()*20,ms:700,w:2,h:3,a0:.7,a1:0,tint:0xf99b45,add:true,depth:f.y+1,category:'ambient',priority:'AMBIENT'});}
 debug():string {const e=this.lastImpact;return `MICRO ${this.processed} ${e?.force??'-'} ${e?this.surfaces.at(e.x,e.y):'-'} r=${e?.radius??0} masa=${e?.mass??'-'} decals=${this.decals.active}/${this.decals.cap} debris=${this.effects.parts.debrisAlive} p=${this.effects.parts.alive}`;}
 destroy():void {this.decals.destroy();this.water.clear();this.environment.clear();this.traces=[];this.graphics.destroy();this.foreground.destroy();this.effects.parts.environmentSampler=undefined;}
}
