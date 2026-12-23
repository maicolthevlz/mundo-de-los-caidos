import type {EnemyId} from '../config/enemyDefs';
import type {StatusId} from '../progression/types';
export interface TacticalKit {role:'brawler'|'rusher'|'caster'|'heavy'|'support'|'summoner';kind:'breaker'|'rush'|'hex'|'slam'|'buff'|'summon'|'volley'|'leap'|'tether'|'temporal';animation:string;fx:string;range:[number,number];windup:number;active:number;recovery:number;cooldown:number;damage:number;statuses:StatusId[];reach?:number;hitTop?:number;hitBottom?:number;}
export const TACTICAL_KITS:Partial<Record<EnemyId,TacticalKit>>={
 legionary:{role:'brawler',kind:'breaker',animation:'breaker',fx:'ward',range:[130,290],windup:24,active:5,recovery:32,cooldown:260,damage:9,statuses:['timeMarked']},
 corrupted:{role:'rusher',kind:'rush',animation:'rush',fx:'electric',range:[210,440],windup:22,active:12,recovery:38,cooldown:300,damage:7,statuses:['electrified']},
 ashpriest:{role:'caster',kind:'hex',animation:'hex',fx:'curse',range:[300,860],windup:38,active:1,recovery:30,cooldown:340,damage:5,statuses:['cursed']},
 voidGuardian:{role:'heavy',kind:'slam',animation:'special',fx:'frost',range:[220,330],windup:50,active:5,recovery:48,cooldown:360,damage:16,statuses:['frozen']},
 priest:{role:'support',kind:'buff',animation:'special',fx:'ward',range:[300,900],windup:36,active:1,recovery:28,cooldown:300,damage:0,statuses:[]},
 riftEcho:{role:'summoner',kind:'summon',animation:'special',fx:'portal',range:[320,820],windup:50,active:1,recovery:42,cooldown:420,damage:0,statuses:[]},
};
const ready=new Set<string>();
const additional:Partial<Record<EnemyId,TacticalKit>>={};
const sets:Partial<Record<EnemyId,readonly TacticalKit[]>>={};
export function registerTacticalSet(id:EnemyId,kits:readonly TacticalKit[]):void{if(!kits.length)throw Error('Empty tactical set');sets[id]=kits;registerAdditionalKit(id,kits[0]);}
export function tacticalKitOptions(id:EnemyId):readonly TacticalKit[]{const primary=tacticalKitFor(id);return primary?(sets[id]??[primary]):[];}
export function registerAdditionalKit(id:EnemyId,kit:TacticalKit):void{additional[id]=kit;ready.add(id);}
export const enableTacticalKit=(id:string)=>ready.add(id);
export const tacticalKitFor=(id:EnemyId)=>ready.has(id)?TACTICAL_KITS[id]??additional[id]:undefined;
export const projectileElement=(id:EnemyId):StatusId|undefined=>id==='ashpriest'||id==='acolyte'?'burning':id==='priest'?'frozen':id==='riftEcho'?'cursed':id==='oracle'?'electrified':undefined;
