import type {WorldEvent} from './types';
type Field={kind:'time'|'wind'|'heat'|'electric';x:number;y:number;radius:number;left:number;power:number;direction:number;id?:string};
export class WorldPresentationState {
 private fields:Field[]=[];windStrength=0;stormIntensity=0;ambientDensity=1;calm=0;criticalMs=0;
 onEvent(ev:WorldEvent):void {
  const id=(ev.sourceId??'').toLowerCase();
  if(ev.kind==='BOSS_PHASE'){
   if(id==='thor'){this.windStrength=.5;this.stormIntensity=Math.min(1,(ev.phase??2)*.3);}
   if(id==='zeus')this.stormIntensity=Math.min(1,(ev.phase??2)*.25);
   if(id==='susanoo')this.windStrength=.9;
   if(id==='buda'){this.calm=.85;this.ambientDensity=.3;}
  }
  if(ev.kind==='ENCOUNTER_CLEAR'){this.calm=0;this.ambientDensity=1;}
  if(ev.kind==='ULTIMATE_START'||ev.kind==='BOSS_PHASE'||ev.kind==='TRANSFORMATION_COMPLETE')this.criticalMs=700;
  if(ev.kind==='TIME_RESUME'){this.fields=this.fields.filter(f=>f.kind!=='time'||ev.id&&f.id!==ev.id);return;}
  const kind=ev.kind==='TIME_STOP'||ev.kind==='TIME_SLOW'?'time':ev.kind==='WIND_BLAST'?'wind':ev.kind==='FIRE_BLAST'?'heat':ev.kind==='PLAYER_ELECTRIC_IMPACT'||ev.kind==='ELECTRIC_DISCHARGE'||ev.element==='ELECTRIC'?'electric':null;
  if(!kind)return;
  if(this.fields.length>=12)this.fields.shift();
  this.fields.push({kind,x:ev.x,y:ev.y,radius:ev.radius??400,left:Math.min(5000,ev.durationMs??(kind==='time'?1000:kind==='electric'?75:700)),power:kind==='time'?(ev.kind==='TIME_STOP'?0:Math.max(0,Math.min(1,ev.timeScale??.3))):ev.power??1,direction:ev.direction??1,id:ev.id});
 }
 update(dt:number):void {this.criticalMs=Math.max(0,this.criticalMs-dt);for(const f of this.fields)f.left-=dt;this.fields=this.fields.filter(f=>f.left>0);}
 readonly sample=(x:number,y:number)=>{
  let timeScale=1-this.calm*.5,windX=this.windStrength*70*(1-this.calm),windY=0,rainSuppression=0,electricLight=0;
  for(const f of this.fields){const d=Math.hypot(x-f.x,(y-f.y)*.7);if(d>=f.radius)continue;const k=1-d/f.radius;
   if(f.kind==='time')timeScale=Math.min(timeScale,f.power);
   if(f.kind==='wind'){windX+=f.direction*f.power*220*k;windY-=35*f.power*k;}
   if(f.kind==='heat')rainSuppression=Math.max(rainSuppression,k);
   if(f.kind==='electric')electricLight=Math.max(electricLight,k);
  }
  return {timeScale,windX,windY,rainSuppression,electricLight,windScale:1-this.calm,ambientDensity:this.criticalMs>0?.35:this.ambientDensity};
 };
 get activeFields():number{return this.fields.length;}
 clear():void {this.fields=[];this.windStrength=this.stormIntensity=this.calm=this.criticalMs=0;this.ambientDensity=1;}
}
