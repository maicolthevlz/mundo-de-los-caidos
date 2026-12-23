import type {AssetsMeta} from './kibaFrames';
import {ENEMY_DEFS,type EnemyId} from './enemyDefs';
export interface ProductionManifest extends AssetsMeta {status:string;characters:Record<string,{name:string;gameplayHeight:number;animations:Record<string,{frames:string[]}>}>;}
export function configureProductionArt(meta:ProductionManifest):void {
 if(meta.status!=='reviewed_and_integrated')return;
 for(const [id,art] of Object.entries(meta.characters)){
  const d=ENEMY_DEFS[id as EnemyId],a=art.animations;if(!d)continue;
  for(const name of ['idle','walk','attack','hit','knockdown','death','special'])if(!a[name]||a[name].frames.length!==4)throw Error(`Incomplete production enemy ${id}/${name}`);
  const f=a.attack.frames,start=d.attack.startup,end=start+d.attack.active;
  d.idle=a.idle.frames[0];d.walk={...d.walk,frames:a.walk.frames};d.hit={frames:a.hit.frames};
  d.attack={...d.attack,poses:[[0,f[0]],[Math.max(1,start-8),f[1]],[start,f[2]],[end,f[3]],[end+5,f[3]]]};
  if(d.rehit)d.attack.poses.push([start+d.rehit-6,a.special.frames[1]],[start+d.rehit,a.special.frames[2]],[start+d.rehit+d.attack.active,a.special.frames[3]]);
  d.attack.poses.sort((x,y)=>x[0]-y[0]);d.bodyHeight=art.gameplayHeight;
  d.visual={knockdown:a.knockdown.frames,backward:a.knockdown.frames,special:a.special.frames,specialKind:id==='ashpriest'?'ranged_attack':id==='infernal'?'heavy_attack':'special_attack',authoredAnimations:Object.fromEntries(Object.entries(a).map(([n,v])=>[n,v.frames]))};
  delete d.tint;delete d.bodyScale;delete d.crouch;d.hurtbox={...d.hurtbox,h:Math.round(art.gameplayHeight*.9)};
  if(id==='ashpriest'){d.name='Hechicera Infernal';if(d.proj)d.proj={...d.proj,tint:0xe62d4a,label:'SIGILO INFERNAL'};}
  if(id==='infernal'){d.name='Gólem Infernal';d.slam={range:300,windup:40,radius:260,damage:17,recover:40,p:.35};}
  if(id==='hellknight')d.name='Ejecutor Infernal';
 }
}
export function authoredEnemyPose(d:typeof ENEMY_DEFS[EnemyId],state:string,tick:number,special:string,z:number,vz:number,dead:boolean,moving=false,guard=false):string|undefined {
 const a=d.visual?.authoredAnimations;if(!a)return;
 const at=(n:string,i:number)=>a[n]?.[Math.min(a[n].length-1,i)];
 if(state==='IDLE'||!moving&&!guard&&['POSITION','APPROACH','RETREAT'].includes(state))return at('idle',Math.floor(tick/18)%(a.idle?.length??1));
 if(state==='DEAD')return at('death',3);
 if(state==='KNOCKDOWN'&&dead)return at('death',z>0||vz>0?Math.min(1,Math.floor(tick/7)):Math.min(3,2+Math.floor(tick/7)));
 if(d.visual?.campaignKeyframes&&state==='ATTACK'&&(special==='pounce'||special==='swoop')){const startup=special==='pounce'?d.pounce?.windup:d.swoop?.windup;if(startup!==undefined)return at('special',tick<Math.floor(startup/2)?0:tick<startup?1:z>0||vz>0||tick<startup+6?2:3);}
 if(state==='ATTACK'&&special){const startup=special==='shoot'?d.ranged?.windup:special==='strike'?d.strike?.windup:special==='slam'?d.slam?.windup:special==='dash'?d.dash?.windup:undefined;if(startup!==undefined){const n=special==='shoot'?'attack':'special',active=special==='dash'?d.dash!.dur:6;return at(n,tick<Math.floor(startup/2)?0:tick<startup?1:tick<startup+active?2:3);}}
}
