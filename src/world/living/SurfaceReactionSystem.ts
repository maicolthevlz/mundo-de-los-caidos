import {surfaceAt} from './materials';
import type {WorldEvent} from './types';
export type ReactiveSurface='concrete'|'metal'|'wood'|'water'|'mud'|'ash'|'divineStone'|'infernalStone';
export const SURFACE_RESPONSES:Record<ReactiveSurface,{crack:boolean;tint:number;debris:'stone'|'metal'|'wood';footprint:boolean;electric:boolean}>={
 concrete:{crack:true,tint:0xb6ada4,debris:'stone',footprint:false,electric:false},metal:{crack:false,tint:0xa7bdce,debris:'metal',footprint:false,electric:true},
 wood:{crack:false,tint:0x9b7653,debris:'wood',footprint:false,electric:false},water:{crack:false,tint:0x94bbd3,debris:'stone',footprint:false,electric:true},
 mud:{crack:false,tint:0x6a5b50,debris:'stone',footprint:true,electric:false},ash:{crack:false,tint:0x827b79,debris:'stone',footprint:true,electric:false},
 divineStone:{crack:true,tint:0xe2d7aa,debris:'stone',footprint:false,electric:true},infernalStone:{crack:true,tint:0xac6845,debris:'stone',footprint:false,electric:false},
};
export class SurfaceReactionSystem {
 constructor(private level:number){}
 at(x:number,y:number):ReactiveSurface {const s=surfaceAt(this.level,x,y);return s==='stone'?(this.level===3?'divineStone':'concrete'):s==='dirt'?'mud':s==='infernal'?'infernalStone':s;}
 response(ev:WorldEvent){const surface=this.at(ev.x,ev.y),profile=SURFACE_RESPONSES[surface];const strong=ev.force==='HEAVY'||ev.force==='MASSIVE'||ev.force==='DIVINE';
  const ashOnConcrete=surface==='ash'&&this.level===1&&(ev.force==='MASSIVE'||ev.force==='DIVINE');
  return {surface,...profile,makeCrack:(profile.crack||ashOnConcrete)&&strong&&ev.contact!=='BODY',water:surface==='water',burn:ev.element==='FIRE'&&ev.contact!=='BODY',power:ev.power??.8};
 }
}
