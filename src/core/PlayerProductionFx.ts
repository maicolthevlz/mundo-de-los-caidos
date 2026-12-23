import type {HitData} from '../config/types';
import type {FxOpts,MandoFx} from './FxPlayer';
import type {MoveHost} from '../entities/KibaSpecials';

/** A cast is deliberately a single family. Handles are owned by the move. */
export function playerCharge(k:MoveHost,family:string,anchor:FxOpts['anchor']='hand',durationMs=240):MandoFx|undefined{
 return k.world.fx?.attach(family,k,{anchor,phase:'spawn',phaseOnly:true,durationMs,depth:k.y+24,maxDurationMs:durationMs+50});
}
export function playerField(k:MoveHost,family:string,width:number,opts:FxOpts={}):MandoFx|undefined{
 // Family widths are peak visible drawing widths, never canvas widths.
 const nominal=family==='prod_luna_chrono_field'?660:family==='prod_luna_inferno'?840:family==='prod_azael_seal'?600:family==='prod_azael_judgment'?880:580;
 return k.world.fx?.play(family,k.x,k.y,{facing:k.facing,depth:k.y-2,scale:width/nominal,maxDurationMs:2500,...opts});
}
export function playerContact(h:HitData):{family:string;phase?:'impact';scale:number}|null{
 const scale=h.level==='light'?.48:h.level==='medium'?.65:h.level==='heavy'?1:1.25;
 if(h.fxBlue)return {family:'prod_electric_contact',scale};
 if(h.fire)return {family:'prod_luna_firebolt',phase:'impact',scale:scale*1.3};
 if(h.vfxElement==='divine')return {family:'prod_azael_fracture',phase:'impact',scale};
 if(h.vfxElement==='void')return {family:'prod_soren_contact',scale};
 if(h.claw||h.metal)return {family:'prod_physical_contact',scale};
 return null;
}
