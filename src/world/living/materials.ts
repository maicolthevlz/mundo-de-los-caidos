import type { Fighter } from '../../core/Fighter';
import type { SfxKind } from '../../core/Sfx';
import { L1 } from '../level1';
import type { SurfaceMaterial,ImpactMaterial,SurfaceZone } from './types';

export const SURFACES:Record<SurfaceMaterial,{sound:SfxKind;tint:number;tex:string;particles:number}>={
 stone:{sound:'footstepStone',tint:0xb7b4ab,tex:'fx_smoke',particles:1},metal:{sound:'footstepMetal',tint:0x9facbd,tex:'fx_px',particles:1},
 wood:{sound:'footstepWood',tint:0x9f7954,tex:'fx_px',particles:1},water:{sound:'footstepWet',tint:0x93c7de,tex:'fx_px',particles:2},
 dirt:{sound:'footstepDirt',tint:0x8f8170,tex:'fx_smoke',particles:1},ash:{sound:'footstepAsh',tint:0xa7a29d,tex:'fx_smoke',particles:1},infernal:{sound:'footstepInferno',tint:0xe58044,tex:'fx_px',particles:2},
};
export const DEFAULT_SURFACE:Record<number,SurfaceMaterial>={0:'stone',1:'ash',2:'dirt',3:'stone',4:'infernal',5:'stone'};
export const PROP_INTERACTIONS:Record<string,readonly string[]>={brute:['crate_wood','crate_ind'],berserker:['crate_wood','barrel_wood','log_broken'],jailer:['crate_ind','drum'],hercules:['crate_wood','crate_ind','barrel','barricade'],thor:['log_broken','barrel_wood','barricade_wood']};
export function canBreakProp(attacker:Fighter,family:string):boolean {const id=(attacker as Fighter&{def?:{id:string}}).def?.id;return attacker.team==='player'||!!id&&!!PROP_INTERACTIONS[id]?.includes(family);}
export const SURFACE_ZONES:Record<number,SurfaceZone[]>={
 1:[{x0:L1.sewer[0],x1:L1.sewer[1],material:'water'},{x0:L1.factory[0],x1:L1.factory[1],material:'metal'},{x0:L1.descent[0],x1:L1.descent[1],material:'stone'}, {x0:6500,x1:6800,y0:780,y1:860,material:'wood'}],
 2:[{x0:1700,x1:2300,y0:910,y1:1018,material:'water'},{x0:6000,x1:6500,y0:900,material:'water'},{x0:10500,x1:12000,material:'stone'}],
 3:[{x0:4200,x1:4500,y0:970,material:'water'}],
};
export function surfaceAt(level:number,x:number,y:number,extra:readonly SurfaceZone[]=[]):SurfaceMaterial {
 const zone=[...extra,...(SURFACE_ZONES[level]??[])].find(z=>x>=z.x0&&x<z.x1&&y>=(z.y0??-Infinity)&&y<=(z.y1??Infinity));
 return zone?.material??DEFAULT_SURFACE[level]??'stone';
}
export function impactMaterial(f:Fighter):ImpactMaterial {
 const def=(f as Fighter&{def?:{armor?:boolean;guard?:unknown;family?:string;id?:string}}).def;
 const family=(f as Fighter&{family?:string}).family;
 if(family)return /wood|crate_wood|barricade/.test(family)?'wood':/stone|statue|column|rock/.test(family)?'stone':'metal';
 if((f as Fighter&{guardT?:number}).guardT)return 'shield';
 if(def?.armor)return 'armor';
 return /berserker|guardian/.test(def?.id??'')?'stone':'flesh';
}
