import {STORM_ASSETS} from '../data/level2Scenery';

export const STORM_FLOOR={y:740,height:340,scaleX:.46,scaleY:.19};
export interface StormFloorBand {id:string;asset:string;x:number;width:number;alpha:number;index:number}
export interface StormFloorCell {x:number;y:number;crop:[number,number,number,number]}
/** Reuse the source PNG on ordinary image quads. A TileSprite per blend strip
 * duplicates a full power-of-two fill texture even for a 30px-wide strip.
 * World-aligned UV crops provide the same repeat without those allocations. */
export function stormFloorCells(band:StormFloorBand):StormFloorCell[]{
 const m=STORM_ASSETS[band.asset];if(!m)throw Error('Missing floor material '+band.asset);
 const {y,height,scaleX:sx,scaleY:sy}=STORM_FLOOR,tw=m.w*sx,th=m.h*sy,cells:StormFloorCell[]=[];
 const first=Math.floor(band.x/tw),last=Math.ceil((band.x+band.width)/tw);
 for(let col=first;col<last;col++)for(let row=0;row<Math.ceil(height/th);row++){
  const x=col*tw,top=y+row*th,left=Math.max(x,band.x),right=Math.min(x+tw,band.x+band.width),bottom=Math.min(top+th,y+height);
  if(right-left<.00001||bottom-top<.00001)continue;
  cells.push({x,y:top,crop:[(left-x)/sx,0,(right-left)/sx,(bottom-top)/sy]});
 }
 return cells;
}
