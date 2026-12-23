import type { EnemyDef } from '../config/enemyDefs';
export type EnemyRole='melee'|'flanker'|'ranged'|'heavy'|'support'|'elite';
export interface EnemyTactics {role:EnemyRole;preferredDistance:number;aggression:number;retreatThreshold:number;flankChance:number;attackPriority:number;reactionTime:number;antiAir?:boolean}
export const ROLE_CONFIG:Record<EnemyRole,EnemyTactics>={
 melee:{role:'melee',preferredDistance:250,aggression:.62,retreatThreshold:.15,flankChance:.12,attackPriority:.45,reactionTime:250},
 flanker:{role:'flanker',preferredDistance:300,aggression:.72,retreatThreshold:.25,flankChance:.65,attackPriority:.65,reactionTime:220},
 ranged:{role:'ranged',preferredDistance:550,aggression:.5,retreatThreshold:.3,flankChance:.05,attackPriority:.6,reactionTime:380,antiAir:true},
 heavy:{role:'heavy',preferredDistance:300,aggression:.48,retreatThreshold:.08,flankChance:.03,attackPriority:.8,reactionTime:420},
 support:{role:'support',preferredDistance:650,aggression:.35,retreatThreshold:.45,flankChance:.08,attackPriority:.35,reactionTime:450},
 elite:{role:'elite',preferredDistance:330,aggression:.72,retreatThreshold:.15,flankChance:.35,attackPriority:.95,reactionTime:260,antiAir:true},
};
const ROLES:Partial<Record<EnemyDef['id'],EnemyRole>>={stalker:'flanker',beast:'flanker',widow:'flanker',hound:'flanker',nordHound:'flanker',harpy:'flanker',acolyte:'ranged',siren:'ranged',archer:'ranged',oracle:'support',priest:'support',brute:'heavy',jailer:'heavy',berserker:'heavy',sentinel:'heavy',guardian:'heavy',warden:'elite',lancer:'elite',champion:'elite',herald:'elite',custodian:'elite'};
export function tacticsFor(def:EnemyDef):EnemyTactics {const role=def.tactics?.role??ROLES[def.id]??(def.boss?'elite':'melee');return {...ROLE_CONFIG[role],...def.tactics};}
