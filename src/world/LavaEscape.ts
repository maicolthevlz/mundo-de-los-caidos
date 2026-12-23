import type Phaser from 'phaser';
import type {Kiba} from '../entities/Kiba';
import {ArcadeSequence} from './ArcadeSequence';
import {FLOOR,GAME_H,GAME_W} from '../config/gameConfig';
import {arcade} from '../arcade/ArcadeState';

export const LAVA_CHECKPOINT='rio-escape';
export const LAVA_START_SCROLL=13540;
export const LAVA_EXIT=1250;
const WARNING=96;
const RISE=750;
const ISLANDS=[[-90,215],[325,530],[655,850],[980,1120],[1220,1410]] as const;
const SURFACES=['lava-superficie-a','lava-superficie-b','lava-superficie-c'] as const;
const DECKS=['lava-plataforma-intacta','lava-plataforma-agrietada','lava-plataforma-quiebra'] as const;
const BURST='lava-salpica', WALL='lava-cortina';
const key=(id:string)=>'arcade_v2_'+id;
const VENTS=[{x:592,y:890,delay:142},{x:905,y:926,delay:230}];
const collapseTimes=ISLANDS.map((_,i)=>i===ISLANDS.length-1?Infinity:WARNING+RISE+i*48);

export function preloadLavaArt(scene:Phaser.Scene):void {
  for(const id of [...SURFACES,...DECKS,BURST,WALL])if(!scene.textures.exists(key(id)))
    scene.load.image(key(id),new URL(import.meta.env.BASE_URL+'assets/arcade/lava/'+id+'.png',document.baseURI).href);
}

export function lavaDanger(age:number,relativeX:number,height:number,deadlines:readonly number[]=collapseTimes):boolean {
  if(age<WARNING)return false;
  const supported=ISLANDS.some(([left,right],i)=>relativeX>=left&&relativeX<=right&&age<deadlines[i]);
  return !supported&&height<Math.min(94,22+(age-WARNING)*.14);
}

/** The deck spans the combat lane. Gaps use the protagonist's real jump height. */
export class LavaEscape {
  readonly sequence=new ArcadeSequence();
  private readonly paint:Phaser.GameObjects.Graphics;
  private readonly surface?:Phaser.GameObjects.TileSprite;
  private readonly platforms:Phaser.GameObjects.Image[]=[];
  private readonly illustrated:boolean;
  private readonly wall?:Phaser.GameObjects.Image;
  private readonly eruptions:Phaser.GameObjects.Image[]=[];
  private readonly deadlines=[...collapseTimes];
  private origin=0;
  private nextDamage=0;

  constructor(scene:Phaser.Scene){
    this.illustrated=[...SURFACES,...DECKS,BURST,WALL].every(id=>scene.textures.exists(key(id)));
    this.paint=scene.add.graphics().setDepth(this.illustrated?12022:14);
    if(this.illustrated){
      this.wall=scene.add.image(0,0,key(WALL)).setScrollFactor(0).setOrigin(.5).setDepth(12009).setVisible(false);
      this.wall.setScale(Math.max(2110/this.wall.width,1200/this.wall.height));
      for(const _ of [...VENTS,...ISLANDS])this.eruptions.push(scene.add.image(0,0,key(BURST)).setOrigin(.5,.84).setDepth(12077).setVisible(false));
    }
    const surface=this.illustrated?key(SURFACES[0]):'arcade_lava';
    const deck=this.illustrated?key(DECKS[0]):'arcade_plataforma';
    if(scene.textures.exists(surface))this.surface=scene.add.tileSprite(0,0,1,1,surface).setOrigin(0).setDepth(this.illustrated?12023:14.1).setVisible(false);
    if(this.illustrated)this.surface?.setScrollFactor(0).setSize(GAME_W,450).setTileScale(1,1.14);
    if(scene.textures.exists(deck))for(const [left,right] of ISLANDS){
      const sprite=scene.add.image(0,0,deck).setOrigin(.5,.5).setDepth(this.illustrated?12030:14.2).setVisible(false);
      sprite.setScale((right-left)/sprite.width);this.platforms.push(sprite);
    }
  }

  start(x:number):void {
    this.origin=x;
    this.nextDamage=0;
    collapseTimes.forEach((time,i)=>{this.deadlines[i]=time;});
    this.sequence.start();
    this.draw();
  }

