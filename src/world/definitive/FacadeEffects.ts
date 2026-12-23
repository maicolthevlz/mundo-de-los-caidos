import type Phaser from 'phaser';
import type {Effects} from '../../core/Effects';
import type {Sfx} from '../../core/Sfx';
import type {FacadeImpact} from './FacadeCollapse';
export interface FacadeEffectsPort {scene:Phaser.Scene;effects:Effects;sfx:Pick<Sfx,'play'>;camera:{hit(amp:number,frames:number,freeze:number):void};blackout(x:number,ms:number):void;}
/** Secondary FX reuse the level's particle pool and existing painted glass/brick assets. */
export function emitFacadeImpact(port:FacadeEffectsPort,e:FacadeImpact):void {
 const {x,y}=e,{effects,scene}=port;
 if(e.kind==='flicker'){port.blackout(x,1800);return;}
 if(e.kind==='shock'){effects.groundRing(x,y,180,600, 'earth');port.camera.hit(3,10,0);return;}
 if(e.kind==='fracture'){port.sfx.play('metalBreak');effects.dust(x,y-220,3,90);return;}
 const glass=e.kind==='glass',collapse=e.kind==='collapse';effects.dust(x,y,collapse?7:3,collapse?230:140);
 if(collapse){port.sfx.play('distant');port.camera.hit(3.5,12,0);}
 for(let i=0;i<(glass?5:collapse?4:2);i++){
  const key=glass?'env_fx_streetlamp_glass_debris_01':'l1de_brick_debris';if(!scene.textures.exists(key))continue;
  effects.parts.emit({tex:key,x:x+(i-2)*65,y:y-(glass?300:440),vx:(i-2)*45,vy:-90-i*12,grav:850,ms:1100,s0:glass?.06:.09,s1:glass?.035:.065,a0:.9,a1:0,spin:(i-2)*.9,depth:-70,windK:.15});
 }
 if(e.kind==='settle')effects.parts.emit({tex:'fx_smoke',x,y:y-20,vy:-22,vx:12,ms:2400,s0:.6,s1:1.8,a0:.25,a1:0,tint:0x6a5550,depth:-71,windK:.3});
}
