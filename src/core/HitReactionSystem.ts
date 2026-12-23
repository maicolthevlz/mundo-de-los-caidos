import type { Fighter } from './Fighter';
import type { HitData } from '../config/types';
import { impactMaterial } from '../world/living/materials';
import type { ImpactMaterial } from '../world/living/types';
export type HitReactionKind='light'|'medium'|'heavy'|'electric'|'fire'|'knockback'|'launcher'|'ground'|'wall';
export interface HitReaction {kind:HitReactionKind;material:ImpactMaterial;until:number;strength:number}
/** Classification shared by visuals and material audio; existing combat physics owns damage/hitstop. */
export class HitReactionSystem {
 static classify(h:HitData,target:Fighter):HitReaction {
  const kind:HitReactionKind=h.ground?'ground':h.fxBlue?'electric':h.fire?'fire':h.knockbackY>250?'launcher':h.knockdown?'knockback':h.level==='finisher'?'heavy':h.level;
  return {kind,material:impactMaterial(target),until:12,strength:h.level==='light'?.35:h.level==='medium'?.55:1};
 }
 static apply(h:HitData,target:Fighter):HitReaction { const r=this.classify(h,target);target.hitReaction=r;return r; }
}
