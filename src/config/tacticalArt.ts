import type {AssetsMeta} from './kibaFrames';
import {ENEMY_DEFS} from './enemyDefs';
import {configureProductionArt,type ProductionManifest} from './productionArt';
import {TACTICAL_KITS,enableTacticalKit} from '../ai/tacticalKits';
import {ARCHETYPES,ENEMY_ARCHETYPE} from '../ai/archetypes';
export interface TacticalManifest extends AssetsMeta {status:string;characters:ProductionManifest['characters'];effects:Record<string,{frames:string[];referenceWidth:number}>;}
export let TACTICAL_ART:TacticalManifest|undefined;
export function extendTacticalArt(m:TacticalManifest):void{if(!TACTICAL_ART)throw Error('Base tactical art must load first');TACTICAL_ART={...TACTICAL_ART,frames:{...TACTICAL_ART.frames,...m.frames},packs:{...TACTICAL_ART.packs,...m.packs},effects:{...TACTICAL_ART.effects,...m.effects},characters:{...TACTICAL_ART.characters,...m.characters}};}
export function configureTacticalArt(m:TacticalManifest):void{
 if(m.status!=='reviewed_and_integrated')return;
 for(const [id,k] of Object.entries(TACTICAL_KITS)){const c=m.characters[id];if(!c?.animations[k!.animation]||c.animations[k!.animation].frames.some(f=>!m.frames[f]))throw Error('Incomplete tactical animation '+id);}
 for(const n of ['fire','electric','frost','curse','ward','portal'])if(m.effects[n]?.frames.length!==4)throw Error('Incomplete raster effect '+n);
 configureProductionArt({...m,characters:Object.fromEntries(Object.entries(m.characters).filter(([id])=>['priest','voidGuardian','riftEcho'].includes(id)))});
 TACTICAL_ART=m;
 for(const [id,k0] of Object.entries(TACTICAL_KITS)){const id2=id as keyof typeof ENEMY_DEFS,k=k0!,d=ENEMY_DEFS[id2],a=ARCHETYPES[k.role],an=m.characters[id].animations;
  d.visual!.authoredAnimations={...d.visual!.authoredAnimations,...Object.fromEntries(Object.entries(an).map(([n,v])=>[n,v.frames]))};
  d.tactics={...d.tactics,role:a.role,preferredDistance:k.kind==='breaker'?240:k.kind==='rush'?320:k.kind==='slam'?300:570,attackPriority:a.prioridadFicha,reactionTime:a.tell*16.67};d.ai={...d.ai,cooldown:[...a.cadencia],positionTime:k.kind==='rush'?[12,28]:[28,55]};ENEMY_ARCHETYPE[id2]=k.role;
  if(id==='priest'||id==='riftEcho'){d.style='ranged';d.ranged={range:[360,820],windup:36,speed:id==='priest'?460:390,damage:5,recover:32,keep:340};d.strike=undefined;d.support=undefined;d.proj={tint:id==='priest'?0xc7eaff:0xaf70d8,size:1,label:id==='priest'?'ESCARCHA':'MALDICIÓN'};}
  if(id==='riftEcho'){d.speedX=145;d.speedY=120;d.accel=2200;d.erratic=undefined;d.blink={cooldown:520,dist:240};}
  if(id==='corrupted')d.speedX=285;
  if(id==='voidGuardian'){d.slam=undefined;d.hurtbox={x:-150,w:300,y:12,h:380};d.attack={...d.attack,startup:44,total:94};const f=an.attack.frames;d.attack.poses=[[0,f[0]],[22,f[1]],[44,f[2]],[49,f[3]]];}
  enableTacticalKit(id);
 }
}
