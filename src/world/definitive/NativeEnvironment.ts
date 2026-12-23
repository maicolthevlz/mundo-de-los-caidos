import type Phaser from 'phaser';
import {GAME_W} from '../../config/gameConfig';
import type {WorldEvent} from '../living/types';
import {NATIVE_ENV,NATIVE_ALIASES,PINNED_NATIVE,facadeIds,nativeKey,nativeUrl} from './catalog';
import {NATIVE_LAYOUT,type NativePlacement} from './layout';
import {FactoryArm,ARM_POSITION} from './FactoryArm';
import {NativePropSkin,type CarSkinTarget} from './NativePropSkin';
import type {EnvMeta} from '../envConfig';
import {FacadeCollapse,cityTransformationTime,type CityTransformation,type FacadeImpact} from './FacadeCollapse';
import {HERCULES_ARENA} from '../../apocalypse/HerculesSetpiece';

type Visual=Phaser.GameObjects.Image|Phaser.GameObjects.TileSprite;
interface Binding {object:Visual;source:string;id:string;x:number;y:number;city:boolean;sx:number;sy:number;ox:number;oy:number;w:number;h:number;frameH:number;tx:number;ty:number;axis:'width'|'height';isTile:boolean;native:boolean;visible:boolean;}
interface Addition {def:NativePlacement;object:Phaser.GameObjects.Image;damage:number;kick:number;stateId:string;belt?:Phaser.GameObjects.TileSprite;shadow?:Phaser.GameObjects.Image;}
const carWreck:Record<string,string>={car_red:'red_wreck',car_blue:'blue_wreck',van:'van_wreck',city_pickup:'pickup_wreck',motorcycle_red:'motorcycle_red_wreck',motorcycle_black:'motorcycle_black_wreck'};

