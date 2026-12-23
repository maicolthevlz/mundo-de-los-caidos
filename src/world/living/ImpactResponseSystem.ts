import type {Fighter} from '../../core/Fighter';
import type {Box,HitData} from '../../config/types';
import type {WorldEvent} from './types';
export type ImpactForce='LIGHT'|'MEDIUM'|'HEAVY'|'MASSIVE'|'DIVINE';
export type MassClass='LIGHT'|'NORMAL'|'HEAVY'|'GIANT'|'DIVINE';
export type ImpactElement='PHYSICAL'|'ELECTRIC'|'FIRE'|'VOID'|'WIND'|'TIME';
export type ReactionPriority='AMBIENT'|'NORMAL'|'IMPORTANT'|'CRITICAL';
type NormalizedWorldEvent=WorldEvent&Required<Pick<WorldEvent,'force'|'element'|'mass'|'sourceId'|'contactHeight'|'contact'|'priority'>>;
export const FORCE_POWER:Record<ImpactForce,number>={LIGHT:.25,MEDIUM:.45,HEAVY:.8,MASSIVE:1.2,DIVINE:1.6};
export const MASS_WEIGHT:Record<MassClass,number>={LIGHT:.65,NORMAL:1,HEAVY:1.5,GIANT:2.2,DIVINE:2};
export function actorId(f?:Fighter):string {const a=f as unknown as {cfg?:{id:string};def?:{id:string}}|undefined;return a?.cfg?.id??a?.def?.id??'WORLD';}
export function massClass(f?:Fighter):MassClass {
 const a=f as unknown as {massClass?:MassClass;isWolf?:boolean;def?:{id:string;armor?:boolean};cfg?:{id:string}}|undefined;
 if(a?.massClass)return a.massClass;
 const id=actorId(f).toLowerCase();
 if(id==='hercules')return 'GIANT';if(['thor','zeus','susanoo','buda'].includes(id))return 'DIVINE';
 if(a?.isWolf||a?.cfg?.id==='BRANN'||a?.def?.armor)return 'HEAVY';
 return /stalker|beast|hound|harpy/.test(id)?'LIGHT':'NORMAL';
}
export interface ImpactDescription {
 position:{x:number;y:number;height?:number};force:ImpactForce;element:ImpactElement;radius:number;
 source?:Fighter;sourceId?:string;target?:Fighter;mass?:MassClass;
 contact?:'BODY'|'GROUND'|'WALL';priority?:ReactionPriority;direction?:number;cameraHandled?:boolean;
}
export class ImpactResponseSystem {
 static contact(a:Box,b:Box,depth:number):{x:number;y:number;height:number}{return {x:(Math.max(a.x0,b.x0)+Math.min(a.x1,b.x1))/2,y:depth,height:(Math.max(a.b,b.b)+Math.min(a.t,b.t))/2};}
 static fromHit(source:Fighter,target:Fighter,h:HitData):ImpactDescription {
  const id=actorId(source).toLowerCase(),divine=['hercules','thor','zeus','susanoo','buda'].includes(id);
  const force:ImpactForce=h.super?'MASSIVE':divine&&h.level==='finisher'?'DIVINE':h.level==='finisher'?'MASSIVE':h.level==='heavy'?'HEAVY':h.level==='medium'?'MEDIUM':'LIGHT';
  return {position:{x:h.px,y:target.y,height:h.ground?0:h.py},force,element:h.fire?'FIRE':h.fxBlue?'ELECTRIC':id==='soren'?'VOID':'PHYSICAL',radius:force==='LIGHT'?70:force==='MEDIUM'?110:force==='HEAVY'?180:320,source,target,sourceId:actorId(source),mass:massClass(source),contact:h.ground?'GROUND':'BODY',direction:h.dir,cameraHandled:true};
 }
 static event(d:ImpactDescription):WorldEvent {
  const kind=d.element==='ELECTRIC'?'PLAYER_ELECTRIC_IMPACT':d.element==='FIRE'?'FIRE_IMPACT':d.element==='VOID'?'CHAIN_IMPACT':d.contact==='WALL'?'WALL_IMPACT':d.contact==='GROUND'?'GROUND_IMPACT':'IMPACT';
  return {kind,x:d.position.x,y:d.position.y,contactHeight:d.position.height??0,force:d.force,element:d.element,mass:d.mass??massClass(d.source),sourceId:d.sourceId??actorId(d.source),power:FORCE_POWER[d.force],radius:d.radius,source:d.source,target:d.target,contact:d.contact??'GROUND',priority:d.priority??(d.force==='DIVINE'||d.force==='MASSIVE'?'CRITICAL':d.force==='HEAVY'?'IMPORTANT':'NORMAL'),direction:d.direction??1,cameraHandled:d.cameraHandled};
 }
 static normalize(ev:WorldEvent):NormalizedWorldEvent {
  const kind=ev.kind;
  const force=ev.force??(kind==='BOSS_PHASE'||kind==='DIVINE_LANDING'?'DIVINE':kind==='ULTIMATE_IMPACT'?'MASSIVE':kind==='FOOTSTEP'?'LIGHT':kind==='IMPACT'?'MEDIUM':(ev.power??.8)>=1.2?'MASSIVE':'HEAVY');
  const id=(ev.sourceId??actorId(ev.source)).toLowerCase(),signature=kind==='BOSS_PHASE'||kind==='BOSS_CHARGE'||kind==='ULTIMATE_START'||kind==='GROUND_IMPACT'||kind==='TELEPORT_DEPART'||kind==='TELEPORT_ARRIVE';
  const identity:ImpactElement=id==='thor'||id==='zeus'||id==='herald'?'ELECTRIC':id==='susanoo'?'WIND':id==='buda'?'TIME':id==='luna_luna'?'FIRE':id==='soren'?'VOID':'PHYSICAL';
  const element=ev.element??(/ELECTRIC|DISCHARGE/.test(kind)?'ELECTRIC':/FIRE/.test(kind)?'FIRE':kind==='CHAIN_IMPACT'?'VOID':/TIME/.test(kind)?'TIME':kind==='WIND_BLAST'?'WIND':signature?identity:'PHYSICAL');
  return {...ev,force,element,mass:ev.mass??massClass(ev.source),sourceId:ev.sourceId??actorId(ev.source),contactHeight:ev.contactHeight??0,contact:ev.contact??(kind==='WALL_IMPACT'?'WALL':kind==='IMPACT'?'BODY':'GROUND'),priority:ev.priority??(force==='DIVINE'||force==='MASSIVE'?'CRITICAL':force==='HEAVY'?'IMPORTANT':'NORMAL')};
 }
}
