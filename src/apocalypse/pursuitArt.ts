import type Phaser from 'phaser';
import data from './pursuitAssets.json';
import type {ApocalypseFrame} from './art';
export const PURSUIT_ART=data as {version:number;complete:boolean;frames:Record<string,ApocalypseFrame>};
export function loadPursuitArt(scene:Phaser.Scene):void {for(const [id,f] of Object.entries(PURSUIT_ART.frames))if(!scene.textures.exists('ride_'+id))scene.load.image('ride_'+id,import.meta.env.BASE_URL+f.file);}
export function pursuitArtReady(scene:Phaser.Scene):boolean {return PURSUIT_ART.complete&&Object.keys(PURSUIT_ART.frames).every(id=>scene.textures.exists('ride_'+id));}
