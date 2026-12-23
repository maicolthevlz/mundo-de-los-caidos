import type Phaser from 'phaser';
import type {WorldEvent,SurfaceZone} from './types';
import type {Effects} from '../../core/Effects';
import {SURFACE_ZONES} from './materials';
import {MASS_WEIGHT} from './ImpactResponseSystem';
export type ReactiveSurface='concrete'|'metal'|'wood'|'water'|'mud'|'ash'|'divineStone'|'infernalStone';
type Ripple={x:number;y:number;age:number;life:number;r:number;electric:boolean};
/** Bounded water ripples, no textures and no implicit new damage zones. */
export class WaterReactionSystem {
 readonly ripples:Ripple[]=[];
 constructor(private effects:Effects,private level:number,private zones:SurfaceZone[]=SURFACE_ZONES[level]??[]){}
 nearest(x:number,y:number,radius:number):{x:number;y:number}|null {
  let best:{x:number;y:number}|null=null,distance=Infinity;
  for(const z of this.zones){if(z.material!=='water')continue;const px=Math.max(z.x0+2,Math.min(z.x1-2,x)),py=Math.max(z.y0??770,Math.min(z.y1??1018,y));const d=Math.hypot(px-x,(py-y)*2);if(d<=radius&&d<distance){best={x:px,y:py};distance=d;}}
  return best;
 }
 impact(ev:WorldEvent):void {
  const radius=ev.kind==='FOOTSTEP'?1:Math.min(350,ev.radius??180),height=ev.contactHeight??0;
  if(height>=radius&&height>0)return;
  const near=this.nearest(ev.x,ev.y,Math.sqrt(Math.max(0,radius*radius-height*height)));if(!near)return;
  if(this.ripples.length>=12)this.ripples.shift();const mass=MASS_WEIGHT[ev.mass??'NORMAL'],electric=ev.element==='ELECTRIC';
  this.ripples.push({...near,age:0,life:electric?1000:650,r:ev.kind==='FOOTSTEP'?18*mass:35+25*(ev.power??1),electric});
  if(ev.kind==='FOOTSTEP'||ev.contact==='GROUND')for(let i=0;i<Math.min(5,Math.ceil(2*mass));i++)this.effects.parts.emit({tex:'fx_px',x:near.x,y:near.y,vx:(Math.random()-.5)*70*mass-(ev.direction??0)*25,vy:-45-Math.random()*50,grav:320,ms:300,w:2,h:4,tint:electric?0xb7eaff:0xadc9d6,a0:.5,a1:0,depth:near.y+1,priority:'NORMAL'});
 }
 update(dt:number):void {for(const r of this.ripples)r.age+=dt;while(this.ripples[0]?.age>=this.ripples[0]?.life)this.ripples.shift();}
 draw(g:Phaser.GameObjects.Graphics):void {for(const r of this.ripples){const p=r.age/r.life;if(p>=1)continue;g.lineStyle(1.5,r.electric?0x83cfff:0xa2bfd1,.4*(1-p));g.strokeEllipse(r.x,r.y,r.r*(.5+p*1.8)*2,r.r*(.5+p*1.8)*.55);if(r.electric&&p<.35)g.lineBetween(r.x-r.r*.5,r.y,r.x,r.y-4).lineBetween(r.x,r.y-4,r.x+r.r*.6,r.y+2);}}
 clear():void {this.ripples.length=0;}
}
