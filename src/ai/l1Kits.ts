import type {EnemyId} from '../config/enemyDefs';
import type {TacticalKit} from './tacticalKits';
/** Additional attacks; the existing normals, jumps, guards and boss kit remain. */
export const L1_KITS:Partial<Record<EnemyId,TacticalKit>>={
 demon:{role:'brawler',kind:'breaker',animation:'power_strike',fx:'crush',range:[150,260],windup:28,active:5,recovery:34,cooldown:400,damage:11,statuses:[],hitTop:360,hitBottom:80},
 stalker:{role:'rusher',kind:'rush',animation:'ash_rush',fx:'ashslash',range:[260,460],windup:26,active:14,recovery:34,cooldown:360,damage:8,statuses:[],hitTop:340,hitBottom:100},
 beast:{role:'rusher',kind:'rush',animation:'feral_rush',fx:'ashslash',range:[230,440],windup:30,active:14,recovery:40,cooldown:380,damage:10,statuses:['slowed']},
 acolyte:{role:'caster',kind:'hex',animation:'ember_seal',fx:'ashsigil',range:[360,820],windup:42,active:1,recovery:32,cooldown:420,damage:4,statuses:['burning']},
 brute:{role:'heavy',kind:'slam',animation:'seismic_crush',fx:'crush',range:[240,330],windup:54,active:5,recovery:52,cooldown:400,damage:17,statuses:[]},
 warden:{role:'support',kind:'buff',animation:'ash_command',fx:'ashsigil',range:[280,850],windup:40,active:1,recovery:34,cooldown:420,damage:0,statuses:[]},
 widow:{role:'rusher',kind:'rush',animation:'cursed_lunge',fx:'ashslash',range:[260,440],windup:30,active:12,recovery:34,cooldown:360,damage:7,statuses:['cursed']},
 jailer:{role:'heavy',kind:'breaker',animation:'chain_sweep',fx:'ashslash',range:[180,300],windup:38,active:6,recovery:42,cooldown:400,damage:12,statuses:['slowed'],reach:330,hitTop:340,hitBottom:100},
 siren:{role:'caster',kind:'volley',animation:'ash_volley',fx:'ashsigil',range:[360,850],windup:44,active:1,recovery:38,cooldown:420,damage:5,statuses:['cursed']},
};
