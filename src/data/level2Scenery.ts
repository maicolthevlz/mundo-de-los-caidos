import art from './level2Art.json';
import newArt from './level2NewArt.json';
import type {EnvMeta} from '../world/envConfig';

export interface StormAsset {key:string;file:string;w:number;h:number;kind:string;source:string;family?:string;state?:string;pixelScale?:number;py?:number}
export const STORM_ASSETS={...art.assets,...newArt.assets} as unknown as Record<string,StormAsset>;
export const STORM_PROPS=art.props as EnvMeta;
export interface StormObject {
 id:string;asset:string;x:number;y:number;height?:number;width?:number;
 /** The physical scene uses f=1. Other values are scenery only. */
 f:number;depth:number;alpha?:number;flip?:boolean;shadow?:number;
 motion?:'chain'|'banner'|'fire';originY?:number;
 /** Separate cloth/flame child, animated without moving the support. */
 attachment?:{asset:string;frames:string[];x:number;y:number;width:number;fps:number;originX?:number;originY?:number};
}
export interface StormGround {sector:string;x0:number;x1:number;asset:string;snow:number}
export const STORM_GROUND:StormGround[]=[
 {sector:'A',x0:0,x1:2800,asset:'ground_frozen_trail',snow:.45},
 {sector:'B',x0:2800,x1:6000,asset:'ground_plains',snow:.34},
 {sector:'C',x0:6000,x1:9200,asset:'ground_snow',snow:.72},
 {sector:'D',x0:9200,x1:12400,asset:'ground_wet',snow:.48},
 {sector:'E',x0:12400,x1:15800,asset:'ground_temple',snow:.25},
 {sector:'F',x0:15800,x1:18800,asset:'ground_frozen_trail',snow:.60},
 {sector:'G',x0:18800,x1:21800,asset:'ground_divine',snow:.48},
 {sector:'H',x0:21800,x1:24000,asset:'ground_divine',snow:.20},
];
const objects:StormObject[]=[];
const put=(id:string,asset:string,x:number,y:number,height:number,f=1,depth=-20,o:Partial<StormObject>={})=>objects.push({id,asset,x,y,height,f,depth,...o});
// Authored horizon landmarks. Coordinates are world anchors and stay stable
// when camera/sector changes; no sector-relative respawning or random scatter.
for(const [i,p] of [[-180,410],[550,450],[1260,390],[2020,460],[2750,430],[3490,490],[4220,450]].entries())
 put('far-ridge-'+i,['mountain_hd_3','mountain_hd_1','mountain_hd_2'][i%3],p[0],680,p[1],.10,-112,{alpha:.48});
for(const [i,p] of [[-200,540],[650,610],[1510,540],[2400,590],[3200,700],[4100,520],[4950,650],[5820,580],[6720,640],[7590,700]].entries())
 put('middle-ridge-'+i,['mountain_hd_1','mountain_hd_2','mountain_hd_3'][i%3],p[0],740,p[1],.23,-101,{alpha:.78,flip:i%3===0});

// A — border: sparse rocks and the first ruined watch-post.
put('a-watch','waystation',1050,758,355,.86,-42);
put('a-marker','column',2260,758,340,1,-22);
put('a-tree','tree_dead_1',450,760,660,.92,-30);
put('a-boulder','boulder_snow',1780,770,170,1,-18,{shadow:260});
put('a-shield','weapons',2510,1055,95,1,1055,{shadow:130});
// B — open plain: broken outpost and a shallow frozen stream, broad views.
put('b-outpost','arch',3730,758,590,.94,-24);
put('b-tree','pine_snow',4640,758,740,1,-29);
put('b-rock','boulder_snow',5420,765,225,1,-18,{flip:true,shadow:280});
put('b-ice','ice_cluster',3210,768,185,1,-19);
put('b-watch-distant','gate',3950*.42,690,270,.42,-94,{alpha:.55});
put('b-watchtower','frost_watchtower',5590,765,555,1,-25);
// C — frozen forest: staggered trunks, open combat pockets, deep mist.
for(const [i,p] of [[6060,670],[6490,840],[7160,650],[7780,860],[8430,730],[9030,620]].entries())
 put('c-tree-'+i,i%2?'pine_snow':'pine_broken',p[0],765,p[1],1,-26,{flip:i%2===0});
for(const [i,p] of [[6300,430],[6900,510],[7600,480],[8260,570],[8860,500]].entries())
 put('c-deep-tree-'+i,i%2?'pine_broken':'pine_snow',p[0]*.72,727,p[1],.72,-58,{alpha:.55});
