import type Phaser from 'phaser';
import type {Particles} from '../../core/Particles';
import type {ImpactMaterial} from './types';
type Mark={x:number;y:number;age:number;color:number;energy:boolean};
const COLORS:Partial<Record<ImpactMaterial,number>>={wood:0x8d6346,metal:0x8b969f,stone:0x73717d,armor:0x89919a,shield:0x809aaf};
/** Reuses the global particle pool; one bounded data ring holds session scars. */
export class DebrisSystem {
 readonly marks:Mark[]=[];private budget=0;private clock=0;
 constructor(private parts:Particles,private cap=32){}
 burst(x:number,y:number,material:ImpactMaterial,power=1,tint?:number):void {
  const count=Math.min(8,Math.ceil(power*4),Math.max(0,16-this.budget));this.budget+=count;
  for(let i=0;i<count;i++)this.parts.emit({tex:material==='wood'?'fx_px':material==='metal'?'micro_shard':'micro_chip',x,y,vx:(Math.random()-.5)*220*power,vy:-80-Math.random()*170,grav:700,drag:.6,ms:650+Math.random()*300,w:material==='wood'?10:5,h:material==='wood'?3:5,s0:1,s1:.7,a0:material==='metal'?.55:.8,a1:0,spin:(Math.random()-.5)*8,tint:tint??COLORS[material]??0x66606a,depth:y+1,category:'debris',priority:'NORMAL'});
 }
 scar(x:number,y:number,color=0x17151f,energy=false):void {
  if(this.marks.some(m=>Math.hypot(m.x-x,(m.y-y)*2)<65&&m.age<1000))return;
  if(this.marks.length>=this.cap)this.marks.shift();this.marks.push({x,y,age:0,color,energy});
 }
 update(dt:number):void {this.clock+=dt;if(this.clock>=200){this.clock%=200;this.budget=0;}for(const m of this.marks)m.age+=dt;while(this.marks[0]?.age>120000)this.marks.shift();}
 draw(g:Phaser.GameObjects.Graphics,scroll:number):void {
  g.clear();for(const m of this.marks){if(m.x<scroll-150||m.x>scroll+2070)continue;const alpha=.4*Math.min(1,(120000-m.age)/5000);
   g.lineStyle(m.energy?2:3,m.color,alpha);g.lineBetween(m.x-45,m.y+3,m.x-12,m.y-4).lineBetween(m.x-12,m.y-4,m.x+5,m.y+7).lineBetween(m.x+5,m.y+7,m.x+44,m.y-3);if(m.energy)g.strokeEllipse(m.x,m.y,100,20);
  }
 }
 clear():void {this.marks.length=0;this.budget=0;}
}
