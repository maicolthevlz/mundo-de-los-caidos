import Phaser from 'phaser';
import {Fighter,type WorldCtx,type Blocker} from '../core/Fighter';
import type {Hercules} from '../entities/Hercules';
import type {HitData,Box} from '../config/types';
import {HerculesSetpiece,HERCULES_ARENA,type SetpieceEvent} from './HerculesSetpiece';
import type {WorldObject} from './foundations';
import {APOCALYPSE_ART,apocalypseFrame} from './art';
import {FX_HERCULES_FASE} from '../core/FxSequences';
import componentSockets from '../../assets_src/apocalypse/component-sockets.json';
import {PURSUIT_ART} from './pursuitArt';
import {NATIVE_ENV,nativeKey} from '../world/definitive/catalog';

const families:Record<string,string>={post:'post',column:'column',container:'container',wall:'wall',car:'car'};
const sceneryArt=(kind:string,suffix='intact')=>kind==='motorcycle'?{frame:PURSUIT_ART.frames['motorcycle_'+(suffix==='intact'||suffix==='damage'?'intact':'wreck')],key:'ride_motorcycle_'+(suffix==='intact'||suffix==='damage'?'intact':'wreck')}:{frame:APOCALYPSE_ART.frames[kind+'_'+suffix],key:'apoc_'+kind+'_'+suffix};
/** A real neutral Fighter: normal attacks damage world objects through the existing hit resolver. */
export class InteractiveScenery extends Fighter {
 private readonly image:Phaser.GameObjects.Image;
 private readonly scale:number;
 private blocker:Blocker|null=null;
 constructor(world:WorldCtx,readonly object:WorldObject,private readonly event:(e:SetpieceEvent)=>void){
  super(world,'neutral',sceneryArt(object.kind).key,object.x,object.y,object.width*.65);
  const f=sceneryArt(object.kind).frame;
  this.scale=object.kind==='post'||object.kind==='column'?object.height/(f.h-24):object.width/(f.w-24);
  this.image=world.scene.add.image(object.x,object.y,sceneryArt(object.kind).key);
  this.bodyHeight=object.height;this.bodyR=0;this.hitDepth=58;
 }
 tick():void {
  this.savePrev();this.x=this.object.x;this.y=this.object.y;this.z=this.object.z;this.dead=this.object.state==='RESIDUE';this.activeHit=null;
  const solid=['INTACT','RESERVED'].includes(this.object.state);
  if(solid&&!this.blocker){this.blocker={x0:this.x-this.object.width*.4,x1:this.x+this.object.width*.4,y0:this.y-38,y1:this.y+12,h:Math.min(220,this.object.height)};this.world.blockers.push(this.blocker);}
  if(!solid&&this.blocker){const i=this.world.blockers.indexOf(this.blocker);if(i>=0)this.world.blockers.splice(i,1);this.blocker=null;}
 }
 bodySolid():boolean {return false;}
 softBody():boolean {return false;}
 getHurtbox():Box|null {return ['INTACT','RESERVED'].includes(this.object.state)?{x0:this.x-this.object.width/2,x1:this.x+this.object.width/2,b:0,t:this.object.height}:null;}
 receiveHit(hit:HitData,from:Fighter):boolean {
  if(!this.getHurtbox()||from.team!=='player')return false;
  this.object.damage=Math.min(1,this.object.damage+hit.damage/55);
  this.world.effects.dust(this.x,this.y,3,70);
  if(this.object.damage>=1){this.object.state='IMPACTED';this.object.age=0;this.object.owner=null;this.event({kind:'collapse',x:this.x,y:this.y,object:this.object.id});}
  return true;
 }
 render(_alpha:number):void {
  const o=this.object;let suffix=o.state==='RESIDUE'||o.state==='DESTROYED'?'wreck':o.state==='IMPACTED'?'break':o.damage>.3?'damage':'intact';
  const base=families[o.kind]??o.kind;
  if(o.kind!=='motorcycle'&&!APOCALYPSE_ART.frames[base+'_'+suffix])suffix=suffix==='intact'||suffix==='damage'?'intact':'wreck';
  let {frame:f,key}=sceneryArt(base,suffix);let scale=this.scale;
  if(o.kind==='car'){
   const blue=o.id.includes('east'),broken=['RESIDUE','DESTROYED','IMPACTED'].includes(o.state);
   const id=blue?(broken?'blue_wreck':'car_blue'):broken?'car_destroyed':o.damage>.7?'car_critical':o.damage>.5?'car_damage2':o.damage>.2?'car_damage1':'car_red';
   if(this.world.scene.textures.exists(nativeKey(id))){f=NATIVE_ENV.frames[id] as typeof f;key=nativeKey(id);scale=o.width/(NATIVE_ENV.frames[blue?'car_blue':'car_red'].w-28);}
  }
  this.image.setTexture(key).setOrigin(f.px/f.w,f.py/f.h).setPosition(o.x,o.y-o.z).setScale(scale).setRotation(o.angle);
  this.image.setDepth(o.y+(o.z>0?30:0)).setVisible(Math.abs(o.x-this.world.cam.scrollX-960)<1550);
  this.shadow.setPosition(o.x,o.y).setAlpha(o.state==='RESIDUE'?.1:.28).setVisible(this.image.visible&&(o.kind==='car'||o.kind==='motorcycle'));
 }
 debugLines():string[]{return [this.object.id+' '+this.object.state];}
 destroy():void {if(this.blocker){const i=this.world.blockers.indexOf(this.blocker);if(i>=0)this.world.blockers.splice(i,1);this.blocker=null;}this.image.destroy();super.destroy();}
}

