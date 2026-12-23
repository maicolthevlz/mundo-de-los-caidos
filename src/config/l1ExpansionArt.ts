import {ENEMY_DEFS,type EnemyId} from './enemyDefs';
import {extendTacticalArt,type TacticalManifest} from './tacticalArt';
import {L1_KITS} from '../ai/l1Kits';
import {registerAdditionalKit} from '../ai/tacticalKits';
export function configureL1Expansion(m:TacticalManifest):void{
 if(m.status!=='reviewed_and_integrated')return;
 for(const [id,k] of Object.entries(L1_KITS)){const f=m.characters[id]?.animations[k!.animation]?.frames;if(f?.length!==4||f.some(id=>!m.frames[id]))throw Error('Incomplete L1 ability '+id);}
 for(const name of ['ashslash','crush','ashsigil'])if(m.effects[name]?.frames.length!==4)throw Error('Missing L1 raster VFX '+name);
 extendTacticalArt(m);
 for(const [id,k0] of Object.entries(L1_KITS)){const key=id as EnemyId,k=k0!,d=ENEMY_DEFS[key];
  if(!d.visual)throw Error('Missing original L1 visual contract '+id);
  d.visual.authoredAnimations={...d.visual.authoredAnimations,[k.animation]:m.characters[id].animations[k.animation].frames};
  // This is an extra action. Preserve the established movement, role, normal attacks and physique.
  registerAdditionalKit(key,k);
 }
}
