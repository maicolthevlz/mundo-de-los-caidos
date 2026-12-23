import type Phaser from 'phaser';
import type {AssetsMeta,FrameDef} from './kibaFrames';
import {texKey} from './kibaFrames';
import {ENEMY_DEFS,type EnemyId} from './enemyDefs';
import raw from './l1RecoveryAssets.json';
export interface RecoveryManifest extends AssetsMeta {status:string;characters:Record<string,{gameplayHeight:number;sharedDisplayScale:number;animations:{fall:{frames:string[]};getup:{frames:string[]}}}>;}
export const L1_RECOVERY=raw as unknown as RecoveryManifest;
export function loadL1Recovery(scene:Phaser.Scene, enemies?:ReadonlySet<string>):void {
 if(L1_RECOVERY.status!=='reviewed_and_integrated')return;
 for(const [id,f] of Object.entries(L1_RECOVERY.frames))if((!enemies||enemies.has(f.pack.split('_')[1]))&&!scene.textures.exists(texKey(id)))scene.load.image(texKey(id),new URL(import.meta.env.BASE_URL+'assets/game/'+f.file,document.baseURI).href);
}
/** Install only during Level 1; restore the previous definition on shutdown, including training behavior. */
export function installL1Recovery(scene:Phaser.Scene,frames:Record<string,FrameDef>,deferred=false):()=>void {
 if(L1_RECOVERY.status!=='reviewed_and_integrated')return ()=>{};
 const saved:{id:EnemyId;before:typeof ENEMY_DEFS[EnemyId]['visual'];installed:typeof ENEMY_DEFS[EnemyId]['visual']}[]=[];
 const owned=new Map<string,FrameDef>();
 for(const [id,f] of Object.entries(L1_RECOVERY.frames)){
  if(!deferred&&!scene.textures.exists(texKey(id)))throw Error('Missing native L1 recovery '+id);
  const def:FrameDef={tex:texKey(id),pivotX:f.px,pivotY:f.py,scale:f.displayScale!,pack:f.pack,width:f.w};owned.set(id,def);frames[id]=def;
 }
 for(const [id,c] of Object.entries(L1_RECOVERY.characters)){
  const d=ENEMY_DEFS[id as EnemyId];if(!d?.visual||!['demon','stalker','beast','acolyte','brute','warden','widow','jailer','siren'].includes(id))throw Error('Invalid L1 recovery enemy '+id);
  const fall=c.animations.fall.frames,getup=c.animations.getup.frames;
  if(fall.length!==4||getup.length!==4||[...fall,...getup].some(id=>!owned.has(id)))throw Error('Incomplete L1 recovery '+id);
  const previous=d.visual;d.visual={...previous,knockdown:fall,backward:fall,getup,authoredAnimations:{...previous.authoredAnimations,getup}};
  saved.push({id:id as EnemyId,before:previous,installed:d.visual});
 }
 return ()=>{
  for(const s of saved)if(ENEMY_DEFS[s.id].visual===s.installed)ENEMY_DEFS[s.id].visual=s.before;
  for(const [id,frame] of owned){if(frames[id]===frame)delete frames[id];if(scene.textures.exists(texKey(id)))scene.textures.remove(texKey(id));}
 };
}
