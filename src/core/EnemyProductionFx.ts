import catalog from '../config/enemyVfxProduction.json';
import type {FxSeqDef} from './FxSequences';
import type {Fighter,WorldCtx} from './Fighter';
import type {MandoFx} from './FxPlayer';
import type {HitData} from '../config/types';
import { energyEffect, energySparks, enemyEnergyRamp, powerAnchor, rgbEnergy } from '../vfx/ReactiveEnergy';
import { phase4Rim } from '../vfx/Phase4Fx';

export interface EnemyFxProfile {
  anchor:'hand'|'weapon'; normal:string; projectile:string;
  ground?:string; strike?:string; zone?:string; summon?:string; buff?:string; pulse?:string;charge?:string;guard?:string;
}
export const ENEMY_PRODUCTION_FX=catalog.definitions as unknown as Record<string,FxSeqDef>;
export const ENEMY_PROFILES=catalog.profiles as Record<string,EnemyFxProfile>;
export function enemyFxFamilies(id:string):string[]{
  const p=ENEMY_PROFILES[id];return p?[...new Set(Object.entries(p).filter(([key])=>key!=='anchor').map(([,value])=>value))]:[];
}

/** Event-driven phases; one actor's windup never releases a damaging-looking stroke by itself. */
export class EnemyAttackVfx {
  private chargeHandle?:MandoFx;
  private strokeHandle?:MandoFx;
  private layeredCharge?:ReturnType<typeof energyEffect>;
  constructor(private world:WorldCtx,private actor:Fighter,readonly id:string){}
  get profile():EnemyFxProfile|undefined{return ENEMY_PROFILES[this.id];}
  available(family=this.profile?.normal):boolean{return !!family&&!!this.world.fx?.disponible(family);}
  origin():{x:number;y:number}|null {
    this.actor.syncVfxPose();return this.actor.socket(this.profile?.anchor??'hand');
  }
  charge(frames:number):boolean {
    const ramp=enemyEnergyRamp(this.id);
    this.layeredCharge?.cancel();
    if(ramp){
      this.layeredCharge=energyEffect(this.world,{shape:'sigil',ramp,anchor:powerAnchor(this.actor,this.profile?.anchor),
        depth:this.actor.y+18,start:0,end:3,durationMs:Math.max(1,frames)*1000/60,size:.67});
      if(this.layeredCharge)return true;
    }
    const p=this.profile,family=p?.charge??p?.normal;if(!p||!family||!this.available(family))return false;
    this.chargeHandle?.parar();this.actor.syncVfxPose();
    this.chargeHandle=this.world.fx!.attach(family,this.actor,{anchor:p.charge?'chest':p.anchor,phase:'spawn',phaseOnly:true,durationMs:Math.max(1,frames)*1000/60,depth:this.actor.y+18});
    return true;
  }
  endCharge():void{
    this.layeredCharge?.cancel();this.layeredCharge=undefined;
    this.chargeHandle?.parar();this.chargeHandle=undefined;
  }
  release(kind:'normal'|'ground'|'pulse'='normal',frames=6,point?:{x:number;y:number},scale=1):boolean {
    this.endCharge();
    const ramp=enemyEnergyRamp(this.id);
    if(ramp){
      const source=point??powerAnchor(this.actor,this.profile?.anchor)();
      if(source&&energyEffect(this.world,{shape:kind==='ground'?'pillar':kind==='pulse'?'sigil':ramp==='enemyStorm'?'bolt':'crescent',
        ramp,anchor:()=>source,depth:this.actor.y+15,facing:this.actor.facing,size:scale,start:3}))return true;
    }
    const p=this.profile,family=p?.[kind]??(kind==='ground'?p?.normal:kind==='pulse'?p?.strike:undefined);if(!p||!family||!this.available(family))return false;
    this.strokeHandle?.soltar();this.actor.syncVfxPose();
    const grounded=kind!=='normal'&&(!!p[kind]||kind==='pulse'&&family===p.strike),at=point??{x:this.actor.x,y:this.actor.y};
    const opts={phase:'loop' as const,maxLoops:Math.max(1,Math.min(8,Math.ceil(frames/9))),facing:this.actor.facing,depth:this.actor.y+(kind==='pulse'?4:18),scale};
    this.strokeHandle=grounded?this.world.fx!.play(family,at.x,at.y,{...opts,anchor:'ground'}):this.world.fx!.attach(family,this.actor,{...opts,anchor:p.anchor,followMs:Math.max(1,frames)*1000/60});
    return true;
  }
  impact(victim:Fighter,hit:HitData):boolean {
    this.strokeHandle?.soltar();this.strokeHandle=undefined;
    const box=victim.getHurtbox();
    const x=box?Math.max(box.x0,Math.min(box.x1,hit.px)):victim.x;
    const height=box?Math.max(box.b,Math.min(box.t,hit.py)):hit.py;
    const ramp=enemyEnergyRamp(this.id);
    if(ramp){
      const point={x,y:victim.y-height};
      if(energyEffect(this.world,{shape:'burst',ramp,anchor:()=>point,depth:victim.y+24,start:3,size:1.04})){
        this.world.effects.light(x,point.y,238,.56,180,rgbEnergy(ramp,2));
        energySparks(this.world,point,victim.y+26,ramp,10);
        phase4Rim(this.actor,rgbEnergy(ramp,2),120,hit.dir);
        phase4Rim(victim,rgbEnergy(ramp,1),160,-hit.dir);
        return true;
      }
    }
    const family=this.profile?.normal;if(!family||!this.available(family))return false;
    this.world.fx!.play(family,x,victim.y-height,{phase:'impact',facing:this.actor.facing,depth:victim.y+24,groundY:victim.y,holdMs:hit.hitstop*1000/60});
    return true;
  }
  stop():void{this.endCharge();this.strokeHandle?.soltar();this.strokeHandle=undefined;}
}