put('c-fallen-trunk','fallen_trunk',6740,766,180,1,-24);
put('c-shrub-west','frozen_shrub',6160,768,155,1,-23);
put('c-shrub-east','frozen_shrub',8730,768,175,1,-23,{flip:true});
put('c-fallen-sanctuary','wall',8140,760,270,1,-23);
put('c-crystals','ice_cluster',8990,770,260,1,-18);
put('c-near-rock','boulder_snow',7240,1080,145,1.06,30000,{alpha:.8});
// D — gorge. The abyss is scenery below the combat belt, never a fall zone.
put('d-left-wall','cliff_step',9520,775,960,.94,-32);
objects.push({id:'d-gorge-spires',asset:'gorge_spires',x:11320,y:765,width:1470,f:.98,depth:-33});
put('d-ice','ice_cluster',10870,770,310,1,-20);
put('d-trail-marker','column',11500,765,390,1,-21);
put('d-near-ledge','boulder_snow',10150,1090,150,1.05,30000);
// E — ruined Norse sanctuary: architecture and warm refuge before ascent.
put('e-arch','arch',12670,768,740,1,-23);
put('e-wall','wall',14320,765,420,1,-24);
put('e-stair','stairs',15220,770,310,1,-21);
put('e-statue','warrior_statue',13750,765,690,1,-20);
put('e-gate','gate',15540,770,720,1,-22);
put('e-door-left','gate_leaf_left',15452,768,420,1,-22.2);
put('e-door-right','gate_leaf_right',15628,768,420,1,-22.2);
put('e-longhouse','longhouse',13040,768,620,1,-27);
put('e-house-ruined','house_ruined',14540,770,590,1,-26);
put('e-village-wall','village_wall',13980,768,250,1,-23);
put('e-altar','altar_nordic',15110,770,170,1,-20);
put('e-chain','chain',13600,10,330,1,-16,{originY:0,motion:'chain'});
put('e-banner','banner',13070,766,480,1,-19,{motion:'banner'});
put('e-brazier-left','brazier',13200,770,235,1,-17,{motion:'fire',shadow:150});
put('e-brazier-right','brazier',14920,770,245,1,-17,{motion:'fire',shadow:150});
// F — exposed heights: the fortress becomes a major horizon landmark.
put('f-distant-fortress','gate',17100*.48,725,520,.48,-78,{alpha:.72});
objects.push({id:'f-glacier-ledge',asset:'glacier_shelf',x:16420,y:770,width:1280,f:1,depth:-30});
put('f-rune','monolith',17620,768,690,1,-21);
put('f-marker','column',18580,768,470,1,-20);
put('f-ice','ice_cluster',16760,770,245,1,-18);
put('f-banner','banner',18120,768,510,1,-19,{motion:'banner'});
// G — ceremonial approach: glimpses of the temple before the arena.
put('g-temple-far','temple',20700*.56,745,590,.56,-72,{alpha:.78});
put('g-statue','warrior_statue',19370,767,1030,1,-23);
put('g-monolith','monolith',20580,768,780,1,-21);
objects.push({id:'g-raven-gate',asset:'raven_gate',x:21610,y:772,width:1110,f:1,depth:-28});
put('g-banner','banner',19920,768,580,1,-18,{motion:'banner'});
put('g-brazier','brazier',21130,770,260,1,-17,{motion:'fire',shadow:170});
// H — Thor's arena. Massive flank monuments leave the centre entirely open.
put('h-temple','temple',23170,772,1110,1,-30);
put('h-statue-left','warrior_statue',21980,770,1220,1,-22);
put('h-statue-right','warrior_statue',23910,770,1220,1,-22,{flip:true});
put('h-column-left','column',22200,773,1000,1,-20);
put('h-column-right','column',23710,773,1000,1,-20);
put('h-monolith-left','monolith',22420,770,750,1,-19);
put('h-monolith-right','monolith',23510,770,750,1,-19,{flip:true});
put('h-fire-left','brazier',22090,774,260,1,-17,{motion:'fire',shadow:180});
put('h-fire-right','brazier',23810,774,260,1,-17,{motion:'fire',shadow:180});
put('h-chain-left','chain',21920,0,410,1,-16,{originY:0,motion:'chain'});
put('h-chain-right','chain',23970,0,450,1,-16,{originY:0,motion:'chain'});
put('h-altar','altar_nordic',23170,768,205,1,-21);
const flameFrames=Array.from({length:8},(_,i)=>'flame_'+i);
const bannerFrames=Array.from({length:8},(_,i)=>'banner_cloth_'+i);
// Supports and painted animation frames are separate game objects. The cloth
// is attached beneath the crossbar; fire roots remain in the brazier bowl.
for(const o of objects){
 if(o.motion==='banner'){
  o.asset='banner_pole';const height=o.height??480;
  o.attachment={asset:bannerFrames[0],frames:bannerFrames,x:0,y:-height*.84,width:height*.47,fps:9,originY:.12};
 }
 if(o.motion==='fire'){
  o.asset='brazier_support';o.height=(o.height??235)*.70;
  o.attachment={asset:flameFrames[0],frames:flameFrames,x:0,y:-o.height*.94,width:o.height*1.15,fps:12,originY:.9};
 }
}
for(const [id,x,h] of [['a-standard',900,370],['b-standard',3900,420],['f-standard',16300,460],['g-standard',21500,540],['h-standard-left',22300,560],['h-standard-right',23700,560]] as const){
 put(id,'banner_pole',x,770,h,1,-18,{motion:'banner',attachment:{asset:bannerFrames[0],frames:bannerFrames,x:0,y:-h*.84,width:h*.47,fps:9,originY:.12}});
}
for(const [id,x] of [['e-torch',12800],['g-torch',21000]] as const){
 put(id,'torch_support',x,770,280,1,-17,{motion:'fire',attachment:{asset:flameFrames[0],frames:flameFrames,x:78,y:-275,width:140,fps:12,originY:.9}});
}
// Ground dressing follows deliberate clusters and keeps the central lane open.
const patches:[number,number,number][]=[
 [360,835,240],[1080,1000,310],[2350,815,370],[2950,920,520],[4210,995,460],[5680,835,500],
 [6200,840,640],[6760,990,580],[7510,850,520],[8120,990,650],[8890,850,610],
 [9620,1000,490],[10330,835,530],[11820,990,620],[12580,830,410],[13900,995,470],[15470,830,430],
 [16110,830,650],[17030,1000,520],[18410,850,570],[19040,1000,500],[20290,840,440],[21480,995,460],
 [22150,830,420],[23200,990,370],[23800,835,380],
];
patches.forEach(([x,y,w],i)=>objects.push({id:'snow-drift-'+i,asset:i%4===1?'snow_crack':'snow_patch',x,y,width:w,f:1,depth:-5.6,alpha:i<3?.45:.85,flip:i%3===0}));
for(const [i,p] of [[3400,990,400],[8100,850,340],[11040,975,460],[16700,870,390],[20850,990,310]].entries())
 objects.push({id:'ice-floor-'+i,asset:'ice_patch',x:p[0],y:p[1],width:p[2],f:1,depth:-5.5,alpha:.55});
