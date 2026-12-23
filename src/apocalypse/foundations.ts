/** Shared setpiece primitives. Seconds, world x/depth y, independent height z. */
export type ObjectState='INTACT'|'RESERVED'|'GRABBED'|'LIFTED'|'THROWN'|'IMPACTED'|'DESTROYED'|'RESIDUE';
export interface WorldObject {
 id:string;kind:string;x:number;y:number;z:number;width:number;height:number;mass:number;
 state:ObjectState;owner:string|null;damage:number;angle:number;age:number;
 origin:{x:number;y:number};target?:{x:number;y:number};flight?:{x:number;y:number;z:number;seconds:number};
 grabbable:boolean;throwable:boolean;destructible:boolean;uprootable:boolean;
 grip:{x:number;y:number};
}
export class ObjectRegistry {
 readonly objects:WorldObject[]=[];
 add(id:string,kind:string,x:number,y:number,width:number,height:number,mass=1):WorldObject {
  if(this.objects.some(o=>o.id===id))throw Error('Duplicate world object '+id);
  const o:WorldObject={id,kind,x,y,z:0,width,height,mass,state:'INTACT',owner:null,damage:0,angle:0,age:0,origin:{x,y},grabbable:true,throwable:true,destructible:true,uprootable:kind==='post'||kind==='column',grip:{x:.5,y:kind==='car'?.83:1}};
  this.objects.push(o);return o;
 }
 nearest(x:number,y:number,eligible:(o:WorldObject)=>boolean=()=>true):WorldObject|undefined {return this.objects.filter(o=>o.state==='INTACT'&&o.grabbable&&o.throwable&&eligible(o)).sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];}
 reserve(o:WorldObject,owner:string):boolean {if(o.state!=='INTACT'||!o.grabbable)return false;o.state='RESERVED';o.owner=owner;o.age=0;return true;}
 grab(o:WorldObject,owner:string):boolean {if(o.state!=='RESERVED'||o.owner!==owner)return false;o.state='GRABBED';o.age=0;return true;}
 lift(o:WorldObject,owner:string):boolean {if(o.state!=='GRABBED'||o.owner!==owner)return false;o.state='LIFTED';o.age=0;return true;}
 launch(o:WorldObject,owner:string,target:{x:number;y:number}):boolean {
  if(o.state!=='LIFTED'||o.owner!==owner)return false;
  o.state='THROWN';o.owner=null;o.target={...target};o.flight={x:o.x,y:o.y,z:o.z,seconds:1.15};o.age=0;return true;
 }
 release(owner:string):void {for(const o of this.objects)if(o.owner===owner){o.owner=null;o.age=0;if(o.state==='RESERVED')o.state='INTACT';else{o.state='IMPACTED';o.z=0;o.damage=1;}}}
 damage(o:WorldObject,power:number):boolean {if(!o.destructible||['THROWN','DESTROYED','RESIDUE'].includes(o.state))return false;o.damage=Math.min(1,o.damage+power);if(o.damage>=1){o.state='IMPACTED';o.age=0;o.owner=null;o.z=0;}return true;}
 tick(dt:number,onImpact:(o:WorldObject)=>void):void {
  for(const o of this.objects){
   o.age+=dt;
   if(o.state==='THROWN'&&o.flight&&o.target){
    const t=Math.min(1,o.age/o.flight.seconds);o.x=o.flight.x+(o.target.x-o.flight.x)*t;o.y=o.flight.y+(o.target.y-o.flight.y)*t;
    o.z=o.flight.z*(1-t)+540*Math.sin(Math.PI*t);o.angle=t*2.4;
    if(t>=1){o.state='IMPACTED';o.z=0;o.angle=0;o.damage=1;o.age=0;onImpact(o);}
   }else if(o.state==='IMPACTED'&&o.age>=.16){o.state='DESTROYED';o.age=0;}
   else if(o.state==='DESTROYED'&&o.age>=.65){o.state='RESIDUE';o.age=0;}
  }
 }
 snapshot():WorldObject[]{return structuredClone(this.objects);}
 restore(snapshot:WorldObject[]):void {this.objects.splice(0,this.objects.length,...structuredClone(snapshot));}
 clear():void {this.objects.length=0;}
}

/** All effects are applied by the same finalizer, whether played or skipped. */
export class SetpieceTransition {
 elapsed=0;finished=false;
 constructor(readonly duration:number,private readonly apply:()=>void){}
 tick(dt:number):void {if(this.finished)return;this.elapsed=Math.min(this.duration,this.elapsed+dt);if(this.elapsed>=this.duration)this.skip();}
 skip():void {if(this.finished)return;this.finished=true;this.elapsed=this.duration;this.apply();}
}
export class MovingSurface {
 x=0;y=0;visualY=0;
 moveTo(x:number,y:number,riders:{x:number;y:number;prevX:number;prevY:number}[]):void {
  const dx=x-this.x,dy=y-this.y;for(const r of riders){r.x+=dx;r.prevX+=dx;r.y+=dy;r.prevY+=dy;}this.x=x;this.y=y;
 }
 /** Parallax/rocking never alters the gameplay coordinate frame. */
 drift(seconds:number,amplitude=8):number {return this.visualY=Math.sin(seconds*.8)*amplitude;}
}
export class FlightEnvelope {
 height=0;airTime=0;vulnerable=false;
 tick(dt:number,desiredHeight:number):number {
  this.airTime=desiredHeight>160?this.airTime+dt:0;
  // Mandatory descent gives melee heroes an accessible counter window.
  const target=this.airTime>5?0:Math.max(0,desiredHeight);
  this.height+=Math.max(-680*dt,Math.min(420*dt,target-this.height));this.vulnerable=this.height<100;
  if(this.airTime>7&&this.vulnerable)this.airTime=0;return this.height;
 }
}
export interface GiantComponent {id:string;parent:string|null;x:number;y:number;pivotX:number;pivotY:number;angle:number;hp:number;maxHp:number;disabledFor:number;exposed:boolean;}
export class GiantComponents {
 constructor(readonly parts:GiantComponent[]){}
 hit(id:string,damage:number):boolean {const p=this.parts.find(p=>p.id===id);if(!p||!p.exposed||p.disabledFor>0)return false;p.hp=Math.max(0,p.hp-damage);if(p.hp===0)p.disabledFor=6;return true;}
 tick(dt:number):void {for(const p of this.parts)if(p.disabledFor>0){p.disabledFor=Math.max(0,p.disabledFor-dt);if(p.disabledFor===0)p.hp=p.maxHp;}}
}
