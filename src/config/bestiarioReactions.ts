import { extendTacticalArt, TACTICAL_ART, type TacticalManifest } from './tacticalArt';
import type { StatusId } from '../progression/types';

export type ReactionArtManifest = Omit<TacticalManifest,'characters'>;

const authoredStatus: Partial<Record<StatusId,string>> = {
  burning:'b3_burning',electrified:'b3_electrified',frozen:'b3_frozen',bound:'b3_bound',
  cursed:'b3_cursed',timeMarked:'b3_timeMarked',voidMarked:'b3_voidMarked',
};

export function configureReactionArt(art:ReactionArtManifest):void {
  if(TACTICAL_ART&&art.status==='reviewed_and_integrated')extendTacticalArt({...art,characters:{}});
}

export function authoredStatusEffect(status:StatusId):string|undefined {
  const id=authoredStatus[status];
  if(id&&TACTICAL_ART?.effects[id]?.frames.length===2)return id;
}
