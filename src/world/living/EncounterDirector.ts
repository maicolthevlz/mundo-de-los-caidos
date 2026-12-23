import {ENEMY_DEFS,EnemyId} from '../../config/enemyDefs';
import {EnemyRole,tacticsFor} from '../../ai/roles';
export interface EncounterPolicy {
 enemyBudget?:number; maxConcurrent?:number;
 roleLimits?:Partial<Record<EnemyRole,number>>;
 spawnRules?:{spacingFrames?:number};
 waveRules?:{preserveAuthoredComposition?:true;betweenFrames?:number;clearDelayFrames?:number};
}
export interface EncounterMember {def:{id?:string};dead:boolean}
const COST:Record<EnemyRole,number>={melee:1,flanker:2,ranged:2,heavy:3,support:2,elite:4};
/** Admission policy for the existing authored wave queue, not a second wave scheduler. */
export class EncounterDirector {
 policy:EncounterPolicy={}; budget=0; spent=0; counts:Partial<Record<EnemyRole,number>>={};
 private lastSpawn=-999;
 configure(policy:EncounterPolicy|undefined,cap:number):void {
  this.policy={maxConcurrent:cap,roleLimits:{ranged:1,support:1,heavy:2,elite:1},...policy};
  this.policy.roleLimits={ranged:1,support:1,heavy:2,elite:1,...policy?.roleLimits};
  this.budget=Math.max(4,policy?.enemyBudget??cap*2);this.lastSpawn=-999;
 }
 canSpawn(kind:EnemyId,live:readonly EncounterMember[],tick:number):boolean {
  this.counts={};this.spent=0;
  const alive=live.filter(e=>!e.dead);
  for(const e of alive){const d=ENEMY_DEFS[e.def.id as EnemyId];if(!d)continue;const role=tacticsFor(d).role;this.counts[role]=(this.counts[role]??0)+1;this.spent+=COST[role];}
  const role=tacticsFor(ENEMY_DEFS[kind]).role;
  if(alive.length>=(this.policy.maxConcurrent??4))return false;
  if(tick-this.lastSpawn<(this.policy.spawnRules?.spacingFrames??18))return false;
  // Always allow one authored actor in an empty arena: bad caps cannot softlock a wave.
  if(!alive.length)return true;
  return this.spent+COST[role]<=this.budget&&(this.counts[role]??0)<Math.max(1,this.policy.roleLimits?.[role]??99);
 }
 admitted(tick:number):void {this.lastSpawn=tick;}
}
