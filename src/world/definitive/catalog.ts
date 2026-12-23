import type Phaser from 'phaser';
import raw from './assets.json';
import plus from './plus.json';
import direction from './direction.json';
export interface NativeEnvFrame {file:string;w:number;h:number;px:number;py:number;scale:number;group:string;}
export const NATIVE_ENV={...raw,frames:{...raw.frames,...(plus.complete?plus.frames:{}),...(direction.complete?direction.frames:{})}} as {version:number;complete:boolean;frames:Record<string,NativeEnvFrame>};
export const nativeKey=(id:string)=>'l1de_'+id;
/** Async FX loading changes Loader.path; absolute URLs keep native scenery independent of it. */
export const nativeUrl=(file:string)=>new URL(import.meta.env.BASE_URL+file,document.baseURI).href;
/** New art keys are local to Level 1. Existing textures/characters are never overwritten. */
export const NATIVE_ALIASES:Record<string,{id:string;axis?:'height';tile?:boolean}>={
 l1_factory_boiler:{id:'boiler'},l1_factory_tank:{id:'tank'},l1_factory_generator:{id:'generator'},
 l1_factory_press:{id:'press_head'},l1_factory_panel:{id:'control_panel'},l1_factory_monitor:{id:'monitor'},
 l1_factory_door:{id:'door_closed'},l1_door:{id:'door_closed'},l1_exitdoor:{id:'door_open'},
 l1_factory_girder:{id:'girder',tile:true},l1_factory_catwalk:{id:'catwalk'},
 TEMP_factory_fan:{id:'fan_rotor'},TEMP_factory_fan_frame:{id:'fan_housing'},
 TEMP_factory_gauge:{id:'gauge'},TEMP_factory_needle:{id:'gauge_needle',axis:'height'},
 TEMP_factory_chain:{id:'chain',axis:'height'},TEMP_valve:{id:'valve'},TEMP_cable:{id:'cable',axis:'height'},
 TEMP_pipe_h:{id:'pipe_h_tile',tile:true},TEMP_pipe_v:{id:'pipe_v_tile',tile:true},
 TEMP_factory_rail:{id:'rail',tile:true},
 TEMP_beacon:{id:'beacon'},TEMP_drain:{id:'floor_grate'},TEMP_crate:{id:'crate_wood_intact'},
 l1_lamp:{id:'lamp'},l1_grate:{id:'floor_grate'},l1_dumpster:{id:'dumpster'},l1_bags:{id:'trash_bags'},l1_fireescape:{id:'fireescape',axis:'height'},
 env_debris_brick_01:{id:'brick_debris'},
};
export const facadeIds=()=>Object.keys(NATIVE_ENV.frames).filter(id=>id.endsWith('_facade'));
/** Structural pieces used before a streaming update must be available during scene creation. */
export const PINNED_NATIVE=['column','press_frame','girder','conveyor','gear','stairs','junction_box','grate','weapon_pipe','weapon_bat','weapon_metal','weapon_rock','crate_wood_fragment','crate_ind_fragment','car_red','car_blue','car_damage1','car_damage2','car_critical','car_destroyed','blue_wreck','cable'];
export function preloadNativeEnvironment(scene:Phaser.Scene):void {
 if(!NATIVE_ENV.complete)return;
 for(const id of PINNED_NATIVE){const f=NATIVE_ENV.frames[id];if(f&&!scene.textures.exists(nativeKey(id)))scene.load.image(nativeKey(id),nativeUrl(f.file));}
}
export function nativeImage(scene:Phaser.Scene,id:string,x:number,y:number,width:number):Phaser.GameObjects.Image {
 const f=NATIVE_ENV.frames[id];return scene.add.image(x,y,nativeKey(id)).setOrigin(f.px/f.w,f.py/f.h).setScale(width/(f.w-28));
}
