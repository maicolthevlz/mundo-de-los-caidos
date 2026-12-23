import {Fighter,type WorldCtx} from '../core/Fighter';
import {TACTICAL_ART} from '../config/tacticalArt';
import {texKey} from '../config/kibaFrames';
import type {HitData,Box} from '../config/types';
import {ENEMY_PROFILES} from '../core/EnemyProductionFx';
import type {MandoFx} from '../core/FxPlayer';
/** Simulation-clock PNG animation. No timer callbacks survive scene shutdown. */
export class TacticalEffect extends Fighter {
 removeMe=false;protected age=0;protected img:any;
 constructor(world:WorldCtx,readonly effect:string,x:number,y:number,readonly size=140,readonly life=28,readonly owner?:Fighter,readonly warning=false,readonly impact=false){super(world,'neutral','shadow',x,y,1);this.shadow.setVisible(false);this.img=world.scene.add.image(x,y,'shadow');this.rig.setVisible(false);}
 tick():void{this.age++;if(this.age>=this.life||this.owner?.dead||this.warning&&(this.owner as unknown as {special?:string})?.special!=='tactical'){this.removeMe=true;this.img.setVisible(false);}}
 render():void{const a=TACTICAL_ART?.effects[this.effect];if(!a)return;const n=this.impact?Math.min(3,2+Math.floor(this.age/this.life*2)):Math.min(this.warning?1:3,Math.floor(this.age/this.life*(this.warning?2:4))),f=TACTICAL_ART!.frames[a.frames[n]];this.img.setTexture(texKey(a.frames[n])).setOrigin(f.px/f.w,f.py/f.h).setScale(this.size/a.referenceWidth).setPosition(this.x,this.y).setDepth(this.y+5).setVisible(!this.removeMe);}
 getHurtbox():Box|null{return null;}canBeHit(){return false;}bodySolid(){return false;}acceptsHitFrom(){return false;}receiveHit(){return false;}debugLines(){return [];}destroy(){this.img.destroy();super.destroy();}
}
export function playTacticalEffect(w:WorldCtx,fx:string,x:number,y:number,size=140,life=28,owner?:Fighter,warning=false,impact=false):void{if(!TACTICAL_ART?.effects[fx]||w.fighters.filter(f=>f instanceof TacticalEffect&&!f.removeMe).length>=20)return;w.fighters.push(new TacticalEffect(w,fx,x,y,size,life,owner,warning,impact));}
export class TacticalZone extends TacticalEffect {
 private zoneFx?:MandoFx;private family?:string;private activated=false;
 constructor(w:WorldCtx,fx:string,x:number,y:number,readonly radius:number,readonly warn:number,readonly duration:number,readonly damage:number,readonly statuses:NonNullable<HitData['statuses']>,owner:Fighter){
  super(w,fx,x,y,radius*2,warn+duration,owner);(this as {team:string}).team='enemy';
  const id=(owner as Fighter&{def?:{id:string}}).def?.id??'',family=ENEMY_PROFILES[id]?.zone;
  if(family&&w.fx?.disponible(family)){this.family=family;this.img.setVisible(false);this.zoneFx=w.fx.play(family,x,y,{anchor:'ground',phase:'spawn',phaseOnly:true,durationMs:warn*1000/60,depth:y-1});}
 }
 tick():void{super.tick();this.activeHit=null;if(this.removeMe){this.zoneFx?.soltar();return;}if(this.age<this.warn)return;
  if(this.family&&!this.activated){this.activated=true;this.zoneFx?.parar();this.zoneFx=this.world.fx!.play(this.family,this.x,this.y,{anchor:'ground',phase:'loop',depth:this.y-1,maxLoops:Math.ceil(this.duration/9)+1,maxDurationMs:this.duration*1000/60+200});}
  const f=this.age-this.warn;if(f%32===0){this.hitList.clear();this.world.sfx.play('enemyCast');}if(f%32<2)this.activeHit={box:{x0:this.x-this.radius,x1:this.x+this.radius,b:0,t:110},hit:{damage:this.damage,hitstun:12,hitstop:2,knockbackX:120,knockbackY:0,knockdown:false,level:'light',shake:{amp:2,frames:4},dir:1,px:this.x,py:50,attackId:'TACTICAL_ZONE',statuses:this.statuses}};
 }
 render():void{if(this.family){this.img.setVisible(false);return;}const a=TACTICAL_ART?.effects[this.effect];if(!a)return;const n=this.age<this.warn?Math.min(1,Math.floor(this.age/Math.max(1,this.warn)*2)):2+Math.min(1,Math.floor((this.age-this.warn)%32/16)),f=TACTICAL_ART!.frames[a.frames[n]];this.img.setTexture(texKey(a.frames[n])).setOrigin(f.px/f.w,f.py/f.h).setScale(this.radius*2/a.referenceWidth).setPosition(this.x,this.y).setDepth(this.y-1).setVisible(!this.removeMe);}
 destroy():void{this.zoneFx?.soltar();super.destroy();}
}

/** The Karma Weaver captures a grounded opponent at the marked coordinates. */
export class TemporalField extends TacticalEffect {
 readonly radius=148;
 readonly depthRadius=32;
 readonly warn=36;
 readonly active=30;
 private target?:Fighter;
 private cue?:MandoFx;
 private raster=false;

 constructor(w:WorldCtx,x:number,y:number,owner:Fighter){
  super(w,'curse',x,y,296,66,owner);
  this.raster=!!w.fx?.disponible('bestiario_campo_temporal');
  if(this.raster)this.playPhase('spawn',this.warn);
 }

 private playPhase(phase:'spawn'|'loop'|'fade',ticks:number):void {
  this.cue?.parar();
  this.cue=this.world.fx?.play('bestiario_campo_temporal',this.x,this.y,{
   phase,phaseOnly:true,durationMs:ticks*1000/60,depth:this.y-1,
  });
 }

 tick():void{
  super.tick();
  if(this.owner?.destroyed)this.removeMe=true;
  if(this.removeMe){this.release();return;}
  if(this.age!==this.warn)return;
  if(this.raster)this.playPhase('loop',this.active);
  const target=this.world.fighters.find(f=>f.team==='player'&&f.canBeHit()&&f.z<32&&!f.encounterHold&&!f.encounterHoldImmunity&&
   ((f.x-this.x)/this.radius)**2+((f.y-this.y)/this.depthRadius)**2<=1);
  if(!target)return;
  this.target=target;
  target.status.apply('timeMarked');
  target.encounterHold=this;
  target.holdFrame();
 }

 private release(showFade=true):void{
  if(this.target?.encounterHold===this){
   this.target.encounterHold=null;
   this.target.encounterHoldImmunity=105;
  }
  this.target=undefined;
  if(this.cue){
   this.cue.parar();
   this.cue=undefined;
   if(showFade)this.world.fx?.play('bestiario_campo_temporal',this.x,this.y,{phase:'fade',depth:this.y-1});
  }
 }

 render():void{
  if(!this.raster)super.render();
 }

 destroy():void{this.release(false);super.destroy();}
}
