import type Phaser from 'phaser';
import {BUILDING_SCALE,GROUND_SX,GROUND_SY,envKey,type EnvMeta} from '../world/envConfig';
/** Same native city modules as CalleDeCeniza. Wrapping uses overlapping silhouettes, never a panorama seam. */
export class MovingAshStreet {
 readonly root:Phaser.GameObjects.Container;
 private side:Phaser.GameObjects.TileSprite;
 private strips:{image:Phaser.GameObjects.Image;base:number;width:number;cycle:number}[]=[];
 private buildings:{image:Phaser.GameObjects.Image;base:number;width:number;cycle:number;speed:number}[]=[];
 private props:{image:Phaser.GameObjects.Image;base:number;speed:number}[]=[];
 readonly sources:string[]=[];
 constructor(scene:Phaser.Scene,meta:EnvMeta){
  this.root=scene.add.container(0,0);
  this.root.add(scene.add.image(-80,-80,'sky').setOrigin(0,0).setDisplaySize(2080,1320));
  for(const [ids,speed,scale,y] of [
   [['bld_partial_collapse_10','bld_brutalist_08','bld_artdeco_09'],.22,.46,700],
   [['bld_partial_collapse_10','bld_fireescape_apartments_07','bld_corner_market_06'],.7,BUILDING_SCALE,710]
  ] as [string[],number,number,number][]){
   let base=-160;const pending:typeof this.buildings=[];
   // Two complete sequences ensure at least one whole city strip beyond either edge.
   for(let i=0;i<6;i++){
    const id=ids[i%ids.length],m=meta[id],sc=scale/(m.t??1),width=m.w*sc;
    const im=scene.add.image(base,y,envKey(id)).setOrigin(0,1).setScale(sc);
    if(speed<.3)im.setTint(0x48455b).setAlpha(.82);
    this.root.add(im);this.sources.push(id);pending.push({image:im,base,width,cycle:0,speed});base+=width-30;
   }
   for(const b of pending)b.cycle=base+160;this.buildings.push(...pending);
  }
  this.side=scene.add.tileSprite(-100,690,2120,85,envKey('sidewalk_destroyed_patch')).setOrigin(0,0).setTileScale(.44,.242);this.root.add(this.side);this.sources.push('sidewalk_destroyed_patch');
  // Native curb is a transparent single strip, not a vertically repeatable texture.
  // Alternating road cards join identical mirrored edges; no WebGL TileSprite repeat seams.
  for(const [id,sx,sy,y] of [['asphalt_cracked_heavy',GROUND_SX,GROUND_SY,764],['curb_destroyed',748/meta.curb_destroyed.w,748/meta.curb_destroyed.w*.55,772]] as [string,number,number,number][]){
   const width=meta[id].w*sx;
   for(let i=0;i<4;i++){
    const im=scene.add.image(0,y,envKey(id)).setOrigin(i%2?1:0,id==='curb_destroyed'?1:0).setScale((i%2?-1:1)*(sx+1/meta[id].w),sy);
    this.root.add(im);this.strips.push({image:im,base:i*width,width,cycle:width*4});
   }
   this.sources.push(id);
  }
  for(let i=0;i<8;i++){
   const rubble=scene.add.image(i*390,785+(i%2)*210,'l1_rubble').setOrigin(.5,1).setScale(i%2?.5:.65);this.root.add(rubble);this.props.push({image:rubble,base:i*390,speed:1});
  }
  this.sources.push('l1_rubble');
  const markings=meta.overlay_road_mark_worn_01;
  if(markings){for(let i=0;i<8;i++){const im=scene.add.image(i*430,1040,envKey('overlay_road_mark_worn_01')).setScale(.45,.25).setAlpha(.45);this.root.add(im);this.props.push({image:im,base:i*430,speed:1});}this.sources.push('overlay_road_mark_worn_01');}
  for(let i=0;i<4;i++){
   const m=meta.fx_car_smoke_vfx,im=scene.add.image(i*820,730,envKey('fx_car_smoke_vfx')).setOrigin(.5,1).setScale(500/m.w).setAlpha(.38);
   this.root.add(im);this.props.push({image:im,base:i*820,speed:.5});
  }
  this.sources.push('fx_car_smoke_vfx');
 }
 update(distance:number):void {
  this.side.tilePositionX=distance/.44;
  for(const s of this.strips)s.image.x=((s.base-distance+s.width)%s.cycle+s.cycle)%s.cycle-s.width;
  for(const b of this.buildings){const x=((b.base-distance*b.speed+b.width+120)%b.cycle+b.cycle)%b.cycle-b.width-120;b.image.x=x;b.image.setVisible(x<2040&&x+b.width>-120);}
  for(const p of this.props)p.image.x=((p.base-distance*p.speed+200)%3120+3120)%3120-200;
 }
 destroy():void {this.root.destroy(true);}
}
