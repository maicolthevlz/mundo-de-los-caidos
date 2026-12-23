export interface BossDecisionConfig {closeRange:number;mediumRange:number;farRange:number;recentAttackMemory:number}
export const BOSS_DECISION:BossDecisionConfig={closeRange:200,mediumRange:420,farRange:800,recentAttackMemory:3};
export function bossRange(distance:number,cfg:BossDecisionConfig=BOSS_DECISION):'close'|'medium'|'far' {return distance<cfg.closeRange?'close':distance<cfg.mediumRange?'medium':'far';}
/** Authored distance weights remain authoritative. Intentional chained moves bypass this choice. */
export function chooseBossAttack(weights:[string,number][],recent:readonly string[],random=Math.random):string {
 let allowed=weights.filter(([,w])=>w>0);
 const last=recent[recent.length-1];
 if(allowed.some(([id])=>id!==last))allowed=allowed.filter(([id])=>id!==last);
 const weighted=allowed.map(([id,w])=>[id,w*(recent.includes(id)?.55:1)] as [string,number]);
 if(!weighted.length)throw new Error('Boss has no valid authored attacks');
 let r=random()*weighted.reduce((sum,[,w])=>sum+w,0);
 for(const [id,w] of weighted)if((r-=w)<=0)return id;return weighted[weighted.length-1][0];
}
