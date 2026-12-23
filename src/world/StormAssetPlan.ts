import {GAME_W} from '../config/gameConfig';
import {STORM_ASSETS,STORM_CLOUDS,STORM_GROUND,STORM_OBJECTS,STORM_RUNTIME_ASSETS,type StormObject} from '../data/level2Scenery';

const BORDER=240;
/** Props keep their five damage states and debris resident: their actors and
 * collision state exist for the whole level. Only scenery is streamed. */
export const STORM_RESIDENT_IDS=Object.keys(STORM_RUNTIME_ASSETS).filter(id=>
 id==='sky'||id.startsWith('mountain_')||id==='pine_broken'||id==='fallen_trunk'||
 STORM_CLOUDS.some(c=>c.asset===id)||!!STORM_ASSETS[id]?.family);

export function stormSectorAt(scroll:number):number {
 const x=scroll+GAME_W/2,index=STORM_GROUND.findIndex(g=>x>=g.x0&&x<g.x1);
 return index<0?(x<0?0:STORM_GROUND.length-1):index;
}
export function stormObjectAssets(o:StormObject):string[]{return [o.asset,...(o.attachment?.frames??[])];}
export function stormObjectWidth(o:StormObject):number {
 const m=STORM_ASSETS[o.asset];if(!m)throw Error('Missing storm asset '+o.asset);
 return o.width??m.w*o.height!/m.h;
}
/** Bounds are projected with the same scroll factor as StormScenery. Gate
 * leaves include their open position; attachments and shadows extend bounds. */
export function stormObjectInRange(o:StormObject,lo:number,hi:number):boolean {
 const half=Math.max(stormObjectWidth(o)/2,(o.shadow??0)/2,o.attachment?Math.abs(o.attachment.x)+o.attachment.width/2:0)+(o.id.startsWith('e-door-')?175:0);
 return o.x-lo*o.f+half>-BORDER&&o.x-hi*o.f-half<GAME_W+BORDER;
}
function assetsInRange(lo:number,hi:number):Set<string>{
 const ids=new Set(STORM_RESIDENT_IDS);
 for(const g of STORM_GROUND)if(g.x1+180>=lo-BORDER&&g.x0-180<=hi+GAME_W+BORDER)ids.add(g.asset);
 for(const o of STORM_OBJECTS)if(stormObjectInRange(o,lo,hi))stormObjectAssets(o).forEach(id=>ids.add(id));
 return ids;
}
export const stormAssetsForView=(scroll:number):Set<string>=>assetsInRange(scroll,scroll);
const sectorPlans=new Map<number,Set<string>>();
/** Current sector plus its immediate neighbours. This starts the next load
 * a sector ahead while retaining enough art for camera interpolation. */
export function stormAssetsForSector(scroll:number):Set<string>{
 const index=stormSectorAt(scroll);let ids=sectorPlans.get(index);
 if(!ids){
  const first=STORM_GROUND[Math.max(0,index-1)],last=STORM_GROUND[Math.min(STORM_GROUND.length-1,index+1)];
  ids=assetsInRange(Math.max(0,first.x0-GAME_W/2),Math.min(STORM_GROUND[STORM_GROUND.length-1].x1-GAME_W,last.x1-GAME_W/2));sectorPlans.set(index,ids);
 }
 return new Set(ids);
}
/** Estimated decoded RGBA size, not a GPU measurement. */
export const stormTextureBytes=(ids:Iterable<string>):number=>[...ids].reduce((n,id)=>n+STORM_ASSETS[id].w*STORM_ASSETS[id].h*4,0);
