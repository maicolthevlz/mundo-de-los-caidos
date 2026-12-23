import {ObjectRegistry,SetpieceTransition,type WorldObject} from './foundations';
export type SetpieceMode='GOD'|'DIVINE'|'TRANSFORM'|'CHASE'|'RUINS'|'PURSUIT'|'DEFEATED';
export type CarryAction='NONE'|'APPROACH'|'GRAB'|'LIFT'|'AIM'|'THROW'|'RECOVER';
export interface TitanBody {x:number;y:number;facing:1|-1;}
export interface SetpieceEvent {kind:'pickup'|'lift'|'warn'|'throw'|'impact'|'transform'|'collapse'|'chase'|'ruins'|'slam'|'exposed'|'damage';x:number;y:number;object?:string;}
export interface SetpiecePort {
 event(e:SetpieceEvent):void;
 damage(x:number,y:number,radius:number,height:number,damage:number,id:string):void;
 hand(pose:number):{x:number;y:number;z:number};
}
export interface HerculesCheckpoint {
 mode:SetpieceMode;phase:1|2|3;objects:WorldObject[];milestones:string[];body:TitanBody;
 time:number;action:CarryAction;actionTime:number;phaseTime:number;cooldown:number;
 slamTime:number;slamCycle:number;vulnerable:boolean;held:string|null;warning:HerculesSetpiece['warning'];applications:number;
}
const DT=1/60;
export const HERCULES_ARENA={start:21300,chaseStart:23220,ruinsStart:26740,end:28660};
export const HERCULES_TRANSFORM_SECONDS=6.4;
/** Deterministic fight director used by the actual Hercules entity, never a demo fight. */
export class HerculesSetpiece {
 readonly objects=new ObjectRegistry();
 mode:SetpieceMode='GOD';action:CarryAction='NONE';phase:1|2|3=1;
 time=0;actionTime=0;phaseTime=0;cooldown=2;slamTime=0;slamCycle=0;vulnerable=false;
 held:string|null=null;warning:{x:number;y:number;r:number;left:number;kind:'car'|'slam'}|null=null;
 transition:SetpieceTransition|null=null;
 private finalizerCount=0;private readonly milestones=new Set<string>();
 private target={x:0,y:900};private impactIds=0;
 constructor(readonly body:TitanBody,private port:SetpiecePort){this.seed();}
 private seed():void {
  const add=(id:string,kind:string,x:number,y:number,w:number,h:number,m=1)=>this.objects.add(id,kind,x,y,kind==='car'?760:w,kind==='car'?260:h,m);
  add('sedan-west','car',21830,837,420,190,8);add('sedan-east','car',22780,850,420,190,8);
  add('post-arena','post',22450,790,92,520,3);add('column-arena','column',21420,785,175,470,6);
  add('container-arena','container',21530,1020,350,215,5);
  add('motorcycle-arena','motorcycle',23000,1020,360,220,4);
  for(let i=0;i<4;i++){add('wall-'+i,'wall',23620+i*770,788,510,560,12);add('chase-car-'+i,'car',23910+i*770,820,420,190,8);}
  add('ruins-column','column',27820,805,175,470,6);add('ruins-car','car',28280,840,420,190,8);
 }
 private emit(kind:SetpieceEvent['kind'],o?:WorldObject,x=this.body.x,y=this.body.y):void {this.port.event({kind,x,y,object:o?.id});}
 enterDivine():void {if(this.phase!==1)return;this.phase=2;this.mode='DIVINE';this.cooldown=36;}
 beginTransformation():void {
  if(this.phase===3||this.mode==='TRANSFORM'||this.mode==='DEFEATED')return;
  this.cancelCarry();this.warning=null;this.mode='TRANSFORM';this.phaseTime=0;this.vulnerable=false;this.emit('transform');
  this.transition=new SetpieceTransition(HERCULES_TRANSFORM_SECONDS,()=>this.finishTransformation());
 }
 private finishTransformation():void {
  this.finalizerCount++;this.phase=3;this.mode='CHASE';this.phaseTime=0;this.slamTime=0;this.slamCycle=0;this.warning=null;
  for(const o of this.objects.objects)if(o.origin.x<HERCULES_ARENA.chaseStart){
    if(o.target){o.x=o.target.x;o.y=o.target.y;}
    o.z=0;o.angle=0;o.owner=null;o.flight=undefined;o.state='IMPACTED';o.age=0;o.damage=1;
    this.emit('collapse',o,o.x,o.y);
  }
  this.emit('chase');
 }
 skip():void {this.transition?.skip();}
 get transformationApplications():number {return this.finalizerCount;}
 get pose():number {return this.action==='GRAB'?0:this.action==='LIFT'?1:this.action==='AIM'?2:3;}
 get carrying():boolean {return this.action!=='NONE';}
 get giantPose():string {if(this.mode==='TRANSFORM')return 'transform_'+Math.min(3,Math.floor(this.phaseTime/1.6));if(this.mode==='DEFEATED')return 'giant_death';if(this.mode==='PURSUIT')return Math.floor(this.time*8)%2?'giant_run_alt':'giant_run';if(this.slamTime>=1.4&&this.slamTime<1.65&&this.vulnerable)return 'giant_slam';if(this.vulnerable)return 'giant_recover';if(this.warning)return 'giant_anticipate';return this.mode==='CHASE'?(Math.floor(this.time*7)%2?'giant_run_alt':'giant_run'):'giant_idle';}
 canDamage():boolean {return !['TRANSFORM','CHASE','PURSUIT','DEFEATED'].includes(this.mode)&&(this.phase<3||this.vulnerable);}
 beginPursuit():void {if(this.phase!==3||this.mode==='PURSUIT'||this.mode==='DEFEATED')return;this.cancelCarry();this.mode='PURSUIT';this.phaseTime=0;this.vulnerable=false;this.body.facing=1;}
 /** Returns true when the setpiece owns this boss tick. */
 tick(player:{x:number;y:number},eligible=true):boolean {
  this.time+=DT;this.phaseTime+=DT;this.target={x:player.x,y:player.y};
  this.objects.tick(DT,o=>{this.emit('impact',o,o.x,o.y);this.port.damage(o.x,o.y,155,150,18,'car-'+(++this.impactIds));if(this.warning?.kind==='car')this.warning=null;});
  if(this.phase<3&&this.warning)this.warning.left=Math.max(0,this.warning.left-DT);
  if(this.mode==='DEFEATED')return false;
  if(this.mode==='TRANSFORM'){this.transition?.tick(DT);return true;}
  if(this.mode==='PURSUIT')return true;
  if(this.phase===3){this.tickGiant(player);return true;}
  if(this.phase===2){
   if(this.action==='NONE'&&eligible&&--this.cooldown<=0){
    const candidate=this.objects.nearest(this.body.x,this.body.y,o=>o.x>=21300&&o.x<23220);
    if(candidate&&candidate.x>=21300&&candidate.x<23220&&this.objects.reserve(candidate,'hercules')){this.held=candidate.id;this.action='APPROACH';this.actionTime=0;}
    else this.cooldown=150;
   }
   if(this.carrying){if(!this.tickRecovery())this.tickCarry();return true;}
  }
  return false;
 }
 requestThrow():boolean {if(this.phase!==2||this.carrying)return false;this.cooldown=0;return true;}
 private next(action:CarryAction):void {this.action=action;this.actionTime=0;}
 private tickCarry():void {
  const o=this.objects.objects.find(o=>o.id===this.held);if(!o||o.owner!=='hercules'){this.cancelCarry();return;}
  this.actionTime+=DT;
  if(this.action==='APPROACH'){
   const dx=o.x-this.body.x,dy=o.y-this.body.y;this.body.facing=dx<0?-1:1;
   this.body.x+=Math.sign(dx)*Math.min(Math.abs(dx),185*DT);this.body.y+=Math.sign(dy)*Math.min(Math.abs(dy),100*DT);
   if(Math.abs(dx)<15&&Math.abs(dy)<10)this.next('GRAB');return;
  }
  if(this.action==='GRAB'&&this.actionTime>.5){this.objects.grab(o,'hercules');this.emit('pickup',o);this.next('LIFT');}
  if(this.action==='LIFT'||this.action==='AIM'||this.action==='THROW'){
   const socket=this.port.hand(this.pose);const t=this.action==='LIFT'?Math.min(1,this.actionTime/.8):1;
   o.x=o.origin.x+(socket.x-o.origin.x)*t;o.y=o.origin.y+(socket.y-o.origin.y)*t;o.z=(socket.z-o.height*(1-o.grip.y))*t;o.angle=0;
  }
  if(this.action==='LIFT'&&this.actionTime>=.8){this.objects.lift(o,'hercules');this.next('AIM');this.body.facing=this.target.x<this.body.x?-1:1;this.warning={x:this.target.x,y:this.target.y,r:155,left:1.1+.2+1.15,kind:'car'};this.emit('lift',o);this.emit('warn',o,this.target.x,this.target.y);}
  if(this.action==='AIM'&&this.actionTime>=1.1)this.next('THROW');
  if(this.action==='THROW'&&this.actionTime>=.2){const dest=this.warning!;this.objects.launch(o,'hercules',dest);this.emit('throw',o);this.held=null;this.next('RECOVER');}
  // RECOVER no longer owns an object; handled before looking up the next tick.
 }
 private tickGiant(player:{x:number;y:number}):void {
  if(this.mode==='CHASE'){
   this.body.x=Math.max(21500,player.x-530);this.body.y=878;
   for(const o of this.objects.objects)if(o.kind==='wall'&&player.x>o.x-400&&!this.milestones.has(o.id)){this.milestones.add(o.id);this.objects.damage(o,1);this.emit('collapse',o,o.x,o.y);}
   if(player.x>=HERCULES_ARENA.ruinsStart+250){this.mode='RUINS';this.phaseTime=0;this.slamTime=0;this.vulnerable=false;this.warning=null;this.body.x=HERCULES_ARENA.ruinsStart+1250;this.body.y=900;this.body.facing=-1;this.emit('ruins');}
  }
  this.slamTime+=DT;
  if(this.slamTime>=.25&&!this.warning&&!this.vulnerable){this.warning={x:Math.min(HERCULES_ARENA.end-220,player.x+(this.mode==='CHASE'&&this.slamCycle%2===0?220:0)),y:player.y,r:180,left:1.15,kind:'slam'};this.emit('warn',undefined,this.warning.x,this.warning.y);}
  if(this.warning){this.warning.left-=DT;if(this.warning.left<=0){const p=this.warning;this.warning=null;this.emit('slam',undefined,p.x,p.y);this.port.damage(p.x,p.y,p.r,110,22,'slam-'+(++this.slamCycle));
    for(const o of this.objects.objects)if(Math.abs(o.x-p.x)<300&&o.state==='INTACT'){this.objects.damage(o,1);this.emit('collapse',o,o.x,o.y);}
    this.vulnerable=true;this.slamTime=1.4;if(this.mode==='RUINS'){
      const right=p.x<HERCULES_ARENA.end-800;
      this.body.x=Math.min(HERCULES_ARENA.end-400,Math.max(HERCULES_ARENA.ruinsStart+400,p.x+(right?430:-430)));
      this.body.facing=right?-1:1;this.body.y=p.y;this.emit('exposed');
    }
   }else if(this.mode==='RUINS'){
     const right=this.warning.x<HERCULES_ARENA.end-800;
     const destination=Math.min(HERCULES_ARENA.end-400,Math.max(HERCULES_ARENA.ruinsStart+400,this.warning.x+(right?430:-430)));
     this.body.x+=(destination-this.body.x)*.14;this.body.y+=(this.warning.y-this.body.y)*.14;this.body.facing=right?-1:1;
   }}
  if(this.vulnerable&&this.slamTime>4.5){this.vulnerable=false;this.slamTime=0;}
 }
 tickRecovery():boolean {if(this.action!=='RECOVER')return false;this.actionTime+=DT;if(this.actionTime>1.1){this.next('NONE');this.cooldown=300;}return true;}
 cancelCarry():void {this.objects.release('hercules');this.held=null;this.action='NONE';this.actionTime=0;this.warning=null;}
 defeat():void {this.cancelCarry();this.mode='DEFEATED';this.warning=null;}
 checkpoint():HerculesCheckpoint {return structuredClone({mode:this.mode,phase:this.phase,objects:this.objects.snapshot(),milestones:[...this.milestones],body:{...this.body},time:this.time,action:this.action,actionTime:this.actionTime,phaseTime:this.phaseTime,cooldown:this.cooldown,slamTime:this.slamTime,slamCycle:this.slamCycle,vulnerable:this.vulnerable,held:this.held,warning:this.warning,applications:this.finalizerCount});}
 restore(snapshot:HerculesCheckpoint):void {
  const s=structuredClone(snapshot);this.objects.restore(s.objects);this.milestones.clear();for(const id of s.milestones)this.milestones.add(id);
  Object.assign(this.body,s.body);this.mode=s.mode;this.phase=s.phase;this.time=s.time;this.action=s.action;this.actionTime=s.actionTime;this.phaseTime=s.phaseTime;this.cooldown=s.cooldown;this.slamTime=s.slamTime;this.slamCycle=s.slamCycle;this.vulnerable=s.vulnerable;this.held=s.held;this.warning=s.warning;this.finalizerCount=s.applications;
  this.transition=this.mode==='TRANSFORM'?new SetpieceTransition(HERCULES_TRANSFORM_SECONDS,()=>this.finishTransformation()):null;
  if(this.transition)this.transition.elapsed=this.phaseTime;
 }
 restart(phase:1|2|3):void {
  this.objects.clear();this.seed();this.milestones.clear();this.cancelCarry();this.phase=1;this.mode='GOD';this.phaseTime=0;this.slamTime=0;this.vulnerable=false;this.finalizerCount=0;this.transition=null;this.body.x=22620;this.body.y=900;
  if(phase>=2)this.enterDivine();if(phase===3){this.beginTransformation();this.skip();}
 }
}
