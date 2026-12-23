import type {WorldEvent,WorldEventKind} from './types';
import {ImpactResponseSystem,type ImpactDescription,actorId,massClass} from './ImpactResponseSystem';
export interface WorldReactionHost {
 visible(x:number,radius:number):boolean;
 light(ev:WorldEvent,color:number):void;
 debris(ev:WorldEvent,color:number,scar:boolean):void;
 props(ev:WorldEvent):void;
 environment(ev:WorldEvent):void;
 enemies(ev:WorldEvent):void;
 audio(ev:WorldEvent):void;
 micro?(ev:WorldEvent):void;
}
type Response={color:number;cooldown:number;scar?:boolean;props?:boolean;debris?:boolean};
export const WORLD_RESPONSES:Record<WorldEventKind,Response>={
 PLAYER_ELECTRIC_IMPACT:{color:0x79caff,cooldown:180,scar:true,props:true,debris:true},
 FIRE_IMPACT:{color:0xff874b,cooldown:240,scar:true,props:true,debris:true},
 CHAIN_IMPACT:{color:0xb16ba7,cooldown:250,props:true,debris:true},
 HEAVY_IMPACT:{color:0xddb790,cooldown:300,props:true,debris:true},
 WALL_IMPACT:{color:0xc6c1af,cooldown:350,scar:true,debris:true},
 GROUND_IMPACT:{color:0xb7a48e,cooldown:350,scar:true,debris:true},
 ULTIMATE_START:{color:0xa4d5ff,cooldown:1600,props:true},
 PROP_DESTROYED:{color:0xffc080,cooldown:200,scar:true,debris:true},
 ELITE_DEFEATED:{color:0xad8792,cooldown:600},
 BOSS_PHASE:{color:0xe2ca98,cooldown:2000,scar:true,props:true,debris:true},
 ENEMY_ENTRY:{color:0xaaa6b6,cooldown:350,debris:true},
 ENCOUNTER_START:{color:0xba9e87,cooldown:1000},ENCOUNTER_CLEAR:{color:0xa6b7ae,cooldown:1000},
 IMPACT:{color:0xbeb5ac,cooldown:100},FOOTSTEP:{color:0xaaa6a0,cooldown:70},HEAVY_LANDING:{color:0xbaa38b,cooldown:400,props:true},DIVINE_LANDING:{color:0xe8dbb2,cooldown:500,props:true},
 ELECTRIC_DISCHARGE:{color:0xa8dcff,cooldown:300},FIRE_BLAST:{color:0xff9b50,cooldown:300,props:true},TIME_STOP:{color:0xcfc7aa,cooldown:300},TIME_RESUME:{color:0xcfc7aa,cooldown:300},TIME_SLOW:{color:0xcfc7aa,cooldown:300},WIND_BLAST:{color:0xc0ded8,cooldown:250,props:true},
 TRANSFORMATION_START:{color:0x87ccff,cooldown:1200,props:true},TRANSFORMATION_COMPLETE:{color:0xa4deff,cooldown:1200,props:true},BOSS_CHARGE:{color:0xbde2ff,cooldown:1000,props:true},ULTIMATE_WINDUP:{color:0xa4d5ff,cooldown:1000},ULTIMATE_IMPACT:{color:0xbfe4ff,cooldown:350,props:true},TELEPORT_DEPART:{color:0xe9f5ff,cooldown:180},TELEPORT_ARRIVE:{color:0xe9f5ff,cooldown:180},PERFECT_DODGE:{color:0xbde6ff,cooldown:300},
};
/** A bounded semantic event bus. No damage or hitstop is applied here. */
export class WorldReactionSystem {
 private queue:WorldEvent[]=[];private clock=0;private cooldowns=new Map<string,number>();
 readonly recent:WorldEventKind[]=[];processed=0;dropped=0;
 constructor(private host:WorldReactionHost){}
 emitImpact(impact:ImpactDescription):void {this.emit(ImpactResponseSystem.event(impact));}
 private priority(ev:WorldEvent):number {return ev.priority==='CRITICAL'||ev.kind==='BOSS_PHASE'||ev.kind==='ULTIMATE_IMPACT'?3:ev.priority==='IMPORTANT'||ev.force==='MASSIVE'||ev.force==='DIVINE'?2:ev.priority==='AMBIENT'||ev.kind==='FOOTSTEP'?0:1;}
 emit(ev:WorldEvent):void {
  if(!Number.isFinite(ev.x)||!Number.isFinite(ev.y))return;
  ev=ImpactResponseSystem.normalize(ev);
  if(this.queue.length>=64){const low=this.queue.findIndex(e=>this.priority(e)<this.priority(ev));if(low<0){this.dropped++;return;}this.queue.splice(low,1);this.dropped++;}this.queue.push(ev);if(this.priority(ev)>1)this.queue.sort((a,b)=>this.priority(b)-this.priority(a));
 }
 update(dt:number):void {
  this.clock+=dt;let budget=4;
  while(budget-->0&&this.queue.length){const ev=this.queue.shift()!,r=WORLD_RESPONSES[ev.kind];
   const key=ev.kind+':'+Math.floor(ev.x/300)+':'+Math.floor(ev.y/150);
   if((this.cooldowns.get(key)??-1)>this.clock||!this.host.visible(ev.x,ev.radius??600)){this.dropped++;continue;}
   this.cooldowns.set(key,this.clock+r.cooldown);this.processed++;this.recent.push(ev.kind);if(this.recent.length>8)this.recent.shift();
   const source=ev.source as unknown as {cfg?:{id:string};def?:{id:string}}|undefined;
   const color=source?.cfg?.id==='SOREN'?0xb16ba7:source?.def?.id==='zeus'?0xeaf5ff:source?.def?.id==='thor'?0xcceaff:r.color;
   const quiet=ev.sourceId?.toLowerCase()==='buda'&&(ev.kind==='BOSS_PHASE'||ev.kind==='BOSS_CHARGE');
   this.host.enemies(ev);this.host.environment(ev);
   // Small hits/encounter state never flash the entire screen.
   if(!quiet&&!ev.kind.startsWith('ENCOUNTER')&&ev.kind!=='ENEMY_ENTRY'&&(!this.host.micro||ev.kind==='BOSS_PHASE'||ev.force==='DIVINE'||ev.force==='MASSIVE'||ev.element==='ELECTRIC'&&ev.force!=='LIGHT'))this.host.light(ev,color);
   if(this.host.micro)this.host.micro(ev);else if(r.debris||r.scar)this.host.debris(ev,color,!!r.scar);
   if(!quiet&&r.props&&(!this.host.micro||ev.force!=='LIGHT'&&ev.force!=='MEDIUM'))this.host.props(ev);this.host.audio(ev);
  }
  if(this.cooldowns.size>128)for(const [k,until] of this.cooldowns)if(until<this.clock)this.cooldowns.delete(k);
 }
 get pending():number{return this.queue.length;}
 clear():void {this.queue=[];this.cooldowns.clear();this.recent.length=0;}
}
