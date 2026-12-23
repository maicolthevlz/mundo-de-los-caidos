import type Phaser from 'phaser';
import {GAME_W} from '../config/gameConfig';
import {quality} from '../config/quality';
import type {Effects} from '../core/Effects';
import type {WorldEvent} from './living/types';
import {STORM_ASSETS,STORM_CLOUDS,STORM_GROUND,STORM_OBJECTS,stormProgress,type StormObject} from '../data/level2Scenery';
import {stormObjectAssets} from './StormAssetPlan';
import type {StormAssetStreamer} from './StormAssetStreamer';
import {STORM_FLOOR,stormFloorCells,type StormFloorBand} from './StormFloorLayout';

type Piece={def:StormObject;image:Phaser.GameObjects.Image;shadow?:Phaser.GameObjects.Image;attachment?:Phaser.GameObjects.Image;width:number};
type GroundDef=StormFloorBand;
/** Painted Level 2 composition. Weather, wind and world events remain owned by
 * StageBackdrop/Atmosphere/WorldReactionSystem; this only presents their art. */
export class StormScenery {
 private pieces:Piece[]=[];
 private clouds:{def:typeof STORM_CLOUDS[number];image:Phaser.GameObjects.Image;distance:number}[]=[];
 private grounds:{def:GroundDef;images:Phaser.GameObjects.Image[]}[]=[];
 private groundDefs:GroundDef[]=[];private treeBroken=false;
 private sky:Phaser.GameObjects.Image;
 private time=0;private snowAt=0;private boost=0;private flash=0;private doorOpened=false;
 private eventObjects:Phaser.GameObjects.GameObject[]=[];
 readonly events:string[]=[];
 constructor(private scene:Phaser.Scene,private effects:Effects,private streaming?:StormAssetStreamer){
  this.sky=scene.add.image(GAME_W/2,790,STORM_ASSETS.sky.key).setOrigin(.5,1).setScale(.82).setScrollFactor(0).setDepth(-119.5);
  STORM_GROUND.forEach((d,i)=>{
   const transition=i?360:0,start=d.x0+transition/2,end=d.x1+180;
   const add=(x:number,w:number,a:number)=>this.groundDefs.push({id:i+':'+x,asset:d.asset,x,width:w,alpha:a,index:i});
   add(start,end-start,1);
   // Adjacent native materials blend in world space, rather than changing
   // the entire screen's ground when its centre crosses a sector boundary.
   if(transition)for(let n=0;n<12;n++)add(d.x0-transition/2+n*30,30,(n+.5)/12);
  });
  this.syncResources();
  for(const def of STORM_CLOUDS){
   const m=STORM_ASSETS[def.asset],scale=def.width/m.w;
   const image=scene.add.image(0,def.y,m.key).setOrigin(.5,1).setScale(scale).setScrollFactor(0).setDepth(def.depth).setAlpha(def.alpha);
   this.clouds.push({def,image,distance:0});
  }
 }
 private syncResources():void {
  const builtGrounds=new Set(this.grounds.map(g=>g.def.id));
  for(const def of this.groundDefs){
   if(builtGrounds.has(def.id)||this.streaming&&(!this.streaming.has(def.asset)||!this.streaming.retains([def.asset])))continue;
   const m=STORM_ASSETS[def.asset];if(!m)throw Error('Missing storm floor '+def.asset);
   const images=stormFloorCells(def).map(cell=>this.scene.add.image(cell.x,cell.y,m.key).setOrigin(0).setScale(STORM_FLOOR.scaleX,STORM_FLOOR.scaleY).setCrop(...cell.crop).setDepth(-6+def.index*.002).setAlpha(def.alpha));
   this.grounds.push({def,images});
  }
  const built=new Set(this.pieces.map(p=>p.def.id));
  for(const def of STORM_OBJECTS){
   const ids=stormObjectAssets(def);
   if(built.has(def.id)||this.streaming&&(!this.streaming.available(ids)||!this.streaming.retains(ids)))continue;
   const m=STORM_ASSETS[def.id==='b-tree'&&this.treeBroken?'pine_broken':def.asset];if(!m)throw Error('Missing storm module '+def.asset);
   const scale=def.height?def.height/m.h:def.width!/m.w;
   const offset=this.doorOpened?(def.id==='e-door-left'?-175:def.id==='e-door-right'?175:0):0;
   const image=this.scene.add.image(def.x+offset,def.y,m.key).setOrigin(.5,def.originY??(m.py??m.h)/m.h).setScale(scale).setFlipX(!!def.flip).setScrollFactor(def.f,1).setDepth(def.depth).setAlpha(def.alpha??1);
   const shadow=def.shadow?this.scene.add.image(def.x,def.y,'shadow').setDisplaySize(def.shadow,Math.max(12,def.shadow*.11)).setDepth(def.depth-.001).setAlpha(.22).setScrollFactor(def.f,1):undefined;
   let attachment:Phaser.GameObjects.Image|undefined;
   if(def.attachment){const a=def.attachment,frame=STORM_ASSETS[a.asset];
    if(!frame)throw Error('Missing storm attachment '+a.asset);
    attachment=this.scene.add.image(def.x+a.x,def.y+a.y,frame.key).setOrigin(a.originX??.5,a.originY??1).setScale(a.width/frame.w).setScrollFactor(def.f,1).setDepth(def.depth+.002);
   }
   this.pieces.push({def,image,shadow,attachment,width:m.w*scale});
  }
  this.streaming?.releaseUnused(ids=>{
   this.pieces=this.pieces.filter(p=>{if(!stormObjectAssets(p.def).some(id=>ids.has(id)))return true;this.detach(p);return false;});
   this.grounds=this.grounds.filter(g=>{if(!ids.has(g.def.asset))return true;g.images.forEach(image=>image.destroy());return false;});
  });
 }
 private detach(p:Piece):void {this.scene.tweens.killTweensOf?.([p.image,...(p.attachment?[p.attachment]:[])]);p.image.destroy();p.shadow?.destroy();p.attachment?.destroy();}
 update(scroll:number,dtMs:number,wind:number):void {
  this.streaming?.update(scroll);this.syncResources();
  const dt=Math.min(50,Math.max(0,dtMs))/1000;this.time+=dtMs;
  this.boost=Math.max(0,this.boost-dt*.16);this.flash=Math.max(0,this.flash-dt*3);
  const intensity=Math.min(1.25,stormProgress(scroll+GAME_W/2)+this.boost);
  this.sky.setTint(this.flash>.1?0xe0ecff:0xc6d2e8);
  for(const p of this.pieces){
   const {def,image,width}=p,sx=image.x-scroll*def.f;
   const visible=sx+width/2>-240&&sx-width/2<GAME_W+240;
   image.setVisible(visible);p.shadow?.setVisible(visible);p.attachment?.setVisible(visible);if(!visible)continue;
   const sample=this.effects.parts.environmentSampler?.(scroll+sx,def.y);
   const light=Math.max(this.flash,sample?.electricLight??0);
   image.setTint(light>.1?0xe6f1ff:def.f<.3?0xa8b6ce:def.f<.8?0xbdc7dc:0xffffff);
   if(def.motion==='chain')image.setRotation(Math.sin(this.time/1900+def.x)*.018*(.3+intensity));
   if(p.attachment&&def.attachment){const a=def.attachment;
    const frame=a.frames[Math.floor(this.time*.001*a.fps+def.x*.01)%a.frames.length];
    p.attachment.setTexture(STORM_ASSETS[frame].key);
    if(def.motion==='banner')p.attachment.setRotation(Math.sin(this.time/630+def.x)*.012*(1+intensity));
   }
   if(def.motion==='fire'&&quality.q.lights&&Math.floor(this.time/90)!==Math.floor((this.time-dtMs)/90))
    this.effects.tintGlow(def.x,def.y-(def.height??230)*.95,210,0xffb36a,130,.10+.025*Math.sin(this.time/110),def.depth+.1);
  }
  const period=GAME_W+5600,margin=2800;
  for(const c of this.clouds){
   const {def,image}=c;
   c.distance+=def.speed*dt*(.55+intensity*.55+Math.min(1,Math.abs(wind)/300)*.4);
   const x=((def.x-scroll*def.f+c.distance)%period+period)%period-margin;
   image.setPosition(x,def.y+Math.sin(this.time/12000+def.x)*5).setAlpha(def.alpha*(.70+intensity*.30)).setTint(this.flash>.1?0xe9efff:0xffffff);
  }
 }
 react(ev:WorldEvent):void {
  if(ev.kind==='BOSS_PHASE'&&(ev.sourceId==='thor'||(ev.source as unknown as {def?:{id:string}})?.def?.id==='thor')){this.boost=.35;this.flash=.3;}
  if(ev.element==='ELECTRIC'||ev.kind==='PLAYER_ELECTRIC_IMPACT')this.flash=Math.max(this.flash,.13);
  const strong=['HEAVY_LANDING','DIVINE_LANDING','HEAVY_IMPACT','GROUND_IMPACT','ULTIMATE_IMPACT','TRANSFORMATION_COMPLETE','BOSS_PHASE'].includes(ev.kind);
  if(!strong||this.time<this.snowAt||ev.contact==='BODY')return;
  const ground=STORM_GROUND.find(g=>ev.x>=g.x0&&ev.x<g.x1);if(!ground||ground.snow<.25)return;
  this.snowAt=this.time+180;
  for(let i=0,n=quality.n(10,'ambient');i<n;i++)this.effects.parts.emit({tex:'fx_flake',x:ev.x+(i-n/2)*14,y:ev.y-8,vx:(i-n/2)*24,vy:-65-(i%3)*35,grav:170,ms:650+i%4*80,s0:.045,s1:.02,a0:.6,a1:0,tint:0xdce5f2,depth:ev.y+2,windK:.9});
 }
 lightning(power:number):void {this.flash=Math.min(.65,power*.27);}
 /** Existing sector timeline calls the same presentation hooks as before. */
 event(name:string,args:Record<string,unknown>):boolean {
  if(!['doors','branchFall','treeStruck','wallStrike','monoliths','thorStorm','stormUp'].includes(name))return false;
  this.events.push(name);if(this.events.length>16)this.events.shift();
  if(name==='stormUp'||name==='thorStorm'){this.boost=name==='thorStorm'?.5:.2;return false;}
  if(name==='monoliths')return false;
  if(name==='doors'){
   if(this.doorOpened)return true;this.doorOpened=true;
   for(const [id,direction] of [['e-door-left',-1],['e-door-right',1]] as const){
    const piece=this.pieces.find(p=>p.def.id===id);if(piece)this.scene.tweens.add({targets:piece.image,x:piece.def.x+direction*175,duration:1800,ease:'Sine.easeInOut'});
   }
   this.effects.tintGlow(15540,540,520,0x98caff,1800,.35,-22.3);
   return true;
  }
  if(name==='branchFall'){
   const m=STORM_ASSETS.fallen_trunk,x=this.scene.cameras.main.scrollX+Number(args.sx??1100);
   const image=this.scene.add.image(x,80,m.key).setOrigin(.5,1).setScale(280/m.w).setDepth(-21);
   this.eventObjects.push(image);
   this.scene.tweens.add({targets:image,rotation:.18,y:770,duration:1100,ease:'Quad.easeIn',onComplete:()=>{this.effects.dust(x,770,7,130);}});
   return true;
  }
  if(name==='treeStruck'){
   this.treeBroken=true;
   const piece=this.pieces.find(p=>p.def.id==='b-tree');if(piece){
    this.flash=.65;const m=STORM_ASSETS.pine_broken;
    piece.image.setTexture(m.key).setScale((piece.def.height??740)/m.h);piece.width=m.w*piece.image.scaleX;
    this.effects.dust(piece.def.x,760,8,180);
   }
   return false; // Keep the existing thunder and sparks at this event.
  }
  return false;
 }
 get debug(){return {objects:this.pieces.length,visible:this.pieces.filter(p=>p.image.visible).length,attachments:this.pieces.filter(p=>p.attachment).length,clouds:this.clouds.length,groundPieces:this.grounds.length,events:[...this.events],streaming:this.streaming?.debug};}
 destroy():void {this.sky.destroy();for(const p of this.pieces)this.detach(p);for(const c of this.clouds)c.image.destroy();for(const g of this.grounds)g.images.forEach(image=>image.destroy());for(const o of this.eventObjects)if(o.active)o.destroy();this.pieces=[];this.clouds=[];this.grounds=[];this.groundDefs=[];this.eventObjects=[];}
}