export interface HerculesArenaHost {
 world:WorldCtx;boss:Hercules;player:Fighter;
 chase():void;ruins():void;banner(text:string):void;
 pursuit?():void;drivePursuit?():void;
 /** The level owns its modular architecture and ground; suppress the old full-screen plates. */
 nativeCity?:boolean;
}
/** Scene adapter: existing combat, impact response, sound and camera remain authoritative. */
export class HerculesArena {
 readonly model:HerculesSetpiece;
 private readonly bg:Phaser.GameObjects.Image;
 private readonly bgFar:Phaser.GameObjects.Image;
 private readonly tell:Phaser.GameObjects.Graphics;
 private readonly label:Phaser.GameObjects.Text;
 private pieces:{image:Phaser.GameObjects.Image;x:number;y:number;z:number;vx:number;vy:number;vz:number;life:number;spin:number}[]=[];
 private actors:InteractiveScenery[]=[];
 private readonly fist:Phaser.GameObjects.Image;
 private readonly upperArm:Phaser.GameObjects.Image;
 private lastMode='';private seconds=0;
 private ruinsFade=0;
 private lastSlam:{x:number;y:number;age:number}|null=null;
 private cut:Phaser.GameObjects.Image|null=null;
 private cinema:Phaser.GameObjects.Graphics;
 private cinematicWasActive=false;
 constructor(private readonly host:HerculesArenaHost){
  const {world,boss}=host,sc=world.scene;
  this.model=new HerculesSetpiece(boss,{
   event:e=>this.event(e),
   damage:(x,y,r,h,d,id)=>this.damage(x,y,r,h,d,id),
   hand:pose=>{
    const f=APOCALYPSE_ART.frames['carry_'+pose],p=f.hand!;
    return {x:boss.x+boss.facing*(p.x-f.px)*f.scale,y:boss.y,z:(f.py-p.y)*f.scale};
   }
  });
  this.bg=sc.add.image(0,0,'apoc_chase_background').setOrigin(0,0).setDepth(12).setVisible(false);
  this.bgFar=sc.add.image(0,0,'apoc_chase_background').setOrigin(0,0).setDepth(11.9).setVisible(false);
  this.tell=sc.add.graphics().setDepth(1000);
  this.fist=sc.add.image(0,0,'apoc_forearm').setDepth(860).setVisible(false).setOrigin(.5,.15);
  this.upperArm=sc.add.image(0,0,'apoc_upper_arm').setDepth(859).setVisible(false).setOrigin(.5,1);
  this.label=sc.add.text(960,140,'',{fontFamily:'Impact',fontSize:'30px',color:'#ffe6bc',stroke:'#121017',strokeThickness:6}).setOrigin(.5,0).setScrollFactor(0).setDepth(9500);
  this.cinema=sc.add.graphics().setScrollFactor(0).setDepth(9300);
  this.buildObjects();
 }
 private buildObjects():void {
  for(const a of this.actors){a.destroy();const i=this.host.world.fighters.indexOf(a);if(i>=0)this.host.world.fighters.splice(i,1);}
  this.actors=this.model.objects.objects.map(o=>new InteractiveScenery(this.host.world,o,e=>this.event(e)));
  this.host.world.fighters.push(...this.actors);
 }
 private damage(x:number,y:number,r:number,height:number,damage:number,id:string):void {
  const {player,world,boss}=this.host;const hb=player.getHurtbox();
  if(!hb||Math.abs(player.y-y)>65||hb.b>=height||hb.x1<x-r||hb.x0>x+r)return;
  world.directHit?.(boss,player,{damage,hitstun:32,hitstop:8,knockbackX:480,knockbackY:140,knockdown:true,level:'heavy',shake:{amp:7,frames:12},dir:player.x>=x?1:-1,px:player.x,py:70,attackId:'APOC_'+id});
 }
 private event(e:SetpieceEvent):void {
  const {world,boss}=this.host;
  switch(e.kind){
   case 'pickup':world.sfx.play('grabCatch');world.effects.dust(e.x,e.y,7,110);world.cam.hit(2,12,0);break;
   case 'lift':world.effects.dust(e.x,e.y,5,100);break;
   case 'warn':world.sfx.play('tell');break;
   case 'throw':world.sfx.play('whoosh_heavy');world.effects.dust(e.x,e.y,5,160);break;
   case 'transform':this.host.banner('HÉRCULES · EL DESTRUCTOR DE CIUDADES');world.sfx.play('herculesRoar');
    if(world.fx?.disponible(FX_HERCULES_FASE))world.fx.attach(FX_HERCULES_FASE,boss,{anchor:'chest',depth:boss.y+8,maxLoops:4,scale:1.6});
    world.emitWorld?.({kind:'BOSS_PHASE',x:boss.x,y:boss.y,phase:3,source:boss,power:1.5,radius:900});break;
   case 'chase':this.host.chase();this.host.banner('¡AVANZA ENTRE LAS RUINAS!');break;
   case 'ruins':this.host.ruins();this.host.banner('EL TITÁN ESTÁ ACORRALADO');break;
   case 'exposed':world.effects.damageText(boss.x,boss.y-360,'¡BRAZOS EXPUESTOS!','#b8ffcd');break;
   case 'collapse':case 'impact':case 'slam':
    if(e.kind==='slam')this.lastSlam={x:e.x,y:e.y,age:0};
    world.effects.groundRing(e.x,e.y,e.kind==='slam'?125:95,235,'earth');
    if(!world.hasMicroReactions)world.effects.dust(e.x,e.y,10,160);
    world.sfx.play(e.kind==='slam'?'herculesSlam':'explode');world.cam.hit(e.kind==='slam'?8:4,11,0);
    world.emitWorld?.({kind:'GROUND_IMPACT',x:e.x,y:e.y,source:boss,force:'MASSIVE',mass:'GIANT',contact:'GROUND',radius:320,cameraHandled:true});this.fragments(e);break;
  }
 }
 private fragments(e:SetpieceEvent):void {
  const kind=this.model.objects.objects.find(o=>o.id===e.object)?.kind??'wall';
  const ids=kind==='car'||kind==='motorcycle'?['door','wheel','hood','metal']:['bricks','stone'];
  for(let i=0;i<5&&this.pieces.length<30;i++){
   const image=this.host.world.scene.add.image(e.x,e.y,'apoc_'+ids[i%ids.length]).setScale(.16).setDepth(e.y+4);
   this.pieces.push({image,x:e.x,y:e.y,z:20,vx:(i-2)*110,vy:(i%2?1:-1)*26,vz:370+i*35,life:1.5,spin:(i-2)*2});
  }
 }
 tick():boolean {
  const {boss,player}=this.host;this.seconds+=1/60;
  if(this.lastSlam)this.lastSlam.age+=1/60;
  if(boss.phase===2)this.model.enterDivine();
  const owns=this.model.tick(player,boss.h==='IDLE'||boss.h==='RECOVER');
  if(this.model.mode==='PURSUIT')this.host.drivePursuit?.();
  if(this.model.mode==='TRANSFORM'&&Math.floor(this.model.phaseTime*60)%36===0){
    this.host.world.effects.dust(boss.x,boss.y,4,130);this.host.world.effects.tintGlow(boss.x,boss.y-350,380,0xff9b38,500,.25,boss.y+5);this.host.world.cam.hit(2.5,8,0);
  }
  if(owns){boss.activeHit=null;boss.extraHits=[];boss.vx=this.model.action==='APPROACH'?boss.facing*185:0;boss.vy=0;boss.z=boss.vz=0;}
  if(this.model.phase===3){boss.bodyHeight=880;boss.setShadowWidth(460);boss.depthBias=Math.min(-12,player.y-boss.y-12);}
  if(this.model.mode==='RUINS'||this.model.mode==='DEFEATED')this.ruinsFade=Math.min(1,this.ruinsFade+1/32);
  for(let i=this.pieces.length-1;i>=0;i--){const p=this.pieces[i];p.life-=1/60;p.vz-=1100/60;p.z=Math.max(0,p.z+p.vz/60);p.x+=p.vx/60;p.y+=p.vy/60;p.image.setPosition(p.x,p.y-p.z).setRotation(p.image.rotation+p.spin/60).setAlpha(Math.min(1,p.life*2));if(p.life<=0){p.image.destroy();this.pieces.splice(i,1);}}
  return owns;
 }
 beginPursuit():void {this.model.beginPursuit();this.host.banner('¡HÉRCULES HUYE! · PERSÍGUELO');this.host.pursuit?.();}
 frame():string|undefined {
  if(this.model.mode==='TRANSFORM'||this.model.phase===3)return this.model.giantPose;
  if(this.model.carrying&&!['APPROACH','RECOVER'].includes(this.model.action))return 'carry_'+this.model.pose;
  return undefined;
 }
 render():void {
  const m=this.model,cam=this.host.world.cam.scrollX;
  const active=m.phase===3&&!this.host.nativeCity;
  const key=['RUINS','PURSUIT','DEFEATED'].includes(m.mode)?'apoc_ruins_background':'apoc_chase_background';
  // A bounded camera pan never exposes a tile seam. The second image only crossfades arenas.
  const plate=APOCALYPSE_ART.frames[key==='apoc_ruins_background'?'ruins_background':'chase_background'];
  const width=2400,height=width*plate.h/plate.w,shift=Math.max(0,Math.min(width-2080,(cam-HERCULES_ARENA.start)*.055));
  const ruins=key==='apoc_ruins_background';
  this.bg.setTexture(key).setDisplaySize(width,height).setPosition(cam-shift-80,-210).setAlpha(ruins?this.ruinsFade:1).setVisible(active);
  this.bgFar.setTexture('apoc_chase_background').setDisplaySize(width,height).setPosition(cam-shift-80,-210).setVisible(active&&ruins&&this.ruinsFade<1);
  this.tell.clear();
  this.cinema.clear();
  const divine=this.host.boss.h==='TRANSITION'&&this.host.boss.phase===1;
  const transforming=m.mode==='TRANSFORM'||divine,t=divine?this.host.boss.hf/110*1.8:m.phaseTime;
  if(transforming){
    this.cinema.fillStyle(0x050509,.94).fillRect(0,0,1920,112).fillRect(0,1002,1920,78);
    this.host.world.cam.setBaseZoom?.(1+.025*Math.sin(Math.min(1,t/(divine?1.8:6.4))*Math.PI));
    const id=t<1.8?'human_face':t<3.3?'bracer_crack':t<4.9?'titan_face':'titan_fist',f=PURSUIT_ART.frames[id];
    if(f){
      if(!this.cut)this.cut=this.host.world.scene.add.image(0,0,'ride_'+id).setScrollFactor(0).setDepth(9350);
      const local=t<1.8?t:t<3.3?t-1.8:t<4.9?t-3.3:t-4.9,duration=t<1.8?1.8:t<3.3?1.5:t<4.9?1.6:1.5;
      this.cut.setTexture('ride_'+id).setOrigin(.5,.5).setScale((490/f.h)*(1+local*.035)).setPosition(430+local*22,390).setAlpha(Math.min(1,local/.18,(duration-local)/.22)).setVisible(true);
    }
  }else{this.cut?.setVisible(false);if(this.cinematicWasActive)this.host.world.cam.setBaseZoom?.(1);}
  this.cinematicWasActive=transforming;
  const warn=m.warning;
  if(warn){this.tell.lineStyle(4,0xffcf66,.9).strokeEllipse(warn.x,warn.y,warn.r*2,130);this.tell.lineStyle(2,0xff5b36,.7).strokeEllipse(warn.x,warn.y,warn.r*2*(.65+.15*Math.sin(this.seconds*12)),100);}
  const contact=this.lastSlam&&this.lastSlam.age<.35?this.lastSlam:null;
  this.fist.setVisible(m.mode==='CHASE'&&m.phase===3&&(!!contact||!!warn&&warn.kind==='slam'));
  this.upperArm.setVisible(this.fist.visible);
  if(this.fist.visible){
    const f=APOCALYPSE_ART.frames.forearm,up=APOCALYPSE_ART.frames.upper_arm;
    const x=contact?.x??warn!.x,y=(contact?.y??warn!.y)-(contact?0:Math.max(0,warn!.left)*480),alpha=contact?Math.min(1,(.35-contact.age)*6):.9;
    this.fist.setDepth(this.host.player.y-5).setOrigin(.5,1).setScale(440/f.h).setPosition(x,y).setAlpha(alpha).setAngle(-8);
    // The shoulder continues beyond the upper edge; the elbow cuff overlaps the forearm.
    const [jx,jy]=componentSockets.forearm.elbow,scale=440/f.h,angle=-8*Math.PI/180;
    const dx=(jx-f.w*.5)*scale,dy=(jy-f.h)*scale;
    const elbowX=x+dx*Math.cos(angle)-dy*Math.sin(angle),elbowY=y+dx*Math.sin(angle)+dy*Math.cos(angle)+componentSockets.forearm.overlap;
    const [ux,uy]=componentSockets.upper_arm.elbow;
    this.upperArm.setOrigin(ux/up.w,uy/up.h).setDepth(this.host.player.y-6).setScale(620/up.h).setPosition(elbowX,elbowY).setAlpha(alpha).setAngle(-8);
  }
  this.label.setText(m.mode==='TRANSFORM'?'ENTER / TOCAR PARA OMITIR':m.mode==='CHASE'?'AVANZA →  ·  ESQUIVA LAS ZONAS MARCADAS':m.mode==='RUINS'?(m.vulnerable?'CONTRAATACA · BRAZOS EXPUESTOS':'ESPERA EL APLASTAMIENTO Y ESQUIVA'):'');
  this.lastMode=m.mode;
 }
 restart(phase:1|2|3):void {this.model.restart(phase);this.buildObjects();for(const p of this.pieces)p.image.destroy();this.pieces=[];this.lastSlam=null;this.seconds=0;this.lastMode='';this.ruinsFade=0;this.host.boss.depthBias=0;this.host.boss.bodyHeight=510;}
 destroy():void {this.model.cancelCarry();for(const a of this.actors){const i=this.host.world.fighters.indexOf(a);if(i>=0)this.host.world.fighters.splice(i,1);a.destroy();}this.actors=[];for(const p of this.pieces)p.image.destroy();this.pieces=[];this.bg.destroy();this.bgFar.destroy();this.fist.destroy();this.upperArm.destroy();this.tell.destroy();this.label.destroy();this.cinema.destroy();this.cut?.destroy();}
}
