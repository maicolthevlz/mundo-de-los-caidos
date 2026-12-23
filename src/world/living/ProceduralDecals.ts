import Phaser from 'phaser';
import type {WorldEvent} from './types';
import type {ReactiveSurface} from './WaterReactionSystem';
export type CrackSegment={x0:number;y0:number;x1:number;y1:number;width:number};
export function crackPattern(seed:number,linear=false):CrackSegment[]{
 let s=seed+19;const rand=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};const lines:CrackSegment[]=[];
 const arms=linear?2:5+seed%3;
 for(let a=0;a<arms;a++){let x=128,y=64;const angle=linear?a*Math.PI:(a/arms)*Math.PI*2+rand()*.3,length=linear?100:60+rand()*40;
  for(let i=1;i<=4;i++){const nx=128+Math.cos(angle)*length*i/4+(rand()-.5)*10,ny=64+Math.sin(angle)*length*i/4*(linear?.18:.5)+(rand()-.5)*8;
   lines.push({x0:x,y0:y,x1:nx,y1:ny,width:Math.max(.7,3-i*.5)});
   if(i===2||i===3)lines.push({x0:nx,y0:ny,x1:nx+(rand()-.5)*32,y1:ny+(rand()-.5)*22,width:.8});x=nx;y=ny;
  }
 }return lines;
}
type Decal={base:Phaser.GameObjects.Image;glow:Phaser.GameObjects.Image;age:number;life:number;priority:number;x:number;y:number;electric:boolean;initialGlow:number};
/** Eight tiny cached textures, a bounded persistent image ring. No crack geometry rebuilt per frame. */
export class ProceduralDecals {
 private pool:Decal[]=[];created=0;
 constructor(private scene:Phaser.Scene,readonly cap:number){this.makeTextures();}
 private makeTextures():void {
  const sc=this.scene;
  for(const key of ['micro_chip','micro_shard'])if(!sc.textures.exists(key)){
   const g=sc.add.graphics();g.fillStyle(0xffffff,key==='micro_shard'?.65:1);
   if(key==='micro_shard')g.fillTriangle(2,2,14,5,6,14);else g.fillPoints([{x:2,y:5},{x:8,y:2},{x:14,y:7},{x:10,y:14},{x:3,y:12}],true);
   g.generateTexture(key,16,16);g.destroy();
  }
  for(let i=0;i<8;i++){const key='micro_crack_'+i;if(sc.textures.exists(key))continue;const g=sc.add.graphics();
   for(const l of crackPattern(i,i===7))g.lineStyle(l.width,0xffffff,1).lineBetween(l.x0,l.y0,l.x1,l.y1);
   g.generateTexture(key,256,128);g.destroy();
  }
  if(!sc.textures.exists('micro_foot')){const g=sc.add.graphics();g.fillStyle(0xffffff,.8).fillRoundedRect(9,3,13,22,5);g.fillEllipse(15,27,11,7);g.generateTexture('micro_foot',32,32);g.destroy();}
 }
 add(ev:WorldEvent,surface:ReactiveSurface,kind:'crack'|'foot'|'burn'|'cut'='crack'):void {
  const priority=kind==='foot'?0:ev.force==='DIVINE'?3:2;
  let d=this.pool.find(m=>m.age>=m.life);
  if(!d&&this.pool.length<this.cap){d={base:this.scene.add.image(0,0,'shadow'),glow:this.scene.add.image(0,0,'shadow'),age:0,life:0,priority:0,x:0,y:0,electric:false,initialGlow:0};this.pool.push(d);this.created++;}
  if(!d){d=[...this.pool].filter(m=>m.priority<=priority).sort((a,b)=>a.priority-b.priority||b.age-a.age)[0];if(!d)return;}
  const power=ev.power??.8,mass=ev.mass==='GIANT'?1.45:ev.mass==='HEAVY'?1.12:1;
  const w=kind==='foot'?12*mass:kind==='burn'?120*power:Math.min(360,100+power*110)*mass;
  const h=kind==='foot'?20*mass:kind==='burn'?w*.22:ev.contact==='WALL'?w*.65:w*.5;
  const key=kind==='foot'?'micro_foot':kind==='burn'?'shadow':'micro_crack_'+(kind==='cut'?7:Math.abs(Math.round(ev.x+ev.y))%7);
  const authoredKey=`g_b3_decal_${kind}`;
  const authored=ev.contact!=='WALL'&&(kind!=='crack'||power>=1)&&this.scene.textures.exists(authoredKey);
  const y=ev.y-(ev.contactHeight??0),electric=ev.element==='ELECTRIC'||surface==='divineStone'||surface==='infernalStone';
  Object.assign(d,{age:0,life:kind==='foot'?14000:120000,priority,x:ev.x,y,electric,initialGlow:electric?.55:0});
  d.base.setTexture(authored?authoredKey:key).setPosition(ev.x,y).setDisplaySize(w,h).setAngle(kind==='foot'?(ev.direction??1)*12:kind==='cut'?(ev.direction??1)*5:0).setTint(authored?0xffffff:kind==='foot'?0x4a4142:kind==='burn'?0x100d16:0x211c25).setAlpha(kind==='foot'?.23:.6).setDepth(ev.contact==='WALL'?ev.y+.2:12);
  d.glow.setTexture(key).setPosition(ev.x,y).setDisplaySize(w,h).setAngle(d.base.angle).setTint(surface==='infernalStone'?0xff693f:surface==='divineStone'?0xf3dfa7:0x9cdcff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(d.initialGlow).setDepth(ev.contact==='WALL'?ev.y+.3:12.1).setVisible(electric);
 }
 update(dt:number,scroll:number):void {for(const d of this.pool){d.age+=dt;const visible=d.age<d.life&&d.x>scroll-450&&d.x<scroll+2370;d.base.setVisible(visible);d.glow.setVisible(visible&&d.electric&&d.age<950);if(!visible)continue;d.base.setAlpha((d.priority===0?.23:.6)*Math.min(1,(d.life-d.age)/2500));d.glow.setAlpha(d.initialGlow*Math.max(0,1-d.age/950));}}
 get active():number{return this.pool.filter(d=>d.age<d.life).length;}
 clear():void {for(const d of this.pool){d.age=d.life;d.base.setVisible(false);d.glow.setVisible(false);}}
 destroy():void {for(const d of this.pool){d.base.destroy();d.glow.destroy();}this.pool=[];}
}
