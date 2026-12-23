import type Phaser from 'phaser';
import type {VehiclePursuit} from './VehiclePursuit';
import sockets from './motorcycleSockets.json';
import type {CharacterConfig} from '../config/characters';
import type {FrameDef} from '../config/kibaFrames';
import {applyRiderPose,riderPose,usesKibaRiderArt,type RideState} from './RiderPoses';

type Part=keyof typeof sockets;
const ids=Object.keys(sockets) as Part[];
const key=(id:Part)=>'arcade_'+id;
const bikeOrigin=sockets['moto-chasis'];
const axles=[[.104,.755],[.896,.755]] as const;
const chassisScale=.61,riderScale=.49;

export function loadMotorcycleArt(scene:Phaser.Scene):void {
  for(const id of ids)if(!scene.textures.exists(key(id)))
    scene.load.image(key(id),new URL(import.meta.env.BASE_URL+'assets/arcade/moto/'+id+'.png',document.baseURI).href);
}

export const motorcycleReady=(scene:Phaser.Scene)=>ids.every(id=>scene.textures.exists(key(id)));

export class MotorcycleArt {
  private readonly body:Phaser.GameObjects.Image;
  private readonly rider:Phaser.GameObjects.Image;
  private readonly wheels:Phaser.GameObjects.Image[];
  private readonly lamp:Phaser.GameObjects.Image;
  private compression=0;
  private wasAir=false;
  private lastDistance=0;
  private pitch=0;

  private readonly scene:Phaser.Scene;
 /** Jinete: Kiba/Brann con las poses pintadas (Brann teñido); el resto, con sus propios dibujos (RiderPoses). */
 constructor(scene:Phaser.Scene,group:Phaser.GameObjects.Container,private readonly who?:{cfg:CharacterConfig;frames:Record<string,FrameDef>}){
    this.scene=scene;
    const add=(id:Part)=>{const im=scene.add.image(0,0,key(id));group.add(im);return im;};
    this.wheels=[add('moto-rueda'),add('moto-rueda')];
    this.body=add('moto-chasis');
    this.body.setOrigin(bikeOrigin[0],bikeOrigin[1]).setScale(chassisScale);
    this.rider=add('moto-kiba-base');
    this.lamp=scene.add.image(0,0,'fx_glow').setDisplaySize(156,78).setTint(0xffae53).setBlendMode('ADD');
    group.add(this.lamp);
  }

  render(model:VehiclePursuit,x:number,y:number,steering:number):void {
    const h=model.hero, airborne=h.z>2;
    const supportDepth=y;
    if(this.wasAir&&!airborne)this.compression=19;
    const travel=Math.abs(model.distance-this.lastDistance);
    this.compression*=Math.exp(-Math.max(1,travel)*.021);
    this.wasAir=airborne;this.lastDistance=model.distance;
    const targetPitch=model.state==='FAILED'?.24:airborne?(h.vz>0?-.17:.11):model.dodging?steering*-.17:
      model.throttle>.35?-.045:model.throttle<-.35?.045:0;
    this.pitch+=(targetPitch-this.pitch)*.32;
    const seatY=y-(axles[0][1]-bikeOrigin[1])*this.body.displayHeight-82-h.z+this.compression;
    const c=Math.cos(this.pitch),s=Math.sin(this.pitch);
    const at=(nx:number,ny:number,compress=0)=>{
      const dx=(nx-bikeOrigin[0])*this.body.displayWidth,dy=(ny-bikeOrigin[1])*this.body.displayHeight;
      return {x:x+dx*c-dy*s,y:seatY+dx*s+dy*c-compress};
    };
    const wreck=model.state==='FAILED';
    this.body.setPosition(x,seatY).setRotation(this.pitch).setDepth(supportDepth+2).setAlpha(wreck?.78:1);
    if(model.damageFlash>0)this.body.setTint(0xff9e79);else this.body.clearTint();
    for(const [index,wheel] of this.wheels.entries()){
      const [ax,ay]=axles[index],p=at(ax,ay,this.compression);
      wheel.setPosition(p.x,p.y).setDisplaySize(index?159:174,index?159:174).setRotation(model.distance/77).setDepth(supportDepth+1);
    }
    const id:Part=model.hero.hurt>0||model.damageFlash>0?'moto-kiba-impacto':model.shotPose>0?'moto-kiba-ataque':
      airborne?'moto-kiba-salto':model.dodging?'moto-kiba-derrape':model.throttle>.34?'moto-kiba-acelerar':
      model.throttle<-.34||this.compression>9?'moto-kiba-freno':'moto-kiba-base';
    const pivot=sockets[id];
    const boarding=Math.min(1,model.boardingProgress*1.55);
    const exit=model.state==='VICTORY'?Math.max(0,Math.min(1,(model.victoryTime-2.1)/.7)):0;
    const rx=x-88*(1-boarding)+112*exit,ry=seatY+110*(1-boarding)+108*exit;
    const who=this.who;
    if(!who||usesKibaRiderArt(who.cfg.id)){
     this.rider.setTexture(key(id)).setOrigin(pivot[0],pivot[1]).setScale(riderScale).setRotation(this.pitch).setPosition(rx,ry);
     if(who&&who.cfg.tint!==undefined&&who.cfg.id!=='KIBA')this.rider.setTint(who.cfg.tint);else this.rider.clearTint();
    }else{
     const st:RideState=id==='moto-kiba-impacto'?'hurt':id==='moto-kiba-ataque'?'attack':id==='moto-kiba-salto'?'air':id==='moto-kiba-derrape'?'drift':id==='moto-kiba-acelerar'?'lean':id==='moto-kiba-freno'?'brake':'base';
     const p=riderPose(this.scene,who.frames,who.cfg,st,.92);
     // Los pies van a la estribera (donde apoya las botas el dibujo de Kiba): x+34, 104 px bajo el asiento.
     if(p)applyRiderPose(this.rider,p,rx+34,ry+104,this.pitch);
    }
    this.rider.setDepth(supportDepth+4).setVisible(!wreck);
    const beam=at(.861,.325);
    this.lamp.setPosition(beam.x+42,beam.y).setDepth(supportDepth+3).setAlpha(wreck?.08:.39);
  }
}