  tick(player:Kiba):void {
    if(this.sequence.state!=='running')return;
    if(player.dead){this.sequence.fail();this.hide();player.presentationDepth=undefined;return;}
    if(this.illustrated){player.presentationDepth=12120;player.y=player.prevY=900;}
    const age=this.sequence.tick(),relative=player.x-this.origin;
    if(relative>=LAVA_EXIT){this.sequence.clear();this.hide();player.presentationDepth=undefined;return;}
    if(this.illustrated&&age>=WARNING)ISLANDS.forEach(([,right],i)=>{
      if(relative>right+20)this.deadlines[i]=Math.min(this.deadlines[i],age+40);
    });
    const erupting=VENTS.some(vent=>{
      const f=(age-vent.delay+255)%255;
      return age>=vent.delay&&f>=48&&f<69&&Math.abs(relative-vent.x)<61&&Math.abs(player.y-vent.y)<47&&player.z<155;
    });
    if(age>=this.nextDamage&&(lavaDanger(age,relative,player.z,this.deadlines)||erupting)&&player.canBeHit()){
      const landed=player.receiveHit({damage:14,hitstun:12,hitstop:0,knockbackX:0,knockbackY:0,
        knockdown:false,level:'medium',shake:{amp:2,frames:4},dir:-1,px:player.x,py:12,attackId:'LAVA_ESCAPE',fire:true},player);
      if(landed){this.nextDamage=age+48;arcade.playerHurt();}
    }
    this.draw();
  }

  private draw():void {
    const g=this.paint,age=this.sequence.age,x=this.origin;
    const top=FLOOR.top-5,depth=FLOOR.bottom-top+12;
    g.clear();
    const rise=Math.max(0,Math.min(1,(age-WARNING)/RISE));
    this.wall?.setPosition(960-34*rise,535+75*rise).setAlpha(Math.min(1,age/24)).setVisible(true);
    if(!this.illustrated)g.fillStyle(0x421014,age<WARNING?.45:.84).fillRect(x-128,top,LAVA_EXIT+128,depth+140);
    if(age>=WARNING){
      const surface=top+depth*(1-rise);
      const selected=SURFACES[Math.floor(age/8)%SURFACES.length];
      if(this.surface){
        if(this.illustrated&&this.surface.texture.key!==key(selected))this.surface.setTexture(key(selected));
        if(this.illustrated){
          const crest=GAME_H-202-rise*240;
          this.surface.setPosition(0,crest).setVisible(true);
        }else this.surface.setPosition(x-128,surface).setSize(LAVA_EXIT+128,Math.max(4,top+depth+150-surface)).setVisible(true);
        this.surface.tilePositionX=age*1.1;
      }
      if(!this.illustrated){g.fillStyle(0xff681f,.72).fillRect(x-128,surface,LAVA_EXIT+128,Math.max(4,top+depth-surface));
        g.lineStyle(4,0xffcc71,.8).lineBetween(x-128,surface,x+LAVA_EXIT,surface);}
    }
    ISLANDS.forEach(([left,right],i)=>{
      const remaining=this.deadlines[i]-age;
      const platform=this.platforms[i];
      const collapse=this.illustrated&&i<4&&remaining<24;
      if(this.illustrated){
        const state=key(i===4||remaining>=116?DECKS[0]:remaining>=24?DECKS[1]:DECKS[2]);
        if(platform.texture.key!==state)platform.setTexture(state);
        const splash=this.eruptions[VENTS.length+i];
        splash.setPosition(x+(left+right)/2,top+depth*.7+Math.max(0,-remaining)*1.3)
          .setScale(.24+Math.max(0,19-remaining)*.004).setVisible(collapse&&remaining>-24);
      }
      platform?.setPosition(x+(left+right)/2,(this.illustrated?top+depth*.49:top+12)+Math.max(0,72-remaining)*1.16)
        .setAngle(collapse?Math.max(0,24-remaining)*.48:0).setVisible(i===4||remaining>(this.illustrated?-32:0));
      if(i<4&&remaining<=0)return;
      if(!this.illustrated){
        g.fillStyle(remaining<100&&i<4?0x734032:0x29232c,platform?.45:.94).fillRect(x+left,top,right-left,depth);
        g.lineStyle(3,remaining<100&&i<4?0xff9c47:0xab9680,platform?.65:.9).strokeRect(x+left,top,right-left,depth);
      }
    });
    if(this.illustrated)for(const [i,vent] of VENTS.entries()){
      const f=(age-vent.delay+255)%255;
      this.eruptions[i].setPosition(x+vent.x,vent.y).setScale(.32+.13*Math.sin(Math.max(0,f-48)/30*Math.PI))
        .setVisible(age>=vent.delay&&f>=48&&f<78);
      if(age>=vent.delay&&f<48){
        g.lineStyle(3,0xff9849,.68).strokeEllipse(x+vent.x,vent.y,115,62);
      }
    }
  }

  private hide():void{this.paint.clear();this.surface?.setVisible(false);this.wall?.setVisible(false);[...this.platforms,...this.eruptions].forEach(p=>p.setVisible(false));}
  destroy():void{this.paint.destroy();this.surface?.destroy();this.wall?.destroy();[...this.platforms,...this.eruptions].forEach(p=>p.destroy());}
}