objects.push({id:'h-floor-seal',asset:'rune_patch',x:23080,y:1010,width:1100,f:1,depth:-5.4,alpha:.72});
objects.push({id:'b-frozen-runoff',asset:'frozen_stream',x:4510,y:810,width:695,f:1,depth:-5.4,alpha:.82});
put('a-abandoned-supply-cache','supply_cache',1650,772,106,1,-17,{shadow:170});
put('c-slate-drift','slate_drift',7820,771,96,1,-20,{shadow:185});
put('c-snow-fence','snow_fence',7680,788,180,1,-11);
put('d-frozen-cascade','frozen_cascade',11030,766,492,1,-31);
put('e-boundary-stones','boundary_stones',14070,782,199,1,-13);
put('g-chain-bollards','chain_bollards',20380,790,137,1,-11);
export const STORM_OBJECTS:readonly StormObject[]=objects;

export const STORM_CLOUDS=[
 {id:'far-anvil',asset:'cloud_anvil',x:400,y:205,width:1500,f:.055,depth:-115,alpha:.40,speed:-5},
 {id:'far-rim',asset:'cloud_rim',x:2280,y:350,width:1450,f:.08,depth:-113,alpha:.42,speed:-8},
 {id:'far-horizon',asset:'cloud_mist',x:4050,y:610,width:1900,f:.12,depth:-108,alpha:.25,speed:-11},
 {id:'middle-anvil',asset:'cloud_anvil',x:300,y:380,width:1300,f:.18,depth:-104,alpha:.33,speed:-14},
 {id:'middle-electric',asset:'cloud_electric',x:2300,y:480,width:1380,f:.22,depth:-103,alpha:.38,speed:-19},
 {id:'middle-rim',asset:'cloud_rim',x:4200,y:320,width:1550,f:.24,depth:-102,alpha:.32,speed:-23},
 {id:'valley-mist',asset:'cloud_mist',x:1350,y:740,width:2100,f:.38,depth:-80,alpha:.18,speed:-26},
 {id:'near-mist',asset:'cloud_mist',x:3850,y:760,width:2200,f:.65,depth:-14,alpha:.10,speed:-34},
] as const;

// Load the painted art used by this stage. Source sheets and superseded
// combined sprites stay on disk for production, outside the GPU texture set.
const used=new Set(['sky',...STORM_GROUND.map(g=>g.asset),...STORM_CLOUDS.map(c=>c.asset)]);
for(const o of STORM_OBJECTS){used.add(o.asset);o.attachment?.frames.forEach(f=>used.add(f));}
for(const [id,m] of Object.entries(STORM_ASSETS))if(m.family&&(m.state!=='debris'||id.startsWith('fragment_')))used.add(id);
export const STORM_RUNTIME_ASSETS=Object.fromEntries([...used].map(id=>[id,STORM_ASSETS[id]])) as Record<string,StormAsset>;

/** Four smoothly interpolated weather states over the existing eight sectors. */
export function stormProgress(x:number):number {
 const keys=[[0,.16],[2800,.28],[6000,.38],[9200,.52],[12400,.46],[15800,.72],[18800,.86],[21800,1],[24000,1]];
 const i=keys.findIndex((k,n)=>n<keys.length-1&&x>=k[0]&&x<keys[n+1][0]);
 if(i<0)return x<0?.16:1;const a=keys[i],b=keys[i+1],t=(x-a[0])/(b[0]-a[0]);return a[1]+(b[1]-a[1])*(t*t*(3-2*t));
}
