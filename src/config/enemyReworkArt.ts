import {ENEMY_DEFS,type EnemyId} from './enemyDefs';
import {configureProductionArt} from './productionArt';
import {extendTacticalArt,type TacticalManifest} from './tacticalArt';
import {REWORK_KITS} from '../ai/reworkKits';
import {registerTacticalSet} from '../ai/tacticalKits';
import {ENEMY_ARCHETYPE} from '../ai/archetypes';
export function configureEnemyRework(m:TacticalManifest):void{
 if(m.status!=='reviewed_and_integrated')return;
 for(const id of Object.keys(REWORK_KITS))for(const name of ['idle','walk','attack','attack2','special','hit','knockdown','getup','death','ready']){const f=m.characters[id]?.animations[name]?.frames;if(f?.length!==4||f.some(id=>!m.frames[id]))throw Error('Incomplete new enemy '+id+'/'+name);}
 configureProductionArt(m);extendTacticalArt(m);
 for(const [id,kits] of Object.entries(REWORK_KITS)){
  const d=ENEMY_DEFS[id as EnemyId],a=m.characters[id].animations;d.visual!.getup=a.getup.frames;d.visual!.authoredNormal=true;d.visual!.impactFrame=a.attack.frames[2];d.visual!.guardPose=a.idle.frames[0];
  d.tactics={...d.tactics,role:id==='glacialRaider'?'flanker':id==='crimsonWarlock'?'support':'ranged',preferredDistance:id==='glacialRaider'?340:590,reactionTime:id==='glacialRaider'?350:600,attackPriority:id==='glacialRaider'?.7:.55,aggression:id==='glacialRaider'?.7:.42};
  registerTacticalSet(id as keyof typeof REWORK_KITS,kits);ENEMY_ARCHETYPE[id as EnemyId]=id==='glacialRaider'?'rusher':id==='crimsonWarlock'?'support':'summoner';
 }
}
