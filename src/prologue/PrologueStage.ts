import Phaser from 'phaser';
import {ease,microPose,PROLOGUE_TRANSITION_MS} from './PrologueDirector';
import type {PrologueAsset,PrologueManifest,ProloguePanel} from './types';

interface SpriteLayer {asset:PrologueAsset;images:[Phaser.GameObjects.Image,Phaser.GameObjects.Image];x:number;y:number;scale:number;alpha:number;role:'actor'|'prop'|'fx';pose:'step'|'breathe'|'action';name:string;seed:number;}
export interface PrologueView {panel:ProloguePanel;root:Phaser.GameObjects.Container;mask:Phaser.Display.Masks.GeometryMask;maskGraphic:Phaser.GameObjects.Graphics;background:Phaser.GameObjects.Image;bgScale:number;layers:SpriteLayer[];caption?:Phaser.GameObjects.Container;logo?:Phaser.GameObjects.Container;time:number;}
const W=1920,H=1080;
const tintOf=(p:ProloguePanel)=>p.block==='KIBA'?0x7ccfff:p.block==='SOREN'?0xdf4d68:p.block==='LUNA LUNA'?0xffbb68:0xdacb9f;
const textStyle=(size:number,color='#eee8dd')=>({fontFamily:'Georgia, serif',fontSize:size+'px',color,stroke:'#07090f',strokeThickness:3});

