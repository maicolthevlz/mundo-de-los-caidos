import { Fighter, type WorldCtx } from '../core/Fighter';
import { texKey } from '../config/kibaFrames';
import type { HitData } from '../config/types';
import type { Enemy } from './Enemy';
import { Kiba } from './Kiba';

export const CHAIN_TEXTURE=texKey('campaign_chainwarden_link');
export const CHAIN_ATTACK='CHAINWARDEN_TETHER';
const PULL_TICKS=18;

export function chainEndpoint(owner:Enemy,reach:number,world:WorldCtx):number {
  const dir=owner.facing;
  let limit=Math.max(world.minX(),Math.min(world.maxX(),owner.x+dir*reach));
  for(const wall of world.blockers){
    if(wall.h<133||owner.y<wall.y0||owner.y>wall.y1)continue;
    const edge=dir>0?wall.x0:wall.x1;
    if((edge-owner.x)*dir>=0&&(edge-limit)*dir<0)limit=edge;
  }
  return limit;
}

/** Matches the attack's ground lane. The tip only attaches on confirmed contact. */
export class ChainTether extends Fighter {
  removeMe=false;
  private age=0;
  private heldTicks=0;
  private victim?:Fighter;
  private readonly links;

  constructor(world:WorldCtx,private readonly owner:Enemy,private readonly windup:number,private readonly reach:number){
    super(world,'neutral','shadow',owner.x,owner.y,1);
    this.shadow.setVisible(false);
    if(world.scene.textures.exists(CHAIN_TEXTURE)){
      this.links=world.scene.add.tileSprite(owner.x,owner.y,1,24,CHAIN_TEXTURE).setOrigin(0,.5);
      this.links.setVisible(false);
    }
  }

  capture(victim:Fighter):void {
    if(this.victim||victim.dead||victim.z>=36||victim.encounterHold||victim.encounterHoldImmunity)return;
    this.victim=victim;
    victim.encounterHold=this;
    victim.holdFrame();
    if(victim instanceof Kiba)victim.showChainPose('contact');
  }

  tick():void {
    this.age++;
    const owner=this.owner;
    if(owner.dead||owner.destroyed||owner.special!=='tactical'){this.finish(false);return;}
    const victim=this.victim;
    if(!victim){if(this.age>this.windup+14)this.finish(false);return;}
    if(victim.dead||victim.destroyed||victim.encounterHold!==this){this.finish(false);return;}
    if(++this.heldTicks>=PULL_TICKS){this.finish(true);return;}
    if(this.heldTicks===5&&victim instanceof Kiba)victim.showChainPose('tension');
    const targetX=owner.x+owner.facing*(owner.bodyHalfW+victim.bodyHalfW+22);
    victim.vx=Math.max(-540,Math.min(540,(targetX-victim.x)*10));
    victim.vy=Math.max(-230,Math.min(230,(owner.y-victim.y)*8));
    victim.stepMove(1/60);
    victim.vx=victim.vy=0;
  }

  render():void {
    if(!this.links)return;
    const owner=this.owner;
    const start=owner.socket('hand')??{x:owner.x+owner.facing*70,y:owner.y-owner.bodyHeight*.53};
    const victim=this.victim;
    const chest=victim?.socket('chest');
    const extension=Math.max(0,Math.min(1,(this.age-this.windup+10)/10,(this.windup+14-this.age)/9));
    const dx=victim?(chest?.x??victim.x)-start.x:(chainEndpoint(owner,this.reach,this.world)-start.x)*extension;
    const dy=victim?(chest?.y??victim.y-victim.z-victim.bodyHeight*.55)-start.y:(owner.y-133-start.y)*extension;
    const distance=Math.hypot(dx,dy);
    this.links.setVisible(!this.removeMe&&distance>5).setPosition(start.x,start.y)
      .setSize(Math.max(1,distance),24).setRotation(Math.atan2(dy,dx)).setDepth(Math.max(owner.y,victim?.y??0)+3);
  }

  private finish(throwVictim:boolean):void {
    if(this.removeMe)return;
    this.removeMe=true;
    const victim=this.victim;
    if(!victim||victim.encounterHold!==this)return;
    victim.encounterHold=null;
    victim.encounterHoldImmunity=100;
    if(victim.destroyed)return;
    if(victim instanceof Kiba)victim.showChainPose(null);
    if(!throwVictim||!victim.canBeHit())return;
    const dir=this.owner.facing;
    const hit:HitData={damage:5,hitstun:18,hitstop:3,knockbackX:365,knockbackY:230,
      knockdown:true,level:'heavy',shake:{amp:3,frames:5},dir,px:victim.x,py:100,attackId:'CHAINWARDEN_RELEASE'};
    victim.receiveHit(hit,this.owner);
  }

  getHurtbox(){return null;}
  canBeHit(){return false;}
  bodySolid(){return false;}
  receiveHit(){return false;}
  debugLines(){return [];}
  destroy():void{this.finish(false);this.links?.destroy();super.destroy();}
}
