import { ENEMY_DEFS } from './enemyDefs';
import type { RosterManifest } from './enemyArt';
import { divineBossPose } from './divineBossArt';

type Art = RosterManifest['characters'][string];
const arts: Record<string,Art> = {};
export function configureBossArt(meta: Pick<RosterManifest, 'characters'>): void {
  if(meta.characters.hercules_demon)arts.hercules_demon=meta.characters.hercules_demon;
  for (const id of ['hercules','zeus','herald','thor','azael','azaelFinal','susanoo','buda'] as const) {
    const art=meta.characters[id];if(!art)continue;
    arts[id]=art;const a=art.animations,d=ENEMY_DEFS[id];
    if((id==='azael'||id==='azaelFinal')&&art.gameplayHeight){d.bodyHeight=art.gameplayHeight;d.hurtbox={...d.hurtbox,h:Math.round(art.gameplayHeight*.9)};}
    d.idle=a.idle.frames[0];d.walk={...d.walk,frames:a.walk.frames};d.hit={frames:a.hit.frames};
    delete d.tint;delete d.bodyScale;delete d.crouch;
  }
}
export function registerBossExtraArt(id:string, animations:Record<string,{frames:string[]}>):void {
  if(arts[id])Object.assign(arts[id].animations,animations);
}
export function bossHasFallArt(id:string):boolean {return !!arts[id]?.animations.knockdown;}
interface Move {
 id: string; total: number; hits: {at:number;dur:number}[];leap?:{at:number};
 proj?: {at:number}[];bolts?: {at:number}[];pulse?: {at:number}[];wave?:{at:number}[];dash?: {at:number} | null;
}
export function ownBossPose(id:string,state:string,tick:number,moving:boolean,walkPhase:number,stride:number,
 move:Move|null,vulnerable:boolean,staggerFrames:number,chargeWindup:number,transitionFrames:number,airborne=false,demonic=false,floorContactAt=-1):string|undefined {
 const art=arts[demonic?'hercules_demon':id]??arts[id];if(!art)return;
 const a=art.animations,f=Math.max(0,Number.isFinite(tick)?tick:0);
 const frame=(name:string,n:number)=>{const fallback=name.startsWith('special')?a.combo:name==='ultimate'?a.heavy:name==='getup'?a.idle:a.hit;const fs=(a[name]??fallback??a.idle).frames;return fs[Math.max(0,Math.min(fs.length-1,n))]};
 switch(state){
  case 'INTRO':
   if(a.intro)return frame('intro',Math.floor(f/18));
   if(airborne)return frame('heavy',1);
   if(f<12)return frame('heavy',2);
   if(id==='hercules'&&f<22)return frame('heavy',3);
   return frame('idle',0);
  case 'IDLE':return moving?frame('walk',Math.floor(walkPhase/stride)%a.walk.frames.length):frame('idle',Math.floor(f/24)%a.idle.frames.length);
  case 'MOVE': {
   if(!move)return frame('idle',0);
   const m=move.id;
   const painted = divineBossPose(demonic ? 'hercules_demon' : id, m, f);
   if (painted) return painted;
    if(move.leap)return airborne?frame('heavy',1):f<move.leap.at?frame('heavy',f<14?0:1):frame('heavy',floorContactAt<0||f-floorContactAt<8?2:3);
   if(m==='breaker'&&a.breaker)return frame('breaker',f<32?0:f<64?1:f<70?2:3);
   if(m==='judgment'&&a.judgment)return frame('judgment',f<18?0:f<56?1:f<65?2:3);
   const name=id==='azael'||id==='azaelFinal'?(m==='triple'||m.toLowerCase().includes('combo')?'combo':m==='slash'||m==='bladeDash'?'heavy':m==='judgment'||m==='crimson'||m.toLowerCase().includes('origin')?'ultimate':'special1'):id==='hercules'?(m==='slam2'||m==='abyssFault'?'ultimate':m.startsWith('combo')?'combo':m==='slam'||m==='punch'||m==='shove'?'heavy':m==='grab'?'special1':'special2'):
     id==='thor'||id==='herald'?(m==='tempest'||m==='smash'?'ultimate':m==='combo'||m==='rage'?'combo':m==='hammer'||m==='heavy'||m==='hammerBolt'||m==='sweep'?'heavy':m==='throw'||m==='throwFollow'?'special1':'special2'):
     id==='susanoo'?(m==='combo'||m==='gale'?'combo':move.wave?.length?'ultimate':move.dash?'heavy':'special1'):
     id==='buda'?(m==='palmChain'?'combo':move.wave?.length?'ultimate':move.hits.length?'heavy':'special2'):
     m==='wrath'?'ultimate':m.toLowerCase().includes('combo')||m==='divine'?'combo':m==='discharge'||m==='skyStep'?'heavy':m==='lance'?'special1':'special2';
   const key=a[name]?name:name==='ultimate'?'heavy':name.startsWith('special')?'combo':name;
   const events=[...move.hits,...(move.proj??[]).map(x=>({...x,dur:4})),...(move.bolts??[]).map(x=>({...x,dur:4})),...(move.pulse??[]).map(x=>({...x,dur:6})),...((id==='azael'||id==='azaelFinal'?move.wave:[])??[]).map(x=>({...x,dur:6})),...(move.dash?[{...move.dash,dur:4}]:[])].sort((x,y)=>x.at-y.at);
   const active=events.findIndex(e=>f>=e.at&&f<e.at+e.dur);
   if(active>=0)return frame(key,key==='combo'?1+active%2:key.startsWith('special')&&id!=='azael'&&id!=='azaelFinal'?1:2);
   const prev=[...events].reverse().find(e=>f>=e.at+e.dur),next=events.find(e=>f<e.at);
   if(prev&&(!next||f<prev.at+prev.dur+8))return frame(key,a[key].frames.length-1);
   return frame(key,next&&f>=next.at-10?Math.min(1,a[key].frames.length-2):0);
  }
  case 'CHARGE':return id==='azael'||id==='azaelFinal'?frame('heavy',f<chargeWindup/2?0:f<chargeWindup?1:2):frame('special2',f<chargeWindup?0:f<chargeWindup+40?1:2);
  case 'RECOVER':return frame(vulnerable?'hit':'idle',vulnerable?1:0);
  case 'STAGGER':return id==='azael'||id==='azaelFinal'?(f<20?frame('knockdown',Math.floor(f/5)):f<staggerFrames-32?frame('knockdown',3):frame('getup',Math.floor((f-staggerFrames+32)/8))):f<10?frame('knockdown',0):f<staggerFrames-20?frame('knockdown',1):frame('getup',f<staggerFrames-10?0:1);
  case 'TRANSITION':return frame('ultimate',f<(id==='hercules'?60:transitionFrames-50)?1:2);
  case 'DYING':return id==='azael'||id==='azaelFinal'?frame('death',f<30?0:f<65?1:f<100?2:3):f<60?frame('hit',f<30?0:1):f<100?frame('knockdown',f<80?0:1):frame('death',f<110?0:1);
  case 'DONE':return frame('death',a.death.frames.length-1);
 }
 return frame('idle',0);
}
