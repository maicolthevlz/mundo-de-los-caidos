import type Phaser from 'phaser';
import {NATIVE_ENV,nativeKey} from './catalog';
const rad=(d:number)=>d*Math.PI/180;
const rotate=(x:number,y:number,a:number)=>({x:x*Math.cos(a)-y*Math.sin(a),y:x*Math.sin(a)+y*Math.cos(a)});
/** Native joint measurements on the cropped art, not bounding-box centers. */
export const ARM_JOINTS={base:{x:349,y:184},upper:{x:128,y:423,endX:718,endY:89},fore:{x:104,y:163,endX:863,endY:158},claw:{x:249,y:39}};
export const ARM_POSITION={x:15180,y:745};
export class FactoryArm {
 readonly base:Phaser.GameObjects.Image;readonly upper:Phaser.GameObjects.Image;readonly fore:Phaser.GameObjects.Image;readonly claw:Phaser.GameObjects.Image;
 private time=0;
 constructor(scene:Phaser.Scene,readonly x=ARM_POSITION.x,readonly y=ARM_POSITION.y){
  const make=(id:string,px:number,py:number,s:number)=>{const f=NATIVE_ENV.frames[id];return scene.add.image(x,y,nativeKey(id)).setOrigin(px/f.w,py/f.h).setScale(s).setDepth(-73.8);};
  const b=NATIVE_ENV.frames.arm_base;
  this.base=make('arm_base',b.px,b.py,.5).setDepth(-73.3);
  this.upper=make('arm_upper',ARM_JOINTS.upper.x,ARM_JOINTS.upper.y,.44).setDepth(-73.2);
  this.fore=make('arm_fore',ARM_JOINTS.fore.x,ARM_JOINTS.fore.y,.35).setDepth(-73.1);
  this.claw=make('arm_claw',ARM_JOINTS.claw.x,ARM_JOINTS.claw.y,.24).setDepth(-73);this.update(0,false);
 }
 update(delta:number,powered:boolean):void {
  if(powered)this.time+=Math.min(80,Math.max(0,delta))/1000;
  const f=NATIVE_ENV.frames.arm_base,b=ARM_JOINTS.base,u=ARM_JOINTS.upper,fore=ARM_JOINTS.fore;
  const shoulder={x:this.x+(b.x-f.px)*.5,y:this.y+(b.y-f.py)*.5},a=-45+Math.sin(this.time*.5)*7,c=35+Math.sin(this.time*.5+.7)*10;
  this.upper.setPosition(shoulder.x,shoulder.y).setAngle(a);
  const v=rotate((u.endX-u.x)*.44,(u.endY-u.y)*.44,rad(a)),elbow={x:shoulder.x+v.x,y:shoulder.y+v.y};this.fore.setPosition(elbow.x,elbow.y).setAngle(c);
  const w=rotate((fore.endX-fore.x)*.35,(fore.endY-fore.y)*.35,rad(c));this.claw.setPosition(elbow.x+w.x,elbow.y+w.y).setAngle(Math.sin(this.time*.5+1)*8);
 }
 destroy():void {for(const o of [this.base,this.upper,this.fore,this.claw])o.destroy();}
}
