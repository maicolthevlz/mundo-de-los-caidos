import {CHARACTERS,type CharId} from './characters';
import {KIBA_TECHS,type TechSet,type StrikeCfg} from './techs';
import type {AssetsMeta,FrameDef,Timeline} from './kibaFrames';
import {markProductionPlayableReady} from './productionAvailability';
import {configureBossArt} from './bossArt';
export interface PlayableProductionManifest extends AssetsMeta {status:string;characters:Record<string,{gameplayHeight:number;animations:Record<string,{frames:string[]}>}>;}
const required=['idle','walk','jump','land','combo','heavy','hit','knockdown','get_up','death','victory','super'];
const animations:Record<string,Record<string,{frames:string[]}>>={};
export function productionFrame(id:string,name:string,i:number):string|undefined{const f=animations[id]?.[name]?.frames;return f?.[Math.max(0,Math.min(f.length-1,i))];}
/** A whole reviewed delivery, rather than an alias to another actor, enables a new character. */
export function configureProductionPlayables(m:PlayableProductionManifest,built:Record<string,FrameDef>):void{
 if(m.status!=='reviewed_and_integrated')return;
 for(const [name,id] of [['luna_luna','LUNA'],['azael','AZAEL']] as const){
  const art=m.characters[name];if(!art)continue;const a=art.animations;
  for(const n of [...required,...(id==='LUNA'?['fire','time']:['void_special','intro'])])if(a[n]?.frames.length!==4||a[n].frames.some(f=>!built[f]))throw Error('Incomplete reviewed playable '+id+'/'+n);
  const alias=id==='LUNA'?'luna':'azael';
  for(const [n,an] of Object.entries(a))an.frames.forEach((f,i)=>{built[`${alias}_${n}_${String(i+1).padStart(2,'0')}`]=built[f];});
  if(id==='AZAEL')a.void_special.frames.forEach((f,i)=>{built[`azael_special_${String(i+1).padStart(2,'0')}`]=built[f];});
  const f=(n:string,i:number)=>a[n].frames[Math.max(0,Math.min(3,i))];
  const tl=(n:string,s:number,act:number):Timeline=>[[f(n,0),0],[f(n,1),Math.max(1,Math.floor(s/2))],[f(n,2),s],[f(n,3),s+act]];
  const c=CHARACTERS[id];c.idle.frames=a.idle.frames;c.walk.frames=a.walk.frames;c.jump=[f('jump',0),f('jump',1),f('jump',2),f('jump',2),f('jump',3),f('land',3)];
  const k=c.ko;Object.assign(k,{procedural:false,light:f('hit',0),heavy:f('hit',1),stagger:f('hit',2),launch:f('knockdown',0),fall:f('knockdown',1),impact:f('knockdown',2),settle:f('knockdown',3),lying:f('knockdown',3),rise:f('get_up',3),getUp:a.get_up.frames.map(fid=>({id:fid,f:8})),getUpFrames:32,hitSeq:a.hit.frames.map((fid,i)=>[fid,i*3]),impactSeq:[[f('knockdown',2),0],[f('knockdown',3),6]],dyingSeq:[[f('death',2),0],[f('death',3),7]],deadSeq:[[f('death',3),0]]});
  // Each strike has a drawn wind-up, contact pose and recovery, at its existing simulation ticks.
  for(let i=1;i<=4;i++){const attack=c.attacks['ATTACK_'+i];if(!attack)continue;const n=i===4?'heavy':'combo',contact=i===4?2:id==='LUNA'?(i===2?3:1):(i===2?2:1);attack.animation=f(n,contact);attack.poses=[f(n,0),f(n,contact)];attack.anim=[[f(n,i===2?(id==='LUNA'?2:1):0),0],[f(n,contact),attack.startup],[f(n,3),attack.startup+attack.active]];attack.visual={anticipX:0,anticipSquashY:1,strikeX:0,strikeStretchX:1,strikeRot:0,strikeLift:0,blend:0};
   attack.hitbox=id==='LUNA'?{x:20,w:i===4?180:i===2?155:125,y:i===4?45:85,h:i===4?230:155}:i===2?{x:-275,w:525,y:50,h:240}:{x:25,w:i===4?300:275,y:50,h:250};
  }
  // Shared movement and techniques retain their mechanics, but never inherit Kiba's drawings.
  const t=JSON.parse(JSON.stringify(KIBA_TECHS)) as TechSet;c.techs=t;t.run.frames=a.walk.frames;t.run.trail=id==='LUNA'?0xff6a2a:0x713a8d;t.run.speed=id==='LUNA'?760:620;
  for(const s of [t.runAtk,t.launcher,t.ground,t.air.a]){s.pose=[f('heavy',0),f('heavy',2)];s.anim=tl('heavy',s.startup,s.active);s.fx=undefined;}
  t.ground.quake=undefined;t.air.dive.pose=f('jump',2);t.air.dive.poseLand=f('land',1);t.air.dive.rot=0;
  t.grab.holdPose=f('combo',1);t.grab.reachAnim=[[f('combo',0),0],[f('combo',1),3]];t.grab.holdAnim=[[f('combo',1),0]];t.grab.holdFx=undefined;if(t.grab.strike)t.grab.strike.pose=[f('combo',0),f('combo',1)];
  for(const th of [t.grab.throwF,t.grab.throwB]){th.pose=[f('combo',0),f('combo',3)];th.fx=undefined;}
  t.victory.anim=a.victory.frames.map((fid,i)=>[fid,i*16]);t.victory.poses=[f('victory',3)];t.victory.rot=t.victory.ox=t.victory.oy=0;t.victory.fx='none';
  animations[id]=a;markProductionPlayableReady(id);
 }
 const az=m.characters.azael;if(az){configureBossArt({characters:{azael:{...az,animations:{...az.animations,special1:az.animations.void_special,special2:az.animations.void_special,ultimate:az.animations.super,getup:az.animations.get_up}},azaelFinal:{...az,animations:{...az.animations,special1:az.animations.void_special,special2:az.animations.void_special,ultimate:az.animations.super,getup:az.animations.get_up}}}} as any);}
}
