import type Phaser from 'phaser';
import {Fighter,type WorldCtx} from '../core/Fighter';
import type {Box,HitData} from '../config/types';

const WARN=58, OPEN=110, TOTAL=200, RADIUS=138;
const ART=['coloso-centinela','coloso-garra','coloso-suelo'];
const texture=(id:string)=>'arcade_v2_'+id;

export function preloadColossusArt(scene:Phaser.Scene):void {
  for(const id of ART)if(!scene.textures.exists(texture(id)))
    scene.load.image(texture(id),new URL(import.meta.env.BASE_URL+'assets/arcade/coloso/'+id+'.png',document.baseURI).href);
}

/** QA encounter for a full-size creature. Only its lowered fist accepts damage. */
export class ArcadeColossus extends Fighter {
  private readonly body:Phaser.GameObjects.Image;
  private readonly hand:Phaser.GameObjects.Image;
  private readonly tell:Phaser.GameObjects.Graphics;
  private readonly splash?:Phaser.GameObjects.Image;
  private readonly illustrated:boolean;
  private tickInCycle=0;
  private strikeX=0;
  private strikeY=0;
  private fall=0;
  private round=0;
  private bruised=0;
  removeMe=false;

  constructor(world:WorldCtx,private readonly player:Fighter,x:number,y:number){
    super(world,'enemy','shadow',x,y,220);
    this.hp=this.maxHp=95;
    const scene=world.scene;
    this.illustrated=ART.every(id=>scene.textures.exists(texture(id)));
    this.body=scene.add.image(x,y,this.illustrated?texture(ART[0]):'arcade_coloso').setOrigin(.50,.98).setDepth(y-1);
    this.body.setScale(750/this.body.height);
    this.hand=scene.add.image(x,y,this.illustrated?texture(ART[1]):'arcade_garra').setOrigin(this.illustrated?.30:.48,.94).setDepth(y+2).setVisible(false);
    this.hand.setScale((this.illustrated?500:235)/this.hand.height);
    if(this.illustrated){
      this.splash=scene.add.image(x,y,texture(ART[2])).setOrigin(.5,.83).setDepth(y+1).setVisible(false);
      this.splash.setScale(370/this.splash.width);
    }
    this.tell=scene.add.graphics().setDepth(23);
    this.shadow.setVisible(false);
  }
  tick():void {
    this.activeHit=null;
    if(this.bruised>0)this.bruised--;
    if(this.dead){if(++this.fall>=50)this.removeMe=true;return;}
    if(this.tickInCycle===0){this.strikeX=this.player.x;this.y=this.strikeY=this.player.y;this.hitList.clear();this.world.sfx.play('tell');}
    if(++this.tickInCycle===this.contactAt){
      const sweep=this.round%2===1;
      this.activeHit={y:this.strikeY,box:{x0:this.strikeX-this.radius,x1:this.strikeX+this.radius,b:0,t:sweep?88:155},
        hit:{damage:sweep?17:21,hitstun:23,hitstop:5,knockbackX:320,knockbackY:140,knockdown:true,level:'heavy',
          shake:{amp:7,frames:10},dir:-1,px:this.strikeX,py:58,radial:true,attackId:'COLOSSUS_SLAM'}};
      this.world.effects.dust(this.strikeX,this.strikeY,8,130);
      this.world.sfx.play('enemyHeavy');
      this.world.emitWorld?.({kind:'HEAVY_LANDING',x:this.strikeX,y:this.strikeY,contact:'GROUND',force:'MASSIVE',mass:'GIANT',radius:this.radius,power:1.2,source:this});
    }
    if(this.tickInCycle>=TOTAL){this.tickInCycle=0;this.round++;}
  }

  private get radius():number{return this.round%2===1?184:RADIUS;}
  private get contactAt():number{return this.round%2===1?74:WARN;}
  render():void {
    this.tell.clear();
    if(this.dead){this.hand.setVisible(false);this.splash?.setVisible(false);this.body.setAngle(-this.fall*.6).setAlpha(Math.max(0,1-this.fall/50));return;}
    const t=this.tickInCycle,contact=this.contactAt,sweep=this.round%2===1;
    this.body.setAngle(t<contact?Math.min(7,t/8):t<contact+18?-4:0);
    if(this.bruised>0)this.hand.setTint(0xffb6a7);else this.hand.clearTint();
    if(t>0&&t<=contact)this.tell.lineStyle(5,sweep?0xffcf7b:0xff9b54,.75).strokeEllipse(this.strikeX,this.strikeY,this.radius*2,104);
    const handX=this.strikeX+(sweep?Math.max(0,contact-t)*2.4:0);
    this.hand.setVisible(t>18&&t<contact+OPEN).setPosition(handX,this.strikeY-Math.max(0,contact-t)*(sweep?4.8:9)).setDepth(this.strikeY+2);
    this.splash?.setPosition(this.strikeX,this.strikeY).setVisible(t>=contact&&t<contact+19).setAlpha(Math.max(0,1-(t-contact)/20));
  }
  canBeHit():boolean {return !this.dead&&this.tickInCycle>this.contactAt&&this.tickInCycle<this.contactAt+OPEN;}
  bodySolid():boolean{return false;}
  getHurtbox():Box|null{return this.canBeHit()?{x0:this.strikeX-108,x1:this.strikeX+108,b:0,t:154}:null;}
  receiveHit(hit:HitData):boolean {
    if(!this.canBeHit())return false;
    this.hp=Math.max(0,this.hp-hit.damage);this.dead=this.hp===0;this.bruised=6;
    return true;
  }
  debugLines(){return [];}
  destroy():void{this.body.destroy();this.hand.destroy();this.tell.destroy();this.splash?.destroy();super.destroy();}
}