/** Level-1-only bridge. Reuses original object pointers, animations, lights, hazards and colliders. */
export class NativeEnvironment {
 private bindings:Binding[]=[];private additions=new Map<number,Addition>();
 private pending=new Set<string>();private used=new Map<string,number>();private errors=new Map<string,number>();
 private time=0;private closed=false;private selected=new Set<string>();private scanAt=0;private scroll=0;
 private damage=new Map<number,number>();private motionTime=0;
 private arm:FactoryArm|null=null;private skins=new Map<CarSkinTarget,NativePropSkin>();private requests=new Map<string,number>();
 private cityState:CityTransformation|null=null;private facades=new Map<Binding,FacadeCollapse>();
 private loaded=()=>{for(const id of this.pending)if(this.scene.textures.exists(nativeKey(id)))this.pending.delete(id);this.scanAt=0;};
 private failed=(file:{key?:string})=>{const id=file.key?.replace(/^l1de_/,'');if(id){this.pending.delete(id);this.errors.set(id,this.time+3);}};
 constructor(private scene:Phaser.Scene,private machinesOn:()=>boolean,private physicalProps:()=>readonly CarSkinTarget[]=()=>[],private propMeta?:EnvMeta,private facadeImpact:(e:FacadeImpact)=>void=()=>{}){
  if(!NATIVE_ENV.complete)return;
  let intact=0,ruined=0;const facades=facadeIds();
  for(const object of [...scene.children.list] as Visual[]){
   if(!['Image','TileSprite'].includes(object.type)||!object.texture)continue;
   // TileSprite.texture is its internal canvas; the art is in displayTexture.
   const tile=object.type==='TileSprite',o=object as Phaser.GameObjects.TileSprite&{displayTexture:Phaser.Textures.Texture};
   const source=tile?o.displayTexture.key:object.texture.key,rule=NATIVE_ALIASES[source];let id=rule?.id;let city=false;
   if(source.startsWith('env_bld_')||source.startsWith('TEMP_tower_')){
    const projected=object.x-HERCULES_ARENA.start*object.scrollFactorX;
    city=object.x/Math.max(.1,object.scrollFactorX)>18000&&projected+object.displayWidth*(1-object.originX)>-250;
    const ruin=!city&&(source.includes('partial_collapse')||object.x/Math.max(.1,object.scrollFactorX)>16000);
    const index=ruin?ruined++:intact++;id=facades[index%facades.length]?.replace('_facade',ruin?'_ruin':'_facade');
   }
   if(!id||!NATIVE_ENV.frames[id])continue;
   const frameH=(scene.textures.get(source).getSourceImage() as HTMLImageElement).height;
   this.bindings.push({object,source,id,x:object.x,y:object.y,city,sx:object.scaleX,sy:object.scaleY,ox:object.originX,oy:object.originY,w:object.width,h:object.height,frameH,tx:tile?o.tileScaleX:1,ty:tile?o.tileScaleY:1,axis:rule?.axis??(source.startsWith('TEMP_tower_')?'height':'width'),isTile:tile,native:false,visible:object.visible});
   object.setVisible(false);
  }
  scene.load.on('complete',this.loaded);scene.load.on('loaderror',this.failed);
 }
 private projected(b:Binding,scroll:number):boolean {
  const x=b.object.x-scroll*b.object.scrollFactorX,w=Math.abs(b.w*b.sx);
  return x+w> -1600&&x-w<GAME_W+1600;
 }
 private request(id:string):void {
  const key=nativeKey(id);if(this.scene.textures.exists(key)){this.pending.delete(id);return;}
  if(this.pending.has(id)||(this.errors.get(id)??0)>this.time)return;
  const f=NATIVE_ENV.frames[id];if(!f)return;this.pending.add(id);this.requests.set(id,(this.requests.get(id)??0)+1);this.scene.load.image(key,nativeUrl(f.file));
 }
 private apply(b:Binding):void {
  if(b.native)return;const f=NATIVE_ENV.frames[b.id],o=b.object;
  o.setTexture(nativeKey(b.id));
  if(b.isTile){
   // Uniform pixels: tiled tubes/rails retain their cross-section instead of being stretched.
   const s=b.id==='pipe_v_tile'?b.w/f.w:(b.frameH*b.ty)/f.h;(o as Phaser.GameObjects.TileSprite).setTileScale(s,s);
  }else{
   if(b.city){const scale=Math.abs(b.w*b.sx)/(f.w-28);o.setPosition(b.x+(.5-b.ox)*b.w*b.sx,b.y+(1-b.oy)*b.h*b.sy).setOrigin(f.px/f.w,f.py/f.h).setScale(Math.sign(b.sx)*scale,scale).setVisible(b.visible);b.native=true;return;}
   const floorWidth=b.id==='floor_grate'?210:b.id==='brick_debris'?160:0;
   const k=b.id==='fan_housing'?(b.w-20)/330:b.axis==='height'?b.h/f.h:b.w/f.w;
   const uniform=b.axis==='height'?Math.abs(b.h*b.sy)/f.h:null;
   if(floorWidth){const s=floorWidth*Math.abs(b.sx)/(f.w-28);o.setScale(Math.sign(b.sx)*s,s);}
   else o.setScale(uniform===null?b.sx*k:Math.sign(b.sx)*uniform,uniform===null?b.sy*k:uniform);
   const centered=['fan_rotor','fan_housing','gear','valve','gauge','monitor'].includes(b.id);
   o.setOrigin(centered||floorWidth?f.px/f.w:b.ox,b.id==='gauge_needle'||floorWidth?f.py/f.h:centered?f.py/f.h:b.oy===1?f.py/f.h:b.oy===0?14/f.h:b.oy);
  }
  o.setVisible(b.visible);b.native=true;
 }
 private restore(b:Binding):void {
  const facade=this.facades.get(b);if(facade){facade.destroy();this.facades.delete(b);}
  if(!b.native||!b.object.scene)return;b.object.setCrop();b.object.setPosition(b.x,b.y).setTexture(b.source).setScale(b.sx,b.sy).setOrigin(b.ox,b.oy).setVisible(false);
  if(b.isTile)(b.object as Phaser.GameObjects.TileSprite).setTileScale(b.tx,b.ty);b.native=false;
 }
 update(scroll:number,delta:number):void {
  if(this.closed||!NATIVE_ENV.complete)return;this.scroll=scroll;const dt=Math.max(0,Math.min(80,delta))/1000;this.time+=dt;if(this.machinesOn())this.motionTime+=dt;
  this.selected.clear();
  const armIds=['arm_base','arm_upper','arm_fore','arm_claw'];
  if(NATIVE_ENV.frames.arm_base&&ARM_POSITION.x>scroll-1600&&ARM_POSITION.x<scroll+GAME_W+1600){
   for(const id of armIds){this.selected.add(id);this.used.set(id,this.time);this.request(id);}
   if(armIds.every(id=>this.scene.textures.exists(nativeKey(id)))){this.arm??=new FactoryArm(this.scene);this.arm.update(delta,this.machinesOn());}
  }else if(this.arm){this.arm.destroy();this.arm=null;}
  if(this.propMeta&&NATIVE_ENV.frames.crate_wood_intact){let carIndex=0;for(const p of this.physicalProps()){
   const variant=p.family==='car'?carIndex++:0;if(!NativePropSkin.supports(p.family))continue;let skin=this.skins.get(p);
   if(p.x>scroll-1600&&p.x<scroll+GAME_W+1600){
    if(!skin){skin=new NativePropSkin(p,this.propMeta,variant);this.skins.set(p,skin);}
    if(p.family!=='streetlamp')for(const id of new Set(skin.ids)){this.selected.add(id);this.used.set(id,this.time);this.request(id);}
    if(this.scene.textures.exists(skin.key))skin.apply();else {skin.restore();p.img.setVisible(false);}
   }else if(skin)skin.restore();
  }}
  for(const b of this.bindings){if(!b.object.scene)continue;if(this.projected(b,scroll)){
   const ids=b.city?[b.id,b.id.replace('_facade','_ruin')]:[b.id];for(const id of ids){this.selected.add(id);this.used.set(id,this.time);this.request(id);}
   if(this.scene.textures.exists(nativeKey(b.id)))this.apply(b);
   if(b.city&&b.native&&ids.every(id=>this.scene.textures.exists(nativeKey(id)))){
    let facade=this.facades.get(b);const time=cityTransformationTime(this.cityState);
    if(!facade){const o=b.object as Phaser.GameObjects.Image,f=NATIVE_ENV.frames[b.id],scale=Math.abs(b.w*b.sx)/(f.w-28);facade=new FacadeCollapse(this.scene,o,b.id,{x:b.x+(.5-b.ox)*b.w*b.sx,y:b.y+(1-b.oy)*b.h*b.sy,scaleX:Math.sign(b.sx)*scale,scaleY:scale,depth:o.depth,scrollFactor:o.scrollFactorX,flipX:o.flipX,flipY:o.flipY,tint:o.tintTopLeft??0xffffff,alpha:o.alpha},this.bindings.indexOf(b),time,e=>{if(this.projectedInView(b,scroll))this.facadeImpact({...e,x:e.x+scroll*(1-b.object.scrollFactorX)});});this.facades.set(b,facade);}
    facade.update(time);
   }
  }else if(this.facades.has(b)){this.facades.get(b)!.destroy();this.facades.delete(b);}}
  for(let i=0;i<NATIVE_LAYOUT.length;i++){
   const d=NATIVE_LAYOUT[i],near=d.x+d.width>scroll-1400&&d.x-d.width<scroll+GAME_W+1400;
   if(!near){const old=this.additions.get(i);if(old){old.belt?.destroy();old.shadow?.destroy();old.object.destroy();this.additions.delete(i);}continue;}
   let a=this.additions.get(i);const damage=this.damage.get(i)??0,wanted=damage>=1?(carWreck[d.id]??d.id):d.id;
   this.selected.add(wanted);this.used.set(wanted,this.time);this.request(wanted);
   const f=NATIVE_ENV.frames[wanted];if(!f||!this.scene.textures.exists(nativeKey(wanted)))continue;
   if(!a){const object=this.scene.add.image(d.x,d.y,nativeKey(wanted)).setOrigin(f.px/f.w,d.axis==='top'?14/f.h:f.py/f.h).setScale(d.width/(f.w-28)).setDepth(d.depth??d.y);a={def:d,object,damage,kick:0,stateId:wanted};if(d.depth===undefined&&d.y>=740&&d.id!=='glass')a.shadow=this.scene.add.image(d.x,d.y,'shadow').setDisplaySize(d.width*.8,Math.min(65,d.width*.10)).setAlpha(.28).setDepth(d.y-.05);this.additions.set(i,a);}
   if(a.stateId!==wanted){a.object.setTexture(nativeKey(wanted)).setOrigin(f.px/f.w,f.py/f.h).setScale(d.width/(f.w-28));a.stateId=wanted;}
   a.object.setVisible(d.x+d.width>scroll-160&&d.x-d.width<scroll+GAME_W+160);
   a.shadow?.setVisible(a.object.visible);
   const active=this.machinesOn(),t=this.time;
   if(d.motion==='spin')a.object.setAngle(this.motionTime*145);
   if(d.motion==='belt'){
    const id='conveyor_belt_tile';this.selected.add(id);this.used.set(id,this.time);this.request(id);
    if(this.scene.textures.exists(nativeKey(id))){
     const base=NATIVE_ENV.frames.conveyor,s=d.width/(base.w-28),bw=base.w*.70*s,bh=base.h*.095*s;
     if(!a.belt)a.belt=this.scene.add.tileSprite(d.x,d.y+(base.h*.155-base.py)*s,bw,bh,nativeKey(id)).setTileScale(s,s).setDepth((d.depth??d.y)+.02);
     a.belt.setVisible(a.object.visible);a.belt.tilePositionX=this.motionTime*90/s;
    }
   }
   if(d.motion==='sway')a.object.setAngle(Math.sin(t*1.6+i)*2);
   if(d.motion==='vibrate'&&active)a.object.setPosition(d.x+Math.sin(t*39)*1.1,d.y+Math.sin(t*43)*.5);
   if(d.motion==='blink')a.object.setAlpha(active?(.88+.12*Math.sin(t*8)):.6);
   if(a.kick>.01){a.object.setPosition(d.x+Math.sin(t*65)*a.kick,d.y);a.kick*=Math.exp(-Math.max(0,delta)/180);}
  }
  if(this.pending.size&&!this.scene.load.isLoading())this.scene.load.start();
  if(this.time>=this.scanAt){
   this.scanAt=this.time+1;
   for(const [id,last] of this.used){if(this.selected.has(id)||PINNED_NATIVE.includes(id)||this.time-last<5)continue;
    for(const b of this.bindings)if(b.id===id)this.restore(b);
    if(this.scene.textures.exists(nativeKey(id)))this.scene.textures.remove(nativeKey(id));this.used.delete(id);
   }
  }
 }
 private projectedInView(b:Binding,scroll:number):boolean {const x=b.x-scroll*b.object.scrollFactorX,w=Math.abs(b.w*b.sx);return x+w>0&&x-w<GAME_W;}
 syncHercules(state:CityTransformation|null):void {this.cityState=state?{phase:state.phase,mode:state.mode,phaseTime:state.phaseTime}:null;}
 get citySnapshot(){return {time:cityTransformationTime(this.cityState),facades:[...this.facades.values()].map(f=>f.snapshot)};}
 react(ev:WorldEvent):void {
  if(!['GROUND_IMPACT','BOSS_PHASE','DIVINE_LANDING','ULTIMATE_START','PROP_DESTROYED'].includes(ev.kind))return;
  const radius=ev.radius??500;
  for(const [index,a] of this.additions)if(Math.abs(a.def.x-ev.x)<radius){a.kick=Math.min(6,(ev.power??1)*3);
   a.damage+=(ev.power??1)*.4;this.damage.set(index,a.damage);
  }
 }
 get stats():{bindings:number;upgraded:number;pending:number;nativeTextures:number;decodedBytes:number;extras:number}{
  const ids=Object.keys(NATIVE_ENV.frames).filter(id=>this.scene.textures.exists(nativeKey(id)));
  return {bindings:this.bindings.length,upgraded:this.bindings.filter(b=>b.native).length,pending:this.pending.size,nativeTextures:ids.length,decodedBytes:ids.reduce((n,id)=>n+NATIVE_ENV.frames[id].w*NATIVE_ENV.frames[id].h*4,0),extras:this.additions.size};
 }
 inventory(){
  const uses=new Map<string,number>(),visible=new Map<string,number>(),viewport=new Map<string,number>();for(const o of this.scene.children.list as Visual[]){if(!o.scene)continue;const key=o.type==='TileSprite'?(o as Phaser.GameObjects.TileSprite&{displayTexture?:Phaser.Textures.Texture}).displayTexture?.key:o.texture?.key;if(key?.startsWith('l1de_')){const id=key.slice(5);uses.set(id,(uses.get(id)??0)+1);if(o.visible&&o.alpha>0){visible.set(id,(visible.get(id)??0)+1);const x=o.x-this.scroll*o.scrollFactorX;if(x+o.displayWidth*(1-o.originX)>0&&x-o.displayWidth*o.originX<GAME_W&&o.y+o.displayHeight*(1-o.originY)>0&&o.y-o.displayHeight*o.originY<1080)viewport.set(id,(viewport.get(id)??0)+1);}}}
  return Object.entries(NATIVE_ENV.frames).map(([id,f])=>({id,file:f.file,registered:true,requested:this.requests.get(id)??0,loaded:this.scene.textures.exists(nativeKey(id)),consumers:uses.get(id)??0,visibleConsumers:visible.get(id)??0,viewportConsumers:viewport.get(id)??0,pending:this.pending.has(id),retryAt:this.errors.get(id)??null}));
 }
 destroy():void {
  this.closed=true;this.scene.load.off('complete',this.loaded);this.scene.load.off('loaderror',this.failed);
  this.arm?.destroy();this.arm=null;for(const s of this.skins.values())s.restore(true);this.skins.clear();
  for(const f of this.facades.values())f.destroy();this.facades.clear();
  for(const b of this.bindings)this.restore(b);for(const a of this.additions.values()){a.belt?.destroy();a.shadow?.destroy();a.object.destroy();}this.additions.clear();
  for(const id of Object.keys(NATIVE_ENV.frames))if(this.scene.textures.exists(nativeKey(id)))this.scene.textures.remove(nativeKey(id));this.bindings=[];this.pending.clear();this.used.clear();
 }
}
