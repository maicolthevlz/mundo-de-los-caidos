import type { MoveDef, MoveHost, HitSpec, WolfMoveId } from './KibaSpecials';
import { COMBAT_ART } from '../config/combatExpansion';
const pose=(group:string,index:number)=>COMBAT_ART.wolf?.animations[group]?.frames[index]??'wolf_attack_1';
const heavy=(damage:number):HitSpec=>({damage,hitstun:36,hitstop:8,kbX:640,kbY:200,knockdown:true,level:'finisher',shake:[10,12]});
const groundFx=(k:MoveHost,r:number)=>{k.world.fx?.play('prod_hercules_slam',k.x,k.y,{depth:k.y-2,scale:r*2/520});k.world.effects.dust(k.x,(k.y - k.baseZ),10,120);k.world.sfx.play('thud');};

export const WOLF_MOVES:Record<WolfMoveId,MoveDef>={
  WOLF_RUSH:{id:'WOLF_RUSH',label:'Caceria lunar',state:'SPECIAL',meter:'energy',cost:22,blend:0,
    start(k){k.md={};k.vx=k.vy=0;k.world.sfx.play('wolfGrowl');},
    tick(k,f){
      k.vx=f>=12&&f<28?k.facing*1050:0;k.vy=0;
      for(const [i,at] of [12,18,24].entries()){
        if(f===at){k.hitList.clear();k.world.sfx.play('wolfClaw');}
        if(f>=at&&f<at+4)k.strike({x:35,w:300,y:55,h:240},i===2?heavy(12):{...heavy(7),kbX:80,kbY:0,knockdown:false,level:'medium',hitstop:4},'WOLF_RUSH_'+i);
      }
    },pose(_k,f){return pose('claw',f<12?0:f<18?1:f<24?2:f<28?1:3);},done(_k,f){return f>=46;},
  },
  WOLF_HOWL:{id:'WOLF_HOWL',label:'Rugido del depredador',state:'SPECIAL',meter:'energy',cost:28,blend:0,
    start(k){k.md={};k.vx=k.vy=0;},tick(k,f){k.vx=k.vy=0;if(f===20){k.hitList.clear();k.world.sfx.play('wolfHowl');groundFx(k,330);}
      if(f>=20&&f<25)k.strike({x:-330,w:660,y:0,h:300},{...heavy(17),radial:true},'WOLF_HOWL');},
    pose(_k,f){return pose('smash',f<12?0:f<25?1:3);},done(_k,f){return f>=56;},
  },
  WOLF_CRUSH:{id:'WOLF_CRUSH',label:'Quebrantahuesos',state:'SPECIAL',meter:'energy',cost:30,blend:0,
    start(k){k.md={};k.vx=k.vy=0;},tick(k,f){k.vx=k.vy=0;if(f===18){k.hitList.clear();k.world.sfx.play('wolfCrush');groundFx(k,300);}
      if(f>=18&&f<24)k.strike({x:-260,w:620,y:0,h:150},{...heavy(25),radial:true},'WOLF_CRUSH');},
    pose(_k,f){return pose('smash',f<7?0:f<18?1:f<24?2:3);},done(_k,f){return f>=52;},
  },
  WOLF_DIVE:{id:'WOLF_DIVE',label:'Caida de la bestia',state:'AIR_SPECIAL',meter:'energy',cost:18,blend:0,
    start(k){k.md={land:-1};k.vz=-550;k.vx=k.facing*260;k.vy=0;},
    tick(k,f){
      if(k.md.land<0){k.vz-=1900/60;k.z=Math.max(0,k.z+k.vz/60);if(k.z===0){k.md.land=f;k.vz=k.vx=0;k.hitList.clear();k.world.sfx.play('wolfCrush');groundFx(k,290);}}
      if(k.md.land>=0&&f-k.md.land<5)k.strike({x:-250,w:560,y:0,h:150},{...heavy(21),radial:true},'WOLF_DIVE');
    },pose(k,f){return pose('smash',k.md.land<0?1:f-k.md.land<5?2:3);},done(k,f){return k.md.land>=0&&f-k.md.land>=18;},
  },
};
