import type Phaser from 'phaser';

export const PLAYER_SHADOW={
 heightRange:440,ambientAlpha:.44,contactAlpha:.52,landingDecayMs:140,
 maxSpeedStretch:.10,groundThickness:.22,contactThickness:.075,airFade:.2,
};
export interface PlayerShadowInput {x:number;y:number;z:number;vx:number;width:number;prone:boolean;light?:{direction:number;strength:number;leftMs:number}}

/** Two persistent sprites, shared texture. The shadow stays on the floor, independent of hit jitter. */
export class PlayerGroundShadow {
 readonly contact:Phaser.GameObjects.Image;
 private previousHeight=0;private landing=0;
 constructor(scene:Phaser.Scene,private ambient:Phaser.GameObjects.Image){
  this.contact=scene.add.image(0,0,'shadow').setVisible(false);
 }
 render(input:PlayerShadowInput,dtMs:number):void {
  const {x,y,vx,width,prone}=input,z=Math.max(0,input.z),t=PLAYER_SHADOW;
  // Detect the interpolated crossing once. Multiple render frames cannot retrigger the pulse.
  if(this.previousHeight>2&&z<=2)this.landing=1;
  this.previousHeight=z;
  const pop=this.landing;
  this.landing*=Math.exp(-Math.max(0,Math.min(100,dtMs))/t.landingDecayMs);
  const height=Math.min(1,z/t.heightRange),speed=Math.min(t.maxSpeedStretch,Math.abs(vx)/6000);
  const bodySpread=prone&&z<8?1.35:1;
  const w=width*bodySpread*(1-height*.5+speed)*(1+pop*.10);
  const h=width*t.groundThickness*(1-height*.32)*(prone?.8:1)*(1+pop*.08);
  // airFade: en un combo aéreo la sombra debe seguir leyéndose sobre el asfalto (antes caía al 30 %).
  const ambientAlpha=Math.min(.54,t.ambientAlpha*(1-height*t.airFade)+pop*.035);
  const contactAlpha=t.contactAlpha*Math.exp(-z/28)*(1+pop*.14);
  const visible=this.ambient.visible;
  const flash=(input.light?.strength??0)*Math.min(1,(input.light?.leftMs??0)/140);
  this.ambient.setPosition(x+(input.light?.direction??0)*flash*8,y+3).setDisplaySize(w*(1+flash*.12),h).setAlpha(ambientAlpha*(1-flash*.2)).setDepth(y-.6);
  this.contact.setPosition(x,y+1).setDisplaySize(width*.62*bodySpread*(1+pop*.08),width*t.contactThickness*(prone?1.25:1))
   .setAlpha(Math.min(.6,contactAlpha)).setDepth(y-.5).setVisible(visible&&contactAlpha>.008);
 }
 destroy():void {this.contact.destroy();}
}
