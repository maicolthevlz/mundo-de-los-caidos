import type { SfxKind } from '../core/Sfx';

/** Only activation cues: impact sounds are emitted by the actual move phases. */
export const MOVE_ACTIVATION_AUDIO: Partial<Record<string,SfxKind>> = {
  FLASH_FANG:'electricCharge', THUNDER_RISING:'electricCharge', VOLT_BREAKER:'electricCharge',
  RAIJIN_DIVE:'electricCharge', LIGHTNING_EXECUTION:'electricCharge', WRATH_OF_THE_STORM:'electricCharge',
};
export const propBreakSound=(family:string):SfxKind => /crate|wood|pallet/.test(family)?'woodBreak':/streetlamp|glass|sign|prism/.test(family)?'glassBreak':'metalBreak';
