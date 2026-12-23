import type {AssetsMeta,Timeline} from './kibaFrames';
export interface SorenAnimation {frames:string[];frameRate:number;starts:number[];durations?:number[];}
export interface SorenManifest extends AssetsMeta {animations:Record<string,SorenAnimation>;status:string;aliases:Record<string,string>;}
export const SOREN_ART:{animations:Record<string,SorenAnimation>}={animations:{}};
export const hasSorenArt=()=>!!SOREN_ART.animations.idle;
export function sorenFrame(name:string,i:number):string|undefined {const a=SOREN_ART.animations[name];return a?.frames[Math.max(0,Math.min(a.frames.length-1,Math.floor(i)))];}
export function sorenPose(name:string,tick:number,total=36):string|undefined {return sorenFrame(name,Math.max(0,tick)*(SOREN_ART.animations[name]?.frames.length??6)/Math.max(1,total));}
/** Contact uses index2 in four-pose sheets, index3 in six-pose sheets. Move owns timing. */
export function sorenContactTimeline(name:string,startup:number,active:number,recovery:number):Timeline {
 const frames = SOREN_ART.animations[name]?.frames;
 if (name === 'throw' && frames?.length === 9) {
  const contact = 5;
  return frames.map((id, i) => [id, i <= contact
   ? Math.floor(startup * i / contact)
   : startup + active + Math.floor(recovery * (i - contact - 1) / (frames.length - contact - 1))]);
 }
 const at=SOREN_ART.animations[name]?.frames.length===4?[0,Math.max(1,Math.floor(startup/2)),startup,startup+active]:[0,Math.max(1,Math.floor(startup/3)),Math.max(2,Math.floor(startup*2/3)),startup,startup+active,startup+active+Math.max(1,Math.floor(recovery*.55))];
 return at.map((t,i)=>[sorenFrame(name,i)!,t]);
}
