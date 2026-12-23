import {Fighter,type WorldCtx} from '../core/Fighter';
import {TacticalEffect,playTacticalEffect} from './TacticalEffect';
import {TACTICAL_ART} from '../config/tacticalArt';
import {texKey} from '../config/kibaFrames';
import type {StatusId} from '../progression/types';
import {Projectile} from './Projectile';
import {authoredStatusEffect} from '../config/bestiarioReactions';
const burnedRemains=new WeakSet<Fighter>(),electricSeen=new WeakMap<Fighter,boolean>();
const ART:Partial<Record<StatusId,{fx:string;size:number;anchor:'feet'|'body'|'head';alpha:number}>>={
 burning:{fx:'cursedfire',size:95,anchor:'feet',alpha:.75},electrified:{fx:'electric',size:125,anchor:'body',alpha:.8},frozen:{fx:'frost',size:145,anchor:'feet',alpha:.8},
 bound:{fx:'voidseal',size:155,anchor:'feet',alpha:.75},cursed:{fx:'voidseal',size:110,anchor:'body',alpha:.5},timeMarked:{fx:'voidmark',size:80,anchor:'head',alpha:.9},voidMarked:{fx:'voidmark',size:80,anchor:'head',alpha:.9},
};
function statusEffect(id:StatusId):string|undefined {
 const preferred=ART[id]?.fx;
 if(preferred&&TACTICAL_ART?.effects[preferred])return preferred;
 if(id==='burning'&&TACTICAL_ART?.effects.fire)return 'fire';
}
/** Attached raster-only state feedback; inherits normal world lifecycle and cleanup. */
export class StatusRune extends TacticalEffect {
 constructor(w:WorldCtx,readonly subject:Fighter,readonly statusId:StatusId,effect:string){const a=ART[statusId]!;super(w,effect,subject.x,subject.y,a.size,36,subject);}
 tick():void{super.tick();if(!this.subject.status.has(this.statusId)||(this.subject as Fighter&{removeMe?:boolean}).removeMe)this.removeMe=true;}
 render(alpha=1):void{
  const spec=ART[this.statusId]!,a=TACTICAL_ART?.effects[this.effect];if(!a)return;
  const f=this.subject,x=f.prevX+(f.x-f.prevX)*alpha,y=f.prevY+(f.y-f.prevY)*alpha,z=f.prevZ+(f.z-f.prevZ)*alpha,height=f.bodyHeight??300;
  const index=a.frames.length===2?Math.floor(this.age/(this.statusId==='electrified'?3:9))%2:
    this.statusId==='burning'?3:this.statusId==='electrified'?Math.floor(this.age/3)%2+1:this.statusId==='frozen'?Math.floor(this.age/12)%2:Math.min(3,Math.floor(this.age/9));
  const id=a.frames[index],frame=TACTICAL_ART!.frames[id],offset=spec.anchor==='head'?height+45:spec.anchor==='body'?height*.55:12;
  const visible=!this.removeMe&&(this.statusId!=='electrified'||this.age%24<12);
  this.img.setTexture(texKey(id)).setOrigin(frame.px/frame.w,frame.py/frame.h).setScale(this.size/a.referenceWidth).setPosition(x,y-z-offset).setDepth(y+50).setAlpha(spec.alpha).setVisible(visible);
 }
}
/** Two small simultaneous indicators per actor, with distinct anchors and no damage boxes. */
export function tickStatusArt(w:WorldCtx,tick:number):void{
 if(!TACTICAL_ART)return;
 const existing=w.fighters.filter((f):f is StatusRune=>f instanceof StatusRune&&!f.removeMe);
 for(const f of [...w.fighters]){
  if(f.team!=='player'&&f.team!=='enemy'||f instanceof TacticalEffect||f instanceof Projectile)continue;
  if(f.dead){const burn=statusEffect('burning');if(burn&&f.status.has('burning')&&!burnedRemains.has(f)){burnedRemains.add(f);playTacticalEffect(w,burn,f.x,f.y,110,40,undefined,false,true);}continue;}
  if(TACTICAL_ART.effects.voidmark){
   const electric=f.status.has('electrified'),fresh=electric&&!electricSeen.get(f);if(fresh)f.hitstop=Math.max(f.hitstop,2);electricSeen.set(f,electric);
   if(electric&&(fresh||tick%90===0)&&f.z<1&&(w.environmentAt?.(f.x).rainIntensity??0)>.15)playTacticalEffect(w,'electric',f.x,f.y,75,12,f,false,true);
  }
  const active=f.status.active.filter(s=>!!ART[s]);if(!active.length)continue;
  const live=existing.filter(r=>r.subject===f),control=active.find(s=>s==='frozen'||s==='bound');
  const ordered=control?[control,...active.filter(s=>s!==control)]:active.slice(Math.floor(tick/48)%active.length).concat(active.slice(0,Math.floor(tick/48)%active.length));
  let count=live.length;for(const status of ordered){
   if(count>=2||w.fighters.filter(e=>e instanceof StatusRune&&!e.removeMe).length>=32)break;
   const authored=authoredStatusEffect(status);
   const ready=authored&&TACTICAL_ART.effects[authored].frames.every(frame=>w.scene.textures.exists(texKey(frame)));
   const effect=ready?authored:statusEffect(status);
   if(!effect||live.some(r=>r.statusId===status))continue;
   w.fighters.push(new StatusRune(w,f,status,effect));count++;
  }
 }
}
