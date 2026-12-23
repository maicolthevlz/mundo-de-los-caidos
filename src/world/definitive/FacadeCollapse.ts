import type Phaser from 'phaser';
import {NATIVE_ENV,nativeKey} from './catalog';
import {HERCULES_TRANSFORM_SECONDS} from '../../apocalypse/HerculesSetpiece';

export interface CityTransformation {phase:number;mode:string;phaseTime:number;}
export type FacadeBeat='flicker'|'fracture'|'glass'|'shock'|'collapse'|'settle';
export interface FacadeImpact {kind:FacadeBeat;x:number;y:number;scale:number;}
export interface FacadeAnchor {x:number;y:number;scaleX:number;scaleY:number;depth:number;scrollFactor:number;flipX:boolean;flipY:boolean;tint:number;alpha:number;}
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
export function cityTransformationTime(state:CityTransformation|null):number {
 return !state?0:state.phase>=3?HERCULES_TRANSFORM_SECONDS:state.mode==='TRANSFORM'?Math.max(0,Math.min(HERCULES_TRANSFORM_SECONDS,state.phaseTime)):0;
}
/** Spatially staggered destruction sampled from simulation time, never wall-clock tweens. */
export function facadeProgress(time:number,worldX:number,seed:number):number {
 if(time>=HERCULES_TRANSFORM_SECONDS)return 1;
 const delay=Math.min(.85,Math.abs(worldX-22620)/2000)+(seed%3)*.09;
 return clamp((time-2.8-delay)/2.35);
}
/** Fragments share the original building's native pixel scale, foot point and parallax. */
export class FacadeCollapse {
 private pieces:Phaser.GameObjects.Image[]=[];private crack:Phaser.GameObjects.Image|null=null;private lastTime:number;private readonly ruin:string;private readonly worldX:number;
 constructor(private scene:Phaser.Scene,private object:Phaser.GameObjects.Image,readonly intact:string,readonly anchor:FacadeAnchor,private seed:number,time:number,private emit:(e:FacadeImpact)=>void=()=>{}) {
  this.ruin=intact.replace('_facade','_ruin');this.worldX=anchor.x/Math.max(.1,anchor.scrollFactor);this.lastTime=time;
 }
 private place(image:Phaser.GameObjects.Image,id:string):void {
  const f=NATIVE_ENV.frames[id],a=this.anchor;
  image.setTexture(nativeKey(id)).setOrigin(f.px/f.w,f.py/f.h).setPosition(a.x,a.y).setScale(a.scaleX,a.scaleY).setDepth(a.depth).setScrollFactor(a.scrollFactor,1).setFlipX(a.flipX).setFlipY(a.flipY).setTint(a.tint).setAlpha(a.alpha).setVisible(true);
 }
 private clearPieces():void {for(const o of this.pieces)o.destroy();this.pieces=[];}
 update(time:number):void {
  const a=this.anchor,p=facadeProgress(time,this.worldX,this.seed),delay=Math.min(.85,Math.abs(this.worldX-22620)/2000)+(this.seed%3)*.09;
  // Skips/restores sample the state without replaying missed impacts, dust or sounds.
  if(time>this.lastTime&&time-this.lastTime<=.25){
   for(const [at,kind] of [[1.1,'flicker'],[1.8,'fracture'],[2.35,'glass'],[3.2,'shock'],[3.8,'collapse'],[5.3,'settle']] as [number,FacadeBeat][])
    if(this.lastTime<at+delay&&time>=at+delay)this.emit({kind,x:a.x,y:a.y,scale:Math.abs(a.scaleX)});
  }
  this.lastTime=time;
  const shaking=time>.65+delay&&time<5.5,shake=shaking?Math.sin(time*61+this.seed)*1.5:0;
  if(time>=1.8+delay&&time<5.8&&this.scene.textures.exists('env_overlay_crack_small_01')){
   this.crack??=this.scene.add.image(a.x,a.y,'env_overlay_crack_small_01').setOrigin(.5,.5).setScrollFactor(a.scrollFactor,1).setDepth(a.depth+.01);
   this.crack.setPosition(a.x+shake,a.y-240*Math.abs(a.scaleY)).setScale(Math.abs(a.scaleX)*.6).setAlpha(.65*Math.min(1,(time-1.8-delay)*3)).setVisible(true);
  }else this.crack?.setVisible(false);
  if(p===0||p===1){this.clearPieces();this.place(this.object,p===1?this.ruin:this.intact);this.object.setPosition(a.x+shake,a.y).setCrop();return;}
  this.object.setVisible(false);
  if(!this.pieces.length)for(let i=0;i<8;i++)this.pieces.push(this.scene.add.image(a.x,a.y,nativeKey(i%2?this.ruin:this.intact)));
  const jitter=Math.sin(time*61+this.seed)*1.5*Math.sin(Math.PI*p);
  for(let strip=0;strip<4;strip++){
   const breakAt=clamp(p*1.22-[.1,0,.18,.05][(strip+this.seed)%4]);
   for(let side=0;side<2;side++){
    const id=side?this.ruin:this.intact,f=NATIVE_ENV.frames[id],o=this.pieces[strip*2+side];this.place(o,id);
    const ref=NATIVE_ENV.frames[this.intact],top=a.y-ref.py*Math.abs(a.scaleY),cutY=top+(a.y-top)*breakAt;
    const sourceCut=clamp((cutY-a.y)/Math.abs(a.scaleY)/f.h+f.py/f.h)*f.h;
    // Every crop spans the same world columns; widths of the two independent cutouts may differ.
    const x0=strip===0?0:Math.max(0,Math.floor(strip*ref.w/4-ref.px+f.px));
    const x1=strip===3?f.w:Math.min(f.w,Math.ceil((strip+1)*ref.w/4-ref.px+f.px));
    o.setCrop(x0,side?0:sourceCut,x1-x0,side?sourceCut:f.h-sourceCut).setPosition(a.x+jitter,a.y).setVisible(side?breakAt>0:breakAt<1);
   }
  }
 }
 get snapshot(){return {intact:this.intact,ruin:this.ruin,anchor:{...this.anchor},worldX:this.worldX,progress:facadeProgress(this.lastTime,this.worldX,this.seed),time:this.lastTime,transientLayers:this.pieces.length};}
 destroy():void {this.clearPieces();this.crack?.destroy();this.crack=null;}
}
