import {SOREN_CONFIG} from './characters';
import {SOREN_TECHS} from './techs';
import {sorenContactTimeline,sorenFrame,SOREN_ART,type SorenManifest} from './sorenArt';
import type {FrameDef,Timeline} from './kibaFrames';
const legacyHurtbox=SOREN_CONFIG.hurtbox;

/** Only a complete, reviewed PNG delivery replaces the playable Soren. */
export function configureCanonicalSoren(meta:SorenManifest,built:Record<string,FrameDef>):void {
 if(meta.status!=='reviewed_and_integrated')return;
 const names=['idle','walk','run','jump','fall','land','basic_combo','heavy_attack','run_attack','launcher','air_attack','ground_attack','hit','heavy_hit','knockdown','get_up','death','grab','throw','victory','void_chain_pull','crimson_maelstrom','ultimate'];
 if(names.some(n=>!meta.animations[n]||meta.animations[n].frames.length<4||meta.animations[n].frames.some(id=>!built[id])))throw Error('Incomplete canonical Soren delivery');
 SOREN_ART.animations=meta.animations;const c=SOREN_CONFIG,g=SOREN_TECHS;
 // Keep the existing body combat profiles when canonical texture IDs replace aliases.
 const hurtPose:Record<string,string[]>={basic_combo:['soren_attack_1','soren_attack_2','soren_attack_3','soren_attack_5'],heavy_attack:['soren_attack_1','soren_attack_3','soren_attack_6','soren_attack_4'],jump:['soren_jump_1','soren_jump_2','soren_jump_3','soren_jump_3'],fall:['soren_jump_4','soren_jump_4','soren_jump_5','soren_jump_5','soren_jump_5','soren_jump_6'],land:['soren_jump_6'],run_attack:['soren_attack_4','soren_attack_4','soren_attack_6'],launcher:['soren_attack_1','soren_attack_1','soren_attack_3'],air_attack:['soren_jump_3'],ground_attack:['soren_attack_2','soren_attack_2','soren_attack_2','soren_attack_3'],void_chain_pull:['soren_pull_1'],crimson_maelstrom:['soren_mael_1']};
 c.hurtbox=(id)=>{const m=/^sc_soren_(.+)_(\d+)$/.exec(id),a=m&&hurtPose[m[1]];return legacyHurtbox(a?a[Math.min(a.length-1,Number(m![2])-1)]:id);};
 for(const [old,id] of Object.entries(meta.aliases))built[old]=built[id];
 c.idle.frames=meta.animations.idle.frames;c.idle.durations=meta.animations.idle.durations??meta.animations.idle.frames.map(()=>20);c.idle.breathe=0;c.walk.frames=meta.animations.walk.frames;g.run.frames=meta.animations.run.frames;
 c.jump=['jump','jump','jump','fall','fall','land'].map((n,i)=>sorenFrame(n,[0,2,4,1,4,3][i])!) as typeof c.jump;
 // Three paired strikes, then the existing fourth finisher gets dedicated heavy art.
 // In the four-pose master, frame03 is the retracted wind-up. It must not
 // be held as contact while a forward hitbox is active. Use its existing
 // extended punch for the second strike; all damage/cancel ticks stay fixed.
 for(let i=1;i<=3;i++){const four=meta.animations.basic_combo.frames.length===4,a=c.attacks['ATTACK_'+i],p=sorenFrame('basic_combo',four?(i===2?2:0):(i-1)*2)!,hit=sorenFrame('basic_combo',four?(i===2?1:i):(i-1)*2+1)!;a.animation=hit;a.poses=[p,hit];a.anim=[[p,0],[hit,a.startup],[p,a.startup+a.active+Math.floor(a.recovery*.6)]];}
 const heavy=c.attacks.ATTACK_4;heavy.anim=sorenContactTimeline('heavy_attack',heavy.startup,heavy.active,heavy.recovery);heavy.animation=sorenFrame('heavy_attack',meta.animations.heavy_attack.frames.length===4?2:3)!;
 for(const [name,move] of [['run_attack',g.runAtk],['launcher',g.launcher],['ground_attack',g.ground],['air_attack',g.air.a]] as const){move.anim=sorenContactTimeline(name,move.startup,move.active,move.recovery);move.fx=undefined;}
 const timeline=(n:string,at:number[]):Timeline=>at.map((t,i)=>[sorenFrame(n,i)!,t]);
 Object.assign(c.ko,{procedural:false,light:sorenFrame('hit',0),heavy:sorenFrame('heavy_hit',0),stagger:sorenFrame('heavy_hit',2),launch:sorenFrame('knockdown',1),fall:sorenFrame('knockdown',2),impact:sorenFrame('knockdown',3),settle:sorenFrame('knockdown',4),lying:sorenFrame('knockdown',5),rise:sorenFrame('get_up',5),kneel:sorenFrame('get_up',3),hitSeq:timeline('hit',[0,2,4,7,10,14]),impactSeq:timeline('knockdown',[0,2,4,6,10,15]),dyingSeq:timeline('death',[0,2,4,7,11,16]),deadSeq:[[sorenFrame('death',5)!,0]],getUp:meta.animations.get_up.frames.map((id,i)=>({id,f:[4,4,5,5,5,5][i]})),getUpFrames:28});
 g.grab.reachAnim=timeline('grab',[0,2,4,6,8,10]);g.grab.holdPose=sorenFrame('grab',5)!;g.grab.holdAnim=[[sorenFrame('grab',4)!,0],[sorenFrame('grab',5)!,1]];g.grab.holdFx=undefined;
 g.grab.throwF.pose=[sorenFrame('throw',0)!,sorenFrame('throw',3)!];g.grab.throwB.pose=g.grab.throwF.pose;g.grab.throwF.fx=g.grab.throwB.fx=undefined;
 g.victory.anim=timeline('victory',[0,14,28,44,64,88]);g.victory.poses=[sorenFrame('victory',5)!];g.victory.rot=g.victory.ox=g.victory.oy=0;
 c.specials.super1='SOREN_ULTIMATE';
}
