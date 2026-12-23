import type { Fighter } from '../core/Fighter';
import type { Enemy } from '../entities/Enemy';
import { tacticsFor } from './roles';
import type { WorldEvent } from '../world/living/types';

/** Short-lived observations of visible actions; never reads player input. */
export class EnemyCoordinationSystem {
 private jumps:number[]=[];
 private airborne=false;
 private time=0;
 private roster:readonly Enemy[]=[];
 private reactions=new WeakMap<Enemy,{until:number;x:number;y:number}>();
 jumpPressure=0;farPressure=false;heavyAttacking=false;elitePreparing=false;alone=false;
 update(roster:readonly Enemy[],player:Fighter):void {
  this.time++;this.roster=roster;
  const air=player.z>30;
  if(air&&!this.airborne)this.jumps.push(this.time);
  this.airborne=air;this.jumps=this.jumps.filter(t=>this.time-t<300);
  this.jumpPressure=Math.min(1,this.jumps.length/3);
  const alive=roster.filter(e=>!e.dead);this.alone=alive.length===1;
  this.farPressure=!!alive.length&&Math.min(...alive.map(e=>Math.abs(e.x-player.x)))>500;
  this.heavyAttacking=alive.some(e=>tacticsFor(e.def).role==='heavy'&&e.state==='ATTACK');
  this.elitePreparing=alive.some(e=>tacticsFor(e.def).role==='elite'&&e.state==='ATTACK'&&e.stateFrame<e.def.attack.startup);
 }
 protectedPosition(e:Enemy,player:Fighter):number|undefined {
  if(!['support','ranged'].includes(tacticsFor(e.def).role))return;
  // Cover on the opposite side would send a caster straight through the player's body.
  const cover=this.roster.filter(o=>o!==e&&!o.dead&&(o.x-player.x)*(e.x-player.x)>0&&tacticsFor(o.def).role==='heavy').sort((a,b)=>Math.abs(a.x-e.x)-Math.abs(b.x-e.x))[0];
  if(cover)return cover.x+Math.sign(cover.x-player.x||1)*200;
 }
 onEvent(ev:WorldEvent):void {
  if(!['ULTIMATE_START','ELITE_DEFEATED','HEAVY_IMPACT'].includes(ev.kind))return;
  for(const e of this.roster){
   if(e.dead||e.def.boss||Math.hypot(e.x-ev.x,(e.y-ev.y)*2)>(ev.radius??650))continue;
   const role=tacticsFor(e.def).role;
   if(ev.kind==='HEAVY_IMPACT'&&role!=='support')continue;
   this.reactions.set(e,{until:this.time+(ev.kind==='ULTIMATE_START'?24:18),x:ev.x,y:ev.y});
  }
 }
 reaction(e:Enemy):{vx:number;vy:number}|null {
  const r=this.reactions.get(e);if(!r||r.until<this.time)return null;
  if(e.state==='ATTACK'&&e.stateFrame>=e.def.attack.startup)return null;
  return {vx:Math.sign(e.x-r.x||e.side)*120,vy:Math.sign(e.y-r.y)*35};
 }
}
