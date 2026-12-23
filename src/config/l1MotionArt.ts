import type {TacticalManifest} from './tacticalArt';
import {ENEMY_DEFS,type EnemyId} from './enemyDefs';
import {L1_KITS} from '../ai/l1Kits';
/** Replace only reviewed locomotion/normal attack drawings; timings and powers stay intact. */
export function configureL1Motion(m:TacticalManifest):void{
 if(m.status!=='reviewed_and_integrated')return;
 for(const id of Object.keys(L1_KITS))for(const name of ['walk','attack']){const f=m.characters[id]?.animations[name]?.frames;if(f?.length!==4||f.some(id=>!m.frames[id]))throw Error('Incomplete L1 motion '+id+'/'+name);}
 for(const [id,c] of Object.entries(m.characters)){
  const d=ENEMY_DEFS[id as EnemyId],a=c.animations,w=a.walk.frames,f=a.attack.frames;if(!d?.visual)throw Error('Missing established enemy '+id);
  const start=d.attack.startup,end=start+d.attack.active;
  const poses:[number,string][]=[[0,f[0]],[Math.floor(start/2),f[1]],[start,f[2]],[end,f[3]]];
  if(d.rehit)poses.push([start+d.rehit-6,f[1]],[start+d.rehit,f[2]],[start+d.rehit+d.attack.active,f[3]]);
  d.walk={...d.walk,frames:w};d.idle=a.idle?.frames[0]??w[0];d.attack={...d.attack,poses:poses.sort((a,b)=>a[0]-b[0])};
  d.visual={...d.visual,authoredNormal:true,impactFrame:f[2],guardPose:w[0],authoredAnimations:{...d.visual.authoredAnimations,...Object.fromEntries(Object.entries(a).map(([n,v])=>[n,v.frames]))}};
 }
}