/** Reusable PNG layers and authored poses; no video element or generated character geometry. */
export class PrologueStage {
 constructor(private scene:Phaser.Scene,private manifest:PrologueManifest){}
 create(panel:ProloguePanel):PrologueView {
  const s=this.scene,root=s.add.container(0,0);
  const maskGraphic=s.make.graphics({x:0,y:0});maskGraphic.fillStyle(0xffffff).fillRect(48,68,1824,930);
  const mask=maskGraphic.createGeometryMask();root.setMask(mask);
  const bg=this.manifest.assets['bg'+String(panel.n).padStart(2,'0')],f=bg.frames[0];
  const background=s.add.image(W/2,H/2,f.key),bgScale=Math.max(1860/f.w,1030/f.h);
  background.setScale(bgScale);root.add(background);
  const v:PrologueView={panel,root,mask,maskGraphic,background,bgScale,layers:[],time:0};
  // Background atmosphere is behind the protagonists; near ash/chain can pass in front.
  for(const [i,fx] of panel.fx.entries())this.effect(v,fx,i);
  for(const id of panel.props){
   if(id==='wolf_echo')this.layer(v,id,1350,972,1010,.25,'prop','breathe');
   else if(id==='supreme')this.layer(v,id,960,panel.n===5?370:480,panel.n===4?590:740,panel.n===4?.48:.86,'prop','breathe');
   else if(id==='core')this.layer(v,id,panel.n===7?1060:960,panel.n===5?560:520,panel.n===7?340:panel.n===5?260:510,1,'prop','breathe');
   else if(id==='watch')this.layer(v,id,960,540,570,1,'prop','breathe');
  }
  for(const a of panel.actors)this.layer(v,a.asset,a.x,panel.layout==='portrait'?1050:978,a.height,1,'actor',a.pose);
  if(panel.props.includes('chain')){
   this.layer(v,'fx_chain',panel.n===18?970:860,panel.n===18?540:750,1180,.9,'fx','breathe',true);
   if(panel.n===18)this.layer(v,'fx_chain',1350,770,920,.7,'fx','breathe',true);
  }
  const borders=s.add.graphics();borders.lineStyle(5,0x080b13,.95).strokeRect(50,70,1820,926);
  if(panel.layout==='triptych'||panel.layout==='trio'){
   borders.fillStyle(0x060910,.98).fillRect(650,70,12,926).fillRect(1255,70,12,926);
  }else if(panel.layout==='portrait'){
   borders.lineStyle(7,0x080b13,.96).lineBetween(850,70,790,996);
  }else if(panel.layout==='slash'){
   borders.fillStyle(0x05070d,.9).fillTriangle(48,68,280,68,48,260);
   borders.fillTriangle(1872,998,1660,998,1872,830);
  }
  root.add(borders);
  if(panel.layout==='title')v.logo=this.logo(root);
  if(panel.caption){
   const name=['KIBA','SOREN','LUNA LUNA'].includes(panel.caption),arrival=panel.n===30;
   const caption=s.add.container(name?150:W/2,name?760:arrival?780:920);
   if(name){
    const text=s.add.text(0,0,panel.caption,{fontFamily:'Impact, sans-serif',fontSize:(panel.caption==='LUNA LUNA'?92:114)+'px',color:'#f5ede3',stroke:'#080a10',strokeThickness:6}).setLetterSpacing(6);
    const line=s.add.rectangle(0,128,600,4,tintOf(panel)).setOrigin(0,.5);caption.add([text,line]);
   }else if(arrival){
    caption.add(s.add.rectangle(0,20,1410,204,0x060a11,.78));
    caption.add(s.add.text(0,-26,'NIVEL 1',{fontFamily:'Impact, sans-serif',fontSize:'38px',color:'#e0ba83'}).setOrigin(.5).setLetterSpacing(9));
    caption.add(s.add.text(0,48,'CALLE DE CENIZA',{fontFamily:'Impact, sans-serif',fontSize:'90px',color:'#eee8de',stroke:'#05070a',strokeThickness:5}).setOrigin(.5).setLetterSpacing(5));
   }else{
    caption.add(s.add.rectangle(0,8,1620,108,0x070b13,.66));
    caption.add(s.add.text(0,0,panel.caption,{...textStyle(panel.n===6?49:38),align:'center',wordWrap:{width:1530}}).setOrigin(.5));
   }
   root.add(caption);v.caption=caption;
  }
  return v;
 }
 private layer(v:PrologueView,id:string,x:number,y:number,height:number,alpha:number,role:SpriteLayer['role'],pose:SpriteLayer['pose'],width=false):void {
  const asset=this.manifest.assets[id];if(!asset)throw Error('Missing prologue layer '+id);
  const scale=height/(width?asset.referenceWidth:asset.referenceHeight),f=asset.frames[0];
  const images=[this.scene.add.image(x,y,f.key),this.scene.add.image(x,y,f.key)] as SpriteLayer['images'];
  if(role==='fx'&&/fire|lightning|rift|flare|clock/.test(id))for(const im of images)im.setBlendMode(Phaser.BlendModes.ADD);
  v.root.add(images);v.layers.push({asset,images,x,y,scale,alpha,role,pose,name:id,seed:v.layers.length});
 }
 private effect(v:PrologueView,name:string,seed:number):void {
  const id='fx_'+name;
  if(name==='smoke'){
   this.layer(v,id,310,900,520,.36,'fx','breathe');this.layer(v,id,1590,730,550,.26,'fx','breathe');
  }else if(name==='dust'){
   for(let i=0;i<4;i++)this.layer(v,id,240+i*480,320+(i%2)*350,600,.64,'fx','breathe');
  }else if(name==='fire'){
   this.layer(v,id,1760,720,550,.48,'fx','breathe');this.layer(v,id,130,900,410,.35,'fx','breathe');
  }else if(name==='lightning')this.layer(v,id,v.panel.block==='KIBA'?1250:960,470,760,.3,'fx','breathe');
  else if(name==='clock')this.layer(v,id,v.panel.n===22?960:1250,500,v.panel.n===22?790:850,.32,'fx','breathe');
  else if(name==='rift')this.layer(v,id,v.panel.block==='SOREN'?1200:1460,500,800,.4,'fx','breathe');
  else if(name==='shadow')this.layer(v,id,950,690,850,.38,'fx','breathe');
  else if(name==='flare')this.layer(v,id,960,430,620,.18,'fx','breathe');
 }
 private logo(root:Phaser.GameObjects.Container):Phaser.GameObjects.Container {
  const s=this.scene,c=s.add.container(960,505);
  c.add(s.add.text(0,-104,'E L   M U N D O',{fontFamily:'Impact, sans-serif',fontSize:'58px',color:'#d3d7dd',stroke:'#07090f',strokeThickness:5}).setOrigin(.5));
  c.add(s.add.text(0,12,'DE LOS CAÍDOS',{fontFamily:'Impact, sans-serif',fontSize:'154px',color:'#eee7da',stroke:'#07090f',strokeThickness:10,shadow:{offsetX:0,offsetY:8,color:'#000',blur:5,fill:true}}).setOrigin(.5));
  c.add(s.add.rectangle(0,120,1080,4,0xb52c39));root.add(c);return c;
 }
 render(v:PrologueView,time:number,transition:number=1,outgoing=false):void {
  v.time=time;const p=v.panel,u=ease(time/p.duration),pan=(p.n%2===0?1:-1)*(u-.5)*48;
  v.background.setPosition(960+pan,535+(u-.5)*18).setScale(v.bgScale*(1.012+.035*u));
  for(const l of v.layers){
   const base=time+l.seed*83;let x=l.x+pan*.22,y=l.y,angle=0,alpha=l.alpha;
   let from=0,to=0,mix=0;
   if(l.role==='fx'){
    const rate=/smoke|shadow/.test(l.name)?390:/clock/.test(l.name)?230:155;
    const phase=base/rate;from=Math.floor(phase)%l.asset.frames.length;to=(from+1)%l.asset.frames.length;mix=ease(phase%1);
    if(l.name==='fx_dust'){x+=Math.sin(base/3200+l.seed)*40;y=((l.y+base*.028)%1200)-60;}
    else if(l.name==='fx_smoke'){x+=Math.sin(base/2200+l.seed)*55;y+=Math.sin(base/2700+l.seed)*14;}
    else if(l.name==='fx_clock')angle=Math.sin(base/1700)*7;
    else if(l.name==='fx_chain'){angle=Math.sin(base/900+l.seed)*5;y+=Math.sin(base/1200)*16;}
    else if(l.name==='fx_lightning')alpha*=.25+.75*Math.pow(Math.max(0,Math.sin(base/870)),8);
    else if(l.name==='fx_flare')alpha*=.7+.3*Math.sin(base/750);
   }else if(l.role==='prop'){
    const phase=base/430;from=Math.floor(phase)%l.asset.frames.length;to=(from+1)%l.asset.frames.length;mix=ease(phase%1);
    if(l.name==='core'){angle=Math.sin(base/1800)*4;y+=Math.sin(base/1400)*10;if(p.n===5)y=320+ease(time/p.duration)*370;}
    if(l.name==='watch')angle=Math.sin(base/2100)*3;
    if(l.name==='wolf_echo')alpha*=ease((time-300)/950)*(.8+.2*Math.sin(base/900));
   }else{
    ({from,to,mix}=microPose(time,l.pose));
    if(l.pose==='step')x-=54*(1-ease(time/1500));
   }
   for(let n=0;n<2;n++){
    const im=l.images[n],f=l.asset.frames[n===0?from:to];
    im.setTexture(f.key).setOrigin(f.px/f.w,f.py/f.h).setPosition(x,y).setScale(l.scale).setAngle(angle).setAlpha(alpha*(n===0?1-mix:mix));
   }
  }
  if(v.caption){const name=['KIBA','SOREN','LUNA LUNA'].includes(p.caption);v.caption.setAlpha(ease((time-420)/520)*ease((p.duration-time)/260));if(name)v.caption.x=150+24*(1-ease((time-420)/700));}
  if(v.logo)v.logo.setScale(.94+.075*ease(time/2300)).setAlpha(ease((time-200)/850));
  const e=ease(transition);v.root.setAlpha(outgoing?1:e);
  v.root.x=p.transition==='slide'?(outgoing?-150*e:180*(1-e)):p.transition==='impact'?Math.sin(time*.045)*5*Math.exp(-time/230):0;
 }
 destroy(v:PrologueView):void {v.root.clearMask();v.root.destroy(true);v.mask.destroy();v.maskGraphic.destroy();}
}
