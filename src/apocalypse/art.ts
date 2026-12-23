import type Phaser from 'phaser';
import type {FrameDef} from '../config/kibaFrames';
import data from './assets.json';
export interface ApocalypseFrame {file:string;w:number;h:number;px:number;py:number;scale:number;hand?:{x:number;y:number};}
export const APOCALYPSE_ART=data as {version:number;complete:boolean;frames:Record<string,ApocalypseFrame>};
/** Delivered modular alternates stay on disk until a move actually uses them. */
export const APOCALYPSE_ACTIVE_IDS=Object.keys(APOCALYPSE_ART.frames).filter(id=>!['head','torso','open_arm','legs','giant_hit'].includes(id));
export function loadApocalypse(scene:Phaser.Scene):void {
 for(const id of APOCALYPSE_ACTIVE_IDS){const f=APOCALYPSE_ART.frames[id];if(!scene.textures.exists('apoc_'+id))scene.load.image('apoc_'+id,import.meta.env.BASE_URL+f.file);}
}
export function apocalypseReady(scene:Phaser.Scene):boolean {return APOCALYPSE_ART.complete&&APOCALYPSE_ACTIVE_IDS.every(id=>scene.textures.exists('apoc_'+id));}
export function apocalypseFrame(id:string):FrameDef|undefined {const f=APOCALYPSE_ART.frames[id];return f?{tex:'apoc_'+id,pivotX:f.px,pivotY:f.py,scale:f.scale,pack:'apocalypse',hand:f.hand}:undefined;}
