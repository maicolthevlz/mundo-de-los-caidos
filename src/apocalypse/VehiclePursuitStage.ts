import Phaser from 'phaser';
import type {WorldCtx} from '../core/Fighter';
import type {Kiba} from '../entities/Kiba';
import type {Hercules} from '../entities/Hercules';
import type {FrameDef} from '../config/kibaFrames';
import type {InputManager} from '../core/InputManager';
import type {EnvMeta} from '../world/envConfig';
import {MovingAshStreet} from './MovingAshStreet';
import {VehiclePursuit,PURSUIT_STAGES,type PursuitEvent,type PursuitInput} from './VehiclePursuit';
import {PURSUIT_ART} from './pursuitArt';
import {APOCALYPSE_ART} from './art';
import {PURSUIT_POWERS} from './pursuitPowers';
import {bus} from '../ui/debugBus';
import {MotorcycleArt,motorcycleReady} from './MotorcycleArt';

export interface PursuitStageHost {world:WorldCtx;boss:Hercules;player:Kiba;frames:Record<string,FrameDef>;env:EnvMeta;vehicleFailed():void;}
export class VehiclePursuitStage {
 readonly model:VehiclePursuit;readonly root:Phaser.GameObjects.Container;readonly street:MovingAshStreet;
 private field:Phaser.GameObjects.Container;
 private truck:Phaser.GameObjects.Image;private hero:Phaser.GameObjects.Image;private titan:Phaser.GameObjects.Image;
 private shadow:Phaser.GameObjects.Image;private smoke:Phaser.GameObjects.Image;
 private bikes=new Map<number,Phaser.GameObjects.Image>();private shots=new Map<number,Phaser.GameObjects.Image>();
 private threats=new Map<number,Phaser.GameObjects.Image>();private wheels:Phaser.GameObjects.Image[]=[];
 private bikePool:Phaser.GameObjects.Image[]=[];private shotPool:Phaser.GameObjects.Image[]=[];private threatPool:Phaser.GameObjects.Image[]=[];
 private pieces:{image:Phaser.GameObjects.Image;x:number;y:number;z:number;vx:number;vz:number;age:number}[]=[];
 private before={distance:0,x:-450,y:945,bx:1490,by:930,bz:0,hx:0,hz:0};
 private previousShots=new Map<number,{x:number;z:number}>();private previousBikes=new Map<number,{x:number;y:number}>();
 private exitWall:Phaser.GameObjects.Image;private exitBroken=false;
 private structures:{image:Phaser.GameObjects.Image;worldX:number;impact:number|null}[]=[];private finaleImpact=false;
 private powerReferenceHeight=new Map<string,number>();
 private fx:{image:Phaser.GameObjects.Image;left:number;x:number;y:number;id:string}[]=[];
 private health:Phaser.GameObjects.Graphics;private hints:Phaser.GameObjects.Text;private warnings:Phaser.GameObjects.Graphics;
 private hpText:Phaser.GameObjects.Text;
 private debugText:Phaser.GameObjects.Text;
 private controls:PursuitInput={x:0,y:0,fire:false,dodge:false};
 private mountFrom:{x:number;y:number;z:number};private failed=false;
 private readonly motorcycle?:MotorcycleArt;
 constructor(private readonly host:PursuitStageHost){
  const {world,player}=host,sc=world.scene;this.mountFrom={x:player.x-world.cam.scrollX,y:player.y,z:player.z};
  // Moto para todo el reparto (el lobo sigue en la camioneta: no puede pilotar).
  const useBike=!player.isWolf&&motorcycleReady(sc);
  this.model=new VehiclePursuit({event:e=>this.event(e),bossHp:()=>host.boss.hp,hitBoss:d=>host.boss.receivePursuitDamage(d),hitHero:typeof player.receiveHit==='function'?damage=>{
    player.invuln=0;const hit={damage,hitstun:12,hitstop:2,knockbackX:0,knockbackY:0,knockdown:false,level:'light' as const,shake:{amp:2,frames:6},dir:1 as const,px:player.x,py:120,attackId:'BIKE_BLADE'};
    if(world.directHit)world.directHit(host.boss,player,hit);else player.receiveHit(hit,host.boss);
    const dead=player.dead;if(!dead){player.mountSetpiece();player.invuln=2;}return dead;
  }:undefined,muzzle:()=>{
    if(useBike)return {offsetX:188,height:290+this.model.hero.z};
    const f=PURSUIT_ART.frames.kiba_shoot,h=f.hand!;
    if(player.charId==='KIBA'&&!player.isWolf)return {offsetX:-55+(h.x-f.px)*f.scale,height:140+(f.py-h.y)*f.scale};
    const id=player.cfg.attacks.ATTACK_1.animation,socket=player.socketAt?.(id,'hand');
    return socket?{offsetX:socket.x-world.cam.scrollX-this.model.vehicle.x-this.model.hero.x,height:player.y-socket.y-this.model.hero.z}:{offsetX:85,height:360};
  }},useBike);
  this.root=sc.add.container(0,0).setScrollFactor(0).setDepth(2000);
  this.field=sc.add.container(0,0);this.root.add(this.field);
  this.street=new MovingAshStreet(sc,host.env);this.field.add(this.street.root);
  this.shadow=sc.add.image(0,0,'shadow').setDisplaySize(530,70).setAlpha(.6);this.field.add(this.shadow);
  this.smoke=sc.add.image(0,0,'ride_tire_smoke').setAlpha(.5);this.field.add(this.smoke);
  this.truck=sc.add.image(0,0,'ride_truck');this.field.add(this.truck);
  for(const id of ['wheel_rear','wheel_front']){const im=sc.add.image(0,0,'ride_'+id);this.field.add(im);this.wheels.push(im);}
  this.hero=sc.add.image(0,0,'ride_kiba_brace');this.field.add(this.hero);
  if(useBike)this.motorcycle=new MotorcycleArt(sc,this.field,player.cfg?{cfg:player.cfg,frames:host.frames}:undefined);
  this.titan=sc.add.image(0,0,'apoc_giant_run');this.field.add(this.titan);
  this.exitWall=sc.add.image(0,0,'apoc_wall_intact').setDepth(780);this.field.add(this.exitWall);
  this.warnings=sc.add.graphics().setDepth(1600);this.field.add(this.warnings);
  this.health=sc.add.graphics().setDepth(5000);this.root.add(this.health);
  this.hpText=sc.add.text(54,185,'',{fontFamily:'Arial',fontSize:'22px',color:'#e9f7ff',stroke:'#0b0e17',strokeThickness:3}).setDepth(5002);this.root.add(this.hpText);
  this.hints=sc.add.text(960,168,'',{fontFamily:'Arial',fontSize:'24px',color:'#e9f7ff',stroke:'#0c111b',strokeThickness:5}).setOrigin(.5,0).setDepth(5001);this.root.add(this.hints);
  this.debugText=sc.add.text(36,265,'',{fontFamily:'monospace',fontSize:'16px',color:'#91f1ff',stroke:'#070b14',strokeThickness:4}).setDepth(6000).setVisible(false);this.root.add(this.debugText);
 }
 private event(e:PursuitEvent):void {
  const w=this.host.world;
  const power=PURSUIT_POWERS[this.host.player.charId as keyof typeof PURSUIT_POWERS]??PURSUIT_POWERS.KIBA;
  if(e.kind==='fire'||e.kind==='charged')w.sfx.play(power.sound);
  if(e.kind==='charged'){this.flash('bolt_impact',e.x,e.y-410,.3);const image=this.fx[this.fx.length-1]?.image;if(image)this.powerArt(image,'impact',this.model.time,180);}
  if(e.kind==='intercept'||e.kind==='melee')this.flash('bolt_impact',e.x,e.y-170,.2);
  if(e.kind==='bikeShot'){w.sfx.play('projectileCast');this.flash('crash_sparks',e.x,e.y-210,.16);}
  if(e.kind==='bikeSlash')w.sfx.play('whoosh_heavy');
  if(e.kind==='bossTell'){w.sfx.play('tell');w.sfx.play('herculesRoar');}
  if(e.kind==='bossTell'&&this.model.boss.action==='COLLAPSE'){
   const image=w.scene.add.image(0,0,'apoc_wall_intact').setDepth(780).setOrigin(.5,1).setScale(390/APOCALYPSE_ART.frames.wall_intact.w);this.field.add(image);this.structures.push({image,worldX:this.model.distance+e.x+this.model.speed*1.15,impact:null});
  }
  if(e.kind==='collapse'&&this.model.boss.action==='COLLAPSE'){const s=this.structures.find(s=>s.impact===null);if(s)s.impact=this.model.time;}
  if(e.kind==='victory'){this.model.shotPose=.7;this.flash('bolt_impact',e.x,e.y-350,.35);const image=this.fx[this.fx.length-1]?.image;if(image)this.powerArt(image,'impact',this.model.time,300);}
  if(e.kind==='throw')w.sfx.play('whoosh_heavy');
  if(e.kind==='landing'||e.kind==='collapse'||e.kind==='impact'){w.sfx.play('herculesSlam');w.cam.hit(e.kind==='landing'?9:5,18,0);this.flash('tire_smoke',e.x,e.y-40,.8);this.flash('crash_sparks',e.x,e.y-30,.4);}
  if(e.kind==='bikeCrash'){w.sfx.play('metalBreak');this.flash('crash_sparks',e.x,e.y-80,.42);w.cam.hit(2.5,8,0);}
  if(e.kind==='bikeCrash'||e.kind==='impact'||e.kind==='collapse'){
   for(let i=0;i<3&&this.pieces.length<24;i++){const id=e.kind==='collapse'?'bricks':i===0?'wheel':'metal',f=APOCALYPSE_ART.frames[id],image=w.scene.add.image(e.x,e.y,'apoc_'+id).setScale(65/f.w).setDepth(1300);this.field.add(image);this.pieces.push({image,x:e.x,y:e.y,z:90,vx:(i-1)*130,vz:280+i*35,age:0});}
  }
  if(e.kind==='vehicleHit'){w.sfx.play('metalBreak');this.flash('crash_sparks',e.x,e.y-90,.25);w.cam.hit(4,10,0);}
  if(e.kind==='bossHit'){this.flash('bolt_impact',e.x-80,e.y-320,.18);const image=this.fx[this.fx.length-1]?.image;if(image)this.powerArt(image,'impact',this.model.time,180);}
  if(e.kind==='failed'&&!this.failed){this.failed=true;this.host.vehicleFailed();}
 }
 private flash(id:string,x:number,y:number,left:number):void {if(this.fx.length>=12)return;const image=this.host.world.scene.add.image(x,y,'ride_'+id).setDepth(1300);const f=PURSUIT_ART.frames[id];image.setScale((id==='tire_smoke'?540:180)/f.w);this.field.add(image);this.fx.push({image,left,x,y,id});}
 input(input:InputManager):void {
  const axis=input.axis();this.controls={...axis,fire:input.held('attack')||input.consume('attack',8),charge:input.held('special'),jump:input.consume('jump',8),dodge:input.consume('dash',8)};
 }
 tick():void {
  const m0=this.model;this.before={distance:m0.distance,x:m0.vehicle.x,y:m0.vehicle.y,bx:m0.boss.x,by:m0.boss.y,bz:m0.boss.z,hx:m0.hero.x,hz:m0.hero.z};
  this.previousShots.clear();for(const s of m0.shots)this.previousShots.set(s.id,{x:s.x,z:s.z});
  this.previousBikes.clear();for(const b of m0.bikes)this.previousBikes.set(b.id,{x:b.x,y:b.y});
  this.model.tick(this.controls);
  if(this.model.state==='VICTORY'&&!this.finaleImpact&&this.model.victoryTime>1.65){this.finaleImpact=true;this.event({kind:'landing',x:this.model.boss.x,y:this.model.boss.y});}
  for(let i=this.structures.length-1;i>=0;i--){const s=this.structures[i];if(s.worldX-this.model.distance<-500){s.image.destroy();this.structures.splice(i,1);}}
  for(let i=this.pieces.length-1;i>=0;i--){const p=this.pieces[i];p.age+=1/60;p.vz-=1100/60;p.z=Math.max(0,p.z+p.vz/60);p.x+=(p.vx-this.model.speed)/60;p.image.setPosition(p.x,p.y-p.z).setAngle(p.age*260).setAlpha(Math.min(1,(1.5-p.age)*3));if(p.age>1.5||p.x<-200){p.image.destroy();this.pieces.splice(i,1);}}
  if(!this.exitBroken&&this.model.time>=1.1){this.exitBroken=true;this.event({kind:'collapse',x:1700,y:800});}
  for(let i=this.fx.length-1;i>=0;i--){const f=this.fx[i];f.left-=1/60;f.x-=this.model.speed/60*.7;f.image.setPosition(f.x,f.y).setAlpha(Math.min(1,f.left*6));if(f.left<=0){f.image.destroy();this.fx.splice(i,1);}}
  const {world,player,boss}=this.host,m=this.model;
  if(m.holdsHero){
   const p=m.boardingProgress,blend=p*p*(3-2*p);player.x=player.prevX=world.cam.scrollX+this.mountFrom.x+(m.vehicle.x-55+m.hero.x-this.mountFrom.x)*blend;
   player.y=player.prevY=this.mountFrom.y+(m.vehicle.y-this.mountFrom.y)*blend;
   const dismount=m.state==='VICTORY'?Math.min(1,Math.max(0,(m.victoryTime-2.1)/.7)):0;
   player.z=player.prevZ=this.mountFrom.z+(140-this.mountFrom.z)*blend+Math.sin(Math.PI*p)*115+m.hero.z-dismount*140;
   player.vx=player.vy=player.vz=0;player.facing=1;player.activeHit=null;player.extraHits=[];
  }
  if(m.state!=='VICTORY'){boss.x=boss.prevX=world.cam.scrollX+m.boss.x;boss.y=boss.prevY=m.boss.y;boss.facing=1;}
 }
 private put(image:Phaser.GameObjects.Image,id:string,x:number,y:number,scale?:number):void {
  const f=PURSUIT_ART.frames[id];image.setTexture('ride_'+id).setOrigin(f.px/f.w,f.py/f.h).setPosition(x,y).setScale(scale??f.scale).setDepth(y);
 }
 private powerArt(image:Phaser.GameObjects.Image,phase:'loop'|'impact',time:number,height:number):void {
  const power=PURSUIT_POWERS[this.host.player.charId as keyof typeof PURSUIT_POWERS];if(!power?.family)return;
  const key='fx_'+power.family,textures=this.host.world.scene.textures;if(!textures.exists(key))return;
  const range=power[phase],names=textures.get(key).getFrameNames();
  const name=names[Math.min(names.length-1,range[0]+Math.floor(time*32)%(range[1]-range[0]+1))];if(!name)return;
  const reference=key+':'+phase;let referenceHeight=this.powerReferenceHeight.get(reference);
  if(!referenceHeight){referenceHeight=Math.max(1,...names.slice(range[0],range[1]+1).map(n=>textures.get(key).get(n).height));this.powerReferenceHeight.set(reference,referenceHeight);}
  image.setTexture(key,name).setOrigin(.5,.5).setScale(height/referenceHeight).clearTint();
 }
 render(alpha=1):void {
  const {world,player,boss}=this.host,m=this.model,v=m.vehicle,progress=m.boardingProgress;
  const lerp=(a:number,b:number)=>a+(b-a)*Math.max(0,Math.min(1,alpha));
  const distance=lerp(this.before.distance,m.distance),vx=lerp(this.before.x,v.x),vy=lerp(this.before.y,v.y),bx=lerp(this.before.bx,m.boss.x),by=lerp(this.before.by,m.boss.y),bz=lerp(this.before.bz,m.boss.z);
  this.root.setAlpha(Math.min(1,progress*2));this.street.update(distance);
  const wall=m.time<.8?'wall_intact':m.time<1.1?'wall_damage':m.time<1.5?'wall_break':'wall_wreck';
  this.exitWall.setTexture('apoc_'+wall).setOrigin(.5,1).setScale(430/APOCALYPSE_ART.frames.wall_intact.w).setPosition(1750-distance,810).setVisible(1750-distance>-500);
  for(const s of this.structures){const t=s.impact===null?-1:m.time-s.impact,id=t<0?'wall_intact':t<.12?'wall_damage':t<.4?'wall_break':'wall_wreck';s.image.setTexture('apoc_'+id).setPosition(s.worldX-distance,810);}
  const offset=world.cam.visualOffset;this.field.setPosition(-(offset?.x??0),-(offset?.y??0));
  const truckId=m.state==='FAILED'&&m.failureReason!=='hero'?(m.time-(m.failureAt??m.time)<.3?'truck_break':'truck_wreck'):v.hp<v.maxHp*.25?'truck_critical':v.hp<v.maxHp*.5?'truck_damage':v.hp<v.maxHp*.75?'truck_medium':'truck',truck=PURSUIT_ART.frames.truck,scale=620/(truck.w-28);
  const bounce=Math.sin(distance*.045)*(v.hp<45?3.5:2);this.put(this.truck,truckId,vx,vy+bounce,scale*(truckId==='truck_medium'||truckId==='truck_critical'?PURSUIT_ART.frames[truckId].scale:1));this.truck.setDepth(vy+3);
  // Same-size rotating native wheels, anchored to the original pickup's axle centers.
  for(let i=0;i<2;i++){const im=this.wheels[i],f=PURSUIT_ART.frames[i?'wheel_front':'wheel_rear'];im.setOrigin(.5,.5).setScale(64/Math.max(f.w,f.h)).setPosition(vx+(i?100:-214),vy-(i?62:72)+bounce).setAngle(distance/46*180/Math.PI).setDepth(vy+4).setVisible(m.state!=='FAILED');}
  if(m.damageFlash>0)this.truck.setTint(0xffb7a3);else this.truck.clearTint();
  this.shadow.setPosition(vx,vy+5).setDepth(vy-3);
  const smoke=PURSUIT_ART.frames.tire_smoke;this.put(this.smoke,'tire_smoke',vx-250,vy-3,280/smoke.w);this.smoke.setAlpha(m.state==='FAILED'?.85:v.hp<45?.75:v.hp<90?.5:.2).setDepth(vy-2);
  const action=m.boss.action,at=m.boss.actionTime;
  const pose=m.state==='VICTORY'?(m.victoryTime<1.65?'giant_dying':'giant_death'):m.state==='BOARDING'&&m.time<1.25?(m.time<.7?'herc_crouch':'herc_land'):action==='JUMP'?(at<.85?'herc_crouch':at<2.15?'herc_leap':'herc_land'):action==='CAR'||action==='POST'?'herc_throw':action==='COLLAPSE'||action==='COUNTER'?'herc_land':Math.floor(m.time*5)%2?'giant_run_alt':'giant_run';
  const f=PURSUIT_ART.frames[pose]??APOCALYPSE_ART.frames[pose],prefix=PURSUIT_ART.frames[pose]?'ride_':'apoc_';
  this.titan.setTexture(prefix+pose).setOrigin(f.px/f.w,f.py/f.h).setScale(f.scale).setPosition(bx,by-bz+(action==='RUN'?Math.sin(distance*.014)*4:0)).setDepth(790);
  this.titan.setAlpha(m.state==='FAILED'?.5:1);if(boss.flash>0)this.titan.setTint(0xc8f3ff);else this.titan.clearTint();
  const walking=Math.abs(m.hero.x-this.before.hx)>.001&&m.hero.z===0&&m.meleePose===0&&m.shotPose===0&&m.hero.charge===0&&!m.dodging;
  const dismount=m.state==='VICTORY'&&m.victoryTime>2.1&&m.victoryTime<2.8;
  const kiba=player.charId==='KIBA'&&!player.isWolf&&m.hero.z===0&&m.meleePose===0&&!walking&&!dismount&&!player.dead&&m.hero.hurt===0;
  const heroX=player.x-world.cam.scrollX+(vx-v.x)+lerp(this.before.hx,m.hero.x)-m.hero.x,heroY=player.y-player.z+bounce+(vy-v.y)-(lerp(this.before.hz,m.hero.z)-m.hero.z);
  if(kiba){const id=m.dodging?'kiba_duck':m.hero.charge>0?'kiba_charge':m.shotPose>0?'kiba_shoot':'kiba_brace';this.put(this.hero,id,heroX,heroY);}
  else {
   const id=player.dead?player.frameId:player.isWolf?'x_wolf_idle_1':m.hero.hurt>0?player.cfg.ko.light:dismount?player.cfg.jump[3]:m.hero.z>0?player.cfg.jump[m.hero.vz>0?1:3]:walking?player.cfg.walk.frames[Math.floor(m.time*8)%player.cfg.walk.frames.length]:m.shotPose>0||m.meleePose>0?player.cfg.attacks.ATTACK_1.animation:player.cfg.idle.frames[0];const frame=this.host.frames[id]??this.host.frames[player.cfg.idle.frames[0]];
   if(frame){
    const tex=this.host.world.scene.textures.get(frame.tex).getSourceImage() as HTMLImageElement,facing=player.dead?player.facing:1;
    const dx=frame.rasterDensity??1,dy=frame.rasterDensityY??dx;
    this.hero.setTexture(frame.tex).setOrigin(frame.pivotX*dx/tex.width,frame.pivotY*dy/tex.height)
      .setScale(frame.scale*facing/dx,frame.scale/dy).setPosition(heroX+facing*(frame.offX??0),heroY+(frame.offY??0));
   }
  }
  this.hero.setDepth(v.y+30).setVisible(m.holdsHero||player.dead);
  if(this.motorcycle){
   this.truck.setVisible(false);for(const wheel of this.wheels)wheel.setVisible(false);
   this.hero.setVisible(false);this.shadow.setDisplaySize(480,58);
   this.motorcycle.render(m,vx,vy,this.controls.y||this.controls.x);
  }
  player.rig.setVisible(!m.holdsHero&&!player.dead);player.shadow.setVisible(!m.holdsHero&&!player.dead);boss.rig.setVisible(false);boss.shadow.setVisible(false);
  const alive=new Set(m.bikes.map(b=>b.id));for(const [id,image] of this.bikes)if(!alive.has(id)){image.setVisible(false);this.bikePool.push(image);this.bikes.delete(id);}
  for(const b of m.bikes){let image=this.bikes.get(b.id);if(!image){image=this.bikePool.pop()??world.scene.add.image(0,0,'ride_rammer');if(!image.parentContainer)this.field.add(image);image.setVisible(true);this.bikes.set(b.id,image);}
   const id=b.state==='CRASH'?'bike_crash':b.type==='heavy'||b.type==='interceptor'?b.type+(b.attack>0?'_attack':''):b.type==='gunner'?(b.attack>0?'gunner_fire':b.shotIn<.85?'gunner_aim':'gunner'):b.attack>0?(b.shotIn<.25?'rammer_slash':'rammer_windup'):b.hp===1?'rammer_hit':'rammer',ref=PURSUIT_ART.frames[b.type],p=this.previousBikes.get(b.id)??b,bikeScale=390/(ref.w-28)*(b.state==='CRASH'?PURSUIT_ART.frames.bike_crash.scale:1);this.put(image,id,lerp(p.x,b.x),lerp(p.y,b.y)+Math.sin(distance*.06+b.id)*2,bikeScale);if(b.fromRear)image.setScale(-bikeScale,bikeScale);image.setAngle(b.state==='CRASH'?-Math.min(30,b.crashTime*25):0).setAlpha(b.state==='CRASH'?Math.min(1,(1.3-b.crashTime)*2):1);
  }
  const liveShots=new Set(m.shots.map(s=>s.id));for(const [id,image] of this.shots)if(!liveShots.has(id)){image.setVisible(false);this.shotPool.push(image);this.shots.delete(id);}
  for(const s of m.shots){let image=this.shots.get(s.id);if(!image){image=this.shotPool.pop()??world.scene.add.image(0,0,'ride_bolt');if(!image.parentContainer)this.field.add(image);image.setVisible(true);this.shots.set(s.id,image);}
   const f=PURSUIT_ART.frames.bolt,p=this.previousShots.get(s.id)??s,size=s.hostile?145:s.charged?380:235;image.setPosition(lerp(p.x,s.x),s.y-lerp(p.z,s.z)).setOrigin(.8,.5).setScale((s.hostile?-1:1)*size/f.w,size/f.w).setDepth(1250).setAngle(s.hostile||s.z===s.targetZ?0:Math.atan2(s.originZ-s.targetZ,s.targetDistance)*180/Math.PI);
   image.setTint(s.hostile?0xffaa66:player.charId==='LUNA'?0xff7435:player.charId==='SOREN'?0xde427a:0x83dfff);
   if(!s.hostile)this.powerArt(image,'loop',m.time+s.id*.07,s.charged?180:110);
  }
  this.warnings.clear();
  // Túnel: oscuridad bajo los avisos (los avisos se dibujan encima y siguen legibles) y luces de techo que pasan.
  if(m.state==='DRIVING'&&m.stage.dark){const k=Math.min(1,(m.driveTime-(PURSUIT_STAGES[m.stageIndex-1]?.until??0))/1.5);this.warnings.fillStyle(0x05070c,.55*k).fillRect(-50,0,2100,1080);for(let i=0;i<6;i++){const lx=((i*420-m.distance*.9)%2520+2520)%2520-300;this.warnings.fillStyle(0xffd27a,.5*k).fillRect(lx,96,180,10);}}
  const liveThreats=new Set(m.threats.map(t=>t.id));for(const [id,image] of this.threats)if(!liveThreats.has(id)){image.setVisible(false);this.threatPool.push(image);this.threats.delete(id);}
  for(const t of m.threats){
   if(t.kind==='gap'){ // grieta del puente / rampa: boca negra con bordes de asfalto partido y aviso
    const w=t.radius*2.1,g=this.warnings;g.fillStyle(0x050505,.95).fillEllipse(t.x,t.y+4,w,46).fillStyle(0x2a1a10,.9).fillEllipse(t.x,t.y-6,w*.92,22);
    g.lineStyle(4,0x8a7a6a,.9);for(let i=-2;i<=2;i++)g.lineBetween(t.x+i*w*.18,t.y-16,t.x+i*w*.2+(i%2?14:-14),t.y+20);
    if(!t.resolved)g.lineStyle(4,0xffc764,.55+.35*Math.sin(m.time*14)).strokeEllipse(t.x,t.y,w+40,74);
    const old=this.threats.get(t.id);if(old)old.setVisible(false);continue;
   }
   let image=this.threats.get(t.id);const id=t.kind==='car'?'car_intact':t.kind==='wreck'?'car_wreck':t.kind==='post'?'post_intact':t.kind==='rubble'?'bricks':'stone',f=APOCALYPSE_ART.frames[id];
   if(!image){image=this.threatPool.pop()??world.scene.add.image(0,0,'apoc_'+id);if(!image.parentContainer)this.field.add(image);this.threats.set(t.id,image);}
   image.setTexture('apoc_'+(t.resolved&&t.kind==='car'?'car_wreck':t.resolved&&t.kind==='post'?'post_wreck':id));
   if(t.kind==='wreck'){image.setTexture('apoc_car_wreck').setPosition(t.x,t.y).setOrigin(.5,1).setScale(400/f.w).setDepth(1150+t.y*.01).setAngle(0).setVisible(true).setTint(0xffb080);
    this.warnings.fillStyle(0xff6a1a,.35+.2*Math.sin(m.time*17+t.id)).fillEllipse(t.x,t.y-90,300,150).fillStyle(0xffd27a,.45).fillEllipse(t.x+Math.sin(m.time*11+t.id)*20,t.y-120,120,90);continue;}
   image.clearTint();
   image.setPosition(t.x,t.y-t.z).setOrigin(.5,1).setScale(t.kind==='post'?450/f.h:(t.kind==='car'?440:180)/f.w).setDepth(1200).setAngle(t.kind==='car'?(t.age<t.warning?0:(t.age-t.warning)*100):t.kind==='post'?70:0).setVisible((t.age>=t.warning||t.kind==='car'||t.kind==='post')&&t.kind!=='wave'&&t.kind!=='counter');
   if(t.age<t.warning||t.kind==='wave'||t.kind==='counter')this.warnings.lineStyle(5,t.age<t.warning?0xffc764:0xff7c34,.85).strokeEllipse(t.x,t.y,t.radius*2,70);
  }
  if(m.boss.action!=='RUN'&&!m.threats.length)this.warnings.lineStyle(5,0xffbc6c,.85).strokeEllipse(vx,m.boss.targetY,440,85);
  for(const b of m.bikes)if(b.state==='ENTER'||b.type==='gunner'&&b.shotIn<.7&&b.state!=='CRASH'){
   this.warnings.lineStyle(4,b.type==='gunner'?0xffa964:0xffdf87,.9).strokeEllipse(Math.max(80,Math.min(1850,b.x)),b.y,150,74);
  }
  this.health.clear().fillStyle(0x090d16,.9).fillRoundedRect(36,178,382,72,9).fillStyle(0x45546b,1).fillRect(54,214,346,17).fillStyle(v.hp>60?0x6fe0cf:0xff6754,1).fillRect(54,214,346*v.hp/v.maxHp,17);
  this.hpText.setText(this.status);
  const powerName=(PURSUIT_POWERS[player.charId as keyof typeof PURSUIT_POWERS]??PURSUIT_POWERS.KIBA).name;
  this.hints.setText(m.state==='BOARDING'?(this.motorcycle?'¡HÉRCULES HUYE! · SUBE A LA MOTO':'¡HÉRCULES HUYE! · SUBE A LA CAMIONETA'):m.state==='FAILED'?(m.failureReason==='hero'?'PROTAGONISTA CAÍDO':'VEHÍCULO DESTRUIDO'):m.state==='VICTORY'?(m.victoryTime<1.65?'ÚLTIMO IMPACTO':'HÉRCULES HA CAÍDO'):m.section+' · J: '+powerName+' · L: carga · K: salto · Shift: esquiva');
  this.health.lineStyle(1,0xa2b7ce,.8).strokeRect(54,214,346,17);
  this.debugText.setVisible(bus.debug);
  if(bus.debug){
   this.debugText.setText(`${m.state} · ${m.section}\nVelocidad ${Math.round(m.speed)} · recorrido ${Math.round(m.distance)} · distancia jefe ${Math.round(m.boss.x-v.x)}\n${m.boss.action} ${m.boss.actionTime.toFixed(2)}s · motos ${m.bikes.length} · proyectiles ${m.shots.length} · obstáculos ${m.threats.length}\nVehículo ${Math.ceil(v.hp)}/${v.maxHp} · cubierta local ${m.hero.x.toFixed(1)} · salto ${m.hero.z.toFixed(1)}`);
   this.warnings.lineStyle(2,0x6fffe3,.85).strokeRect(vx-205,vy-240,410,240).strokeEllipse(vx,vy,410,120);
   this.warnings.lineStyle(2,0xff806f,.85).strokeRect(bx-150,by-bz-880,300,880);
   for(const b of m.bikes)this.warnings.strokeEllipse(b.x,b.y,210,126);
   for(const s of m.shots)this.warnings.strokeEllipse(s.x,s.y-s.z,35,35);
   const f=PURSUIT_ART.frames.kiba_shoot,hand=f.hand!;
   if(player.charId==='KIBA')this.warnings.lineStyle(3,0x74cfff,1).strokeEllipse(vx-55+m.hero.x+(hand.x-f.px)*f.scale,vy-140-m.hero.z-(f.py-hand.y)*f.scale,22,22);
  }
  this.field.sort('depth');this.root.sort('depth');
 }
 get status():string {return (this.motorcycle?'MOTO ':'VEHÍCULO ')+Math.ceil(this.model.vehicle.hp)+'/'+this.model.vehicle.maxHp;}
 destroy():void {this.root.destroy(true);this.bikes.clear();this.shots.clear();this.threats.clear();this.bikePool=[];this.shotPool=[];this.threatPool=[];this.fx=[];this.pieces=[];this.structures=[];this.host.player.rig.setVisible(true);this.host.player.shadow.setVisible(true);}
}
