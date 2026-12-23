import type Phaser from 'phaser';
import type {EnvMeta} from '../envConfig';
import {ASH_STREET_LAMP,envKey} from '../envConfig';
import {NATIVE_ENV,nativeKey} from './catalog';
import {ENVIRONMENT_DIMENSIONS} from './dimensions';
import {APOCALYPSE_ART} from '../../apocalypse/art';
export interface CarSkinTarget {family:string;state:string;img:Phaser.GameObjects.Image;glow?:Phaser.GameObjects.Image|null;x:number;y:number;}
export const CAR_SKINS:Record<string,string>={intact:'car_red',damage1:'car_damage1',damage2:'car_damage2',critical:'car_critical',destroyed:'car_destroyed'};
/** Visual skin of the actual destructible. HP, hitboxes, blockers, score and loot remain its controller's. */
export class NativePropSkin {
 private sx:number;private sy:number;private scale:number;private applied=false;
 constructor(readonly target:CarSkinTarget,private meta:EnvMeta,private variant=0){
  this.sx=target.img.scaleX;this.sy=target.img.scaleY;const f=this.frame(this.ids[0]);
  const widths:Record<string,number>={car:ENVIRONMENT_DIMENSIONS.car.width,crate_wood:130,crate_ind:170,drum:100,panel:130,pipe_leak:100,machine:380,sign:120,barricade:270};
  this.scale=target.family==='streetlamp'?560/(f.h-24):target.family==='pipe_leak'?260/(f.h-28):(widths[target.family]??target.img.displayWidth)/(f.w-28);
 }
 get ids():string[]{
  const family=this.target.family;
  if(family==='streetlamp')return ['post_intact','post_intact','post_intact','post_intact','post_wreck'];
  if(family==='car')return this.variant%2?['car_blue','car_blue','car_blue','blue_wreck','blue_wreck']:['car_red','car_damage1','car_damage2','car_critical','car_destroyed'];
  if(family==='crate_wood'||family==='crate_ind')return ['intact','damage1','damage2','critical','destroyed'].map(s=>family+'_'+s);
  const base:Record<string,string>={drum:'barrel',panel:'control_panel',pipe_leak:'pipe_v',machine:'generator',sign:'road_sign',barricade:'barricade'};
  const key=base[family];return key?[key,key,key,key,family==='barricade'?'crate_wood_fragment':'crate_ind_fragment']:[];
 }
 get id(){return this.ids[['intact','damage1','damage2','critical','destroyed'].indexOf(this.target.state)];}
 get key(){return this.target.family==='streetlamp'?'apoc_'+this.id:nativeKey(this.id);}
 private frame(id:string){return this.target.family==='streetlamp'?APOCALYPSE_ART.frames[id]:NATIVE_ENV.frames[id];}
 static supports(family:string):boolean {return ['streetlamp','car','crate_wood','crate_ind','drum','panel','pipe_leak','machine','sign','barricade'].includes(family);}
 apply():void {
  const f=this.frame(this.id),o=this.target.img;if(!f)return;
  if(o.texture.key!==this.key)o.setTexture(this.key);
  o.setOrigin(this.sx<0?1-f.px/f.w:f.px/f.w,f.py/f.h).setScale(Math.sign(this.sx)*this.scale,this.scale).setVisible(true);this.applied=true;
  if(this.target.family==='streetlamp'&&this.target.glow?.visible){
   const glow=this.target.glow;
   glow.setPosition(this.target.x+(this.sx<0?-1:1)*87,this.target.y-426);
   if(this.target.x===ASH_STREET_LAMP.x)glow.setDisplaySize(155,142).setAlpha(Math.min(glow.alpha,.46));
  }
 }
 restore(showLegacy=false):void {
  if(!this.applied||!this.target.img.scene)return;const key='prop_'+this.target.family+'_'+this.target.state,m=this.meta[key];if(!m)return;
  const ox=(m.px??0)/m.w;this.target.img.setTexture(m.textureKey??envKey(key)).setOrigin(this.sx<0?1-ox:ox,(m.py??0)/m.h).setScale(this.sx,this.sy).setVisible(showLegacy);this.applied=false;
 }
}
