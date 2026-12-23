export type PursuitState='BOARDING'|'DRIVING'|'FAILED'|'VICTORY';
export type BossAction='RUN'|'JUMP'|'CAR'|'POST'|'COLLAPSE'|'COUNTER';
export interface PursuitInput {x:number;y:number;fire:boolean;dodge:boolean;jump?:boolean;charge?:boolean;}
export interface Bike {id:number;type:'rammer'|'gunner'|'heavy'|'interceptor';x:number;y:number;hp:number;age:number;shotIn:number;state:'ENTER'|'ATTACK'|'CRASH';crashTime:number;attack:number;lane:number;fromRear:boolean;}
export interface RideShot {id:number;x:number;y:number;originX:number;previousX:number;speed:number;hostile:boolean;life:number;z:number;originZ:number;targetZ:number;targetDistance:number;damage:number;charged:boolean;originY?:number;targetY?:number;}
export interface RoadThreat {id:number;kind:'car'|'post'|'rubble'|'wave'|'counter'|'gap'|'wreck';x:number;y:number;z:number;age:number;warning:number;life:number;damage:number;radius:number;resolved:boolean;}
export interface PursuitEvent {kind:'fire'|'charged'|'melee'|'intercept'|'bikeShot'|'bikeSlash'|'bikeCrash'|'vehicleHit'|'bossHit'|'bossTell'|'landing'|'throw'|'collapse'|'impact'|'failed'|'victory'|'driving';x:number;y:number;}
export interface PursuitPort {event(e:PursuitEvent):void;bossHp():number;hitBoss(damage:number):void;hitHero?(damage:number):boolean;muzzle?():{offsetX:number;height:number};}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const ease=(v:number)=>v*v*(3-2*v);
// =====================================================================
//  Operación Campaña Legendaria · §15 PERSECUCIÓN DE HÉRCULES — 12 etapas (3–5 min).
//  Cada etapa cambia la mezcla de motoristas, la cadencia y el repertorio de
//  Hércules y añade un peligro propio del tramo: coches en llamas, puente que se
//  abre (grietas: cambiar de carril o SALTAR con la moto), rampas, túnel…
//  La vida de Hércules baja por bandas: hasta el ALCANCE FINAL no puede caer
//  (cada etapa solo desbloquea su parte), así que la huida dura lo que debe.
// =====================================================================
type BikeType=Bike['type'];
export interface PursuitStage {label:string;until:number;gap:number;mix:BikeType[];actions:BossAction[];every:number;hazard?:'wreck'|'gap'|'gap2'|'ramp'|'rubble';hazardEvery?:number;rear?:boolean;dark?:boolean}
export const PURSUIT_STAGES:PursuitStage[]=[
 {label:'CALLES DESTRUIDAS',until:16,gap:2.6,mix:['rammer','rammer','gunner'],actions:['JUMP'],every:11},
 {label:'EMBOSCADA MOTORIZADA',until:32,gap:2.1,mix:['rammer','gunner'],actions:['JUMP','CAR'],every:9.5},
 {label:'AUTOPISTA EN LLAMAS',until:50,gap:2.6,mix:['rammer','gunner'],actions:['CAR'],every:10,hazard:'wreck',hazardEvery:2.4},
 {label:'LLUVIA DE ESCOMBROS',until:66,gap:2.8,mix:['rammer','heavy'],actions:['COLLAPSE'],every:6.5,hazard:'rubble',hazardEvery:3.2},
 {label:'CONVOY PESADO',until:84,gap:2.2,mix:['heavy','rammer','heavy'],actions:['JUMP','POST'],every:9},
 {label:'EL TÚNEL',until:100,gap:2,mix:['interceptor','rammer'],actions:['COUNTER'],every:8,rear:true,dark:true},
 {label:'EL PUENTE QUE SE ABRE',until:118,gap:3,mix:['gunner'],actions:['JUMP'],every:10,hazard:'gap2',hazardEvery:2.4},
 {label:'FRANCOTIRADORES',until:134,gap:1.8,mix:['gunner','gunner','interceptor'],actions:['POST','CAR'],every:9},
 {label:'LAS RAMPAS',until:150,gap:3.2,mix:['rammer'],actions:['JUMP'],every:11,hazard:'ramp',hazardEvery:1.7},
 {label:'HÉRCULES ENFURECIDO',until:168,gap:2.6,mix:['rammer','gunner','heavy','interceptor'],actions:['JUMP','CAR','POST','COLLAPSE','COUNTER'],every:5.5},
 {label:'TORMENTA DE COCHES',until:186,gap:2.8,mix:['rammer','gunner'],actions:['CAR','POST'],every:5,hazard:'wreck',hazardEvery:3},
 {label:'ALCANCE FINAL',until:Infinity,gap:2.3,mix:['rammer','gunner','heavy','interceptor'],actions:['JUMP','CAR','POST','COLLAPSE','COUNTER'],every:7.5},
];
const LANES=[845,925,990] as const;
/** Combat coordinates are local to the moving road. Hero/vehicle never accumulate world drift. */
export class VehiclePursuit {
 state:PursuitState='BOARDING';time=0;driveTime=0;distance=0;speed=0;
 vehicle={x:-450,y:945,hp:180,maxHp:180,invuln:0,dodge:0,dodgeCd:0};
 hero={x:0,z:0,vz:0,charge:0,jumpCd:0,hurt:0,invuln:0};failureReason:'vehicle'|'hero'|null=null;
 boss={x:1490,y:930,z:0,action:'RUN' as BossAction,actionTime:0,recover:0,targetY:945};bikes:Bike[]=[];shots:RideShot[]=[];threats:RoadThreat[]=[];
 private spawnAt=1.2;private hazardAt=3;private startHp=-1;private sequence=0;private shotId=0;private fireCd=0;
 private meleeCd=0;private bossHitCd=0;private threatId=0;private nextAction=5;private actionIndex=0;private attackReleased=false;private previousCharge=false;private distanceKick=0;
 shotPose=0;damageFlash=0;meleePose=0;impactShake=0;victoryTime=0;
 failureAt:number|null=null;
 throttle=0;
 /** Reanudación desde un punto intermedio (checkpoint de mitad de ruta): se aplica al terminar el embarque. */
 private resumeAt:{driveTime:number;startHp:number}|null=null;
 constructor(private readonly port:PursuitPort,readonly motorcycle=false){}
 /** La persecución dura 12 etapas (3 min o más): perderla al final no obliga a repetirla entera. */
 resumeFrom(driveTime:number,startHp:number):void {this.resumeAt={driveTime,startHp};}
 /** Primera etapa reanudable (EL PUENTE QUE SE ABRE, mitad de la ruta). */
 static readonly MID_STAGE=6;
 get midReached():boolean {return this.state==='DRIVING'&&this.stageIndex>=VehiclePursuit.MID_STAGE;}
 get startBossHp():number {return this.startHp;}
 get holdsHero():boolean {return this.state!=='FAILED';}
 get boardingProgress():number {return Math.min(1,this.time/2.6);}
 get dodging():boolean {return this.vehicle.dodge>0;}
 get stageIndex():number {const i=PURSUIT_STAGES.findIndex(st=>this.driveTime<st.until);return i<0?PURSUIT_STAGES.length-1:i;}
 get stage():PursuitStage {return PURSUIT_STAGES[this.stageIndex];}
 get section():string {return this.state==='BOARDING'?'SALIDA DE LA ARENA':`${this.stageIndex+1}/12 · ${this.stage.label}`;}
 /** Vida mínima de Hércules en la etapa actual (banda que aún no se puede quitar). */
 get bossFloor():number {if(this.startHp<0)return 0;const i=this.stageIndex,n=PURSUIT_STAGES.length;return i>=n-1?0:this.startHp*(n-1-i)/n;}
 private emit(kind:PursuitEvent['kind'],x=this.vehicle.x,y=this.vehicle.y):void {this.port.event({kind,x,y});}
 tick(input:PursuitInput,dt=1/60):void {
  this.time+=dt;this.damageFlash=Math.max(0,this.damageFlash-dt);this.shotPose=Math.max(0,this.shotPose-dt);this.meleePose=Math.max(0,this.meleePose-dt);this.impactShake=Math.max(0,this.impactShake-dt);
  if(this.state==='FAILED')return;
  if(this.state==='VICTORY'){this.victoryTime+=dt;this.speed=Math.max(0,this.speed-dt*180);this.distance+=this.speed*dt;return;}
  if(this.state==='BOARDING'){
   const p=ease(this.boardingProgress);this.vehicle.x=-450+1010*p;this.speed=580*p;this.distance+=this.speed*dt;
   if(this.boardingProgress===1){this.state='DRIVING';this.startHp=this.port.bossHp();
    const r=this.resumeAt;if(r){this.resumeAt=null;this.startHp=r.startHp;this.driveTime=r.driveTime;this.spawnAt=r.driveTime+1.2;this.hazardAt=r.driveTime+3;this.nextAction=r.driveTime+5;}
    this.emit('driving');}return;
  }
  this.driveTime+=dt;
  this.throttle+=(clamp(input.x,-1,1)-this.throttle)*Math.min(1,dt*7);
  this.speed=580+35*Math.sin(this.driveTime*.4)+(this.motorcycle?170*this.throttle:0);
  this.distance+=this.speed*dt;
  const v=this.vehicle;v.invuln=Math.max(0,v.invuln-dt);v.dodgeCd=Math.max(0,v.dodgeCd-dt);v.dodge=Math.max(0,v.dodge-dt);this.fireCd=Math.max(0,this.fireCd-dt);
  this.meleeCd=Math.max(0,this.meleeCd-dt);this.bossHitCd=Math.max(0,this.bossHitCd-dt);const h=this.hero;h.jumpCd=Math.max(0,h.jumpCd-dt);
  h.hurt=Math.max(0,h.hurt-dt);h.invuln=Math.max(0,h.invuln-dt);
  if(input.dodge&&v.dodgeCd<=0){v.dodge=.55;v.dodgeCd=1.35;}
  if(input.jump&&h.z===0&&h.jumpCd<=0){h.vz=640;h.jumpCd=.8;}
  h.vz-=1900*dt;h.z=Math.max(0,h.z+h.vz*dt);if(h.z===0)h.vz=0;
  h.x=this.motorcycle?0:clamp(h.x+input.x*(this.dodging?280:145)*dt,-105,75);
  const move=(this.dodging?420:205)*dt;
  v.x=clamp(v.x+clamp(input.x,-1,1)*move,370,790);v.y=clamp(v.y+clamp(input.y,-1,1)*move,825,1005);
  this.tickBoss(dt);
  if(input.charge)h.charge=Math.min(1.25,h.charge+dt);
  else if(this.previousCharge){if(h.charge>=.55&&this.fireCd<=0)this.fire(true);else if(this.fireCd<=0)this.fire(false);h.charge=0;}
  this.previousCharge=!!input.charge;
  if(input.fire&&!input.charge&&this.fireCd===0)this.fire(false);
  if(input.fire&&this.meleeCd<=0){const near=this.bikes.find(b=>b.state!=='CRASH'&&Math.abs(b.x-(v.x+h.x))<350&&Math.abs(b.y-v.y)<65);if(near){near.hp-=2;this.meleeCd=.65;this.meleePose=.22;this.emit('melee',near.x,near.y);if(near.hp<=0)this.crash(near);}}
  const st=this.stage;
  if(this.driveTime>=this.spawnAt){this.spawn();this.spawnAt+=this.sequence%3===0?Math.max(1.4,st.gap-.9):st.gap;}
  if(st.hazard&&this.driveTime>=this.hazardAt){this.roadHazard(st);this.hazardAt=this.driveTime+(st.hazardEvery??3);}else if(!st.hazard)this.hazardAt=Math.max(this.hazardAt,this.driveTime+1.2);
  for(const b of this.bikes){
   b.age+=dt;
   if(b.state==='CRASH'){b.crashTime+=dt;b.x-=340*dt;continue;}
   b.state=b.age<1?'ENTER':'ATTACK';
   b.attack=Math.max(0,b.attack-dt);
   if(b.age<1){b.x+=(b.fromRear?410:-360)*dt;continue;}
   if(b.type!=='gunner'){
    b.y+=(v.y-b.y)*Math.min(1,dt*(b.type==='interceptor'?1.4:.7));b.x+=(b.fromRear?340:b.type==='heavy'?-230:b.type==='interceptor'?-440:-330)*dt;
    if(Math.abs(b.x-v.x)<450&&Math.abs(b.y-v.y)<65){b.shotIn-=dt;if(b.shotIn<.7)b.attack=.35;if(b.shotIn<=0){this.emit('bikeSlash',b.x,b.y);if(b.type==='heavy')this.hurtVehicle(23);else this.hurtHero(b.type==='interceptor'?8:10);this.crash(b);}}
   }else {b.x+=(clamp(v.x+670,1070,1460)-b.x)*Math.min(1,dt*1.7);b.y+=(b.lane-b.y)*Math.min(1,dt*2);b.shotIn-=dt;if(b.shotIn<=0){
    this.shots.push({id:++this.shotId,x:b.x-100,y:b.y,originY:b.y,targetY:v.y,originX:b.x-100,previousX:b.x-100,speed:-700,hostile:true,life:3,z:210,originZ:210,targetZ:210,targetDistance:Math.max(100,b.x-100-v.x),damage:9,charged:false});b.shotIn=3.4;b.attack=.32;this.emit('bikeShot',b.x-100,b.y);
   }}
  }
  for(const s of this.shots){
   if(s.life<=0)continue;
   s.previousX=s.x;s.x+=s.speed*dt;s.life-=dt;
   s.z=s.originZ+(s.targetZ-s.originZ)*Math.min(1,Math.abs(s.x-s.originX)/s.targetDistance);
   if(s.originY!==undefined&&s.targetY!==undefined)s.y=s.originY+(s.targetY-s.originY)*Math.min(1,Math.abs(s.x-s.originX)/s.targetDistance);
   const lo=Math.min(s.x,s.previousX),hi=Math.max(s.x,s.previousX);
   if(s.hostile){if(lo<v.x+205&&hi>v.x-205&&Math.abs(s.y-v.y)<60){s.life=0;this.hurtVehicle(s.damage);}continue;}
   const intercepted=this.shots.find(t=>t.hostile&&t.life>0&&Math.abs(t.y-s.y)<65&&Math.abs(t.z-s.z)<150&&t.x>lo-45&&t.x<hi+45);
   if(intercepted){intercepted.life=0;if(!s.charged)s.life=0;this.emit('intercept',s.x,s.y);if(s.life<=0)continue;}
   const target=this.bikes.filter(b=>b.state!=='CRASH'&&s.z<=300&&Math.abs(s.y-b.y)<63&&lo<b.x+100&&hi>b.x-100).sort((a,b)=>a.x-b.x)[0];
   if(target){target.hp-=s.charged?4:1;s.life=0;if(target.hp<=0)this.crash(target);continue;}
   if(this.driveTime>3&&this.boss.z<180&&this.bossHitCd===0&&Math.abs(s.y-this.boss.y)<78&&lo<this.boss.x+150&&hi>this.boss.x-150){s.life=0;this.bossHitCd=.55;const room=Math.max(0,this.port.bossHp()-this.bossFloor);if(room>0)this.port.hitBoss(Math.min(s.damage,room));this.distanceKick=Math.max(-130,this.distanceKick-14);this.emit('bossHit',this.boss.x,this.boss.y);}
  }
  for(const t of this.threats){t.age+=dt;if(t.age<t.warning){if(t.kind==='car'||t.kind==='post'){const lift=Math.max(0,(t.age-.3)/(t.warning-.3));t.x=this.boss.x+120-320*lift;t.z=240*lift;}continue;}t.life-=dt;const elapsed=t.age-t.warning;
   if(t.kind==='car'||t.kind==='post'){t.x-=750*dt;t.z=Math.max(0,240-240*elapsed);}
   if(t.kind==='wave')t.x-=820*dt;
   if(t.kind==='counter')t.x-=500*dt;
   if(t.kind==='rubble'){t.z=Math.max(0,750-1000*elapsed);if(t.z===0)t.x-=this.speed*dt;}
   if(t.kind==='gap'||t.kind==='wreck')t.x-=this.speed*dt*.92; // fijos en la calzada: vienen con la carretera
   if(t.kind==='gap'||t.kind==='wreck'){
    // Grieta: se evita cambiando de carril o saltando con la moto. Coche en llamas: solo cambiando de carril (o salto alto).
    const clear=this.motorcycle&&h.z>(t.kind==='gap'?55:150);
    if(!t.resolved&&Math.abs(t.x-v.x)<t.radius+120&&Math.abs(t.y-v.y)<55){if(clear){t.resolved=true;}else{t.resolved=true;this.hurtVehicle(t.damage);this.emit('impact',t.x,t.y);}}
    continue;
   }
   const threatReach=this.motorcycle?150:210;
   const intersectsHeight=this.motorcycle?t.z<h.z+220&&t.z+(t.kind==='wave'?34:160)>h.z:t.z<210;
   if(!t.resolved&&Math.abs(t.x-v.x)<t.radius+threatReach&&Math.abs(t.y-v.y)<65&&intersectsHeight){t.resolved=true;this.hurtVehicle(t.damage);this.emit('impact',t.x,t.y);}
  }
  this.shots=this.shots.filter(s=>s.life>0&&s.x>-250&&s.x<2250);
  this.bikes=this.bikes.filter(b=>b.x>-350&&(b.state!=='CRASH'||b.crashTime<1.3));
  this.threats=this.threats.filter(t=>t.life>0&&t.x>-400);
  if(this.vehicle.hp<=0||this.failureReason==='hero'){this.state='FAILED';this.failureReason??='vehicle';this.failureAt=this.time;this.shots=[];this.threats=[];this.speed=0;this.emit('failed');}
  else if(this.port.bossHp()<=0){this.state='VICTORY';this.shots=[];this.threats=[];for(const b of this.bikes)this.crash(b);this.emit('victory');}
 }
 private spawn():void {
  if(this.bikes.filter(b=>b.state!=='CRASH').length>=5)return;
  const st=this.stage,id=++this.sequence,type=st.mix[(id-1)%st.mix.length],fromRear=(type==='rammer'&&id%8===5)||(!!st.rear&&type==='interceptor'&&id%2===0);
  const lane=LANES[(id-1)%3];this.bikes.push({id,type,x:fromRear?-250:2110,y:lane,lane,hp:type==='heavy'?6:type==='gunner'?3:2,age:0,shotIn:type==='gunner'?1.7:type==='heavy'?1:.8,state:'ENTER',crashTime:0,attack:0,fromRear});
 }
 /** Peligro propio del tramo; nunca bloquea los tres carriles (siempre hay salida legible). */
 private roadHazard(st:PursuitStage):void {
  const k=this.sequence+Math.floor(this.driveTime*7);
  if(st.hazard==='rubble'){this.addThreat('rubble',this.vehicle.x+520+(k%3)*90,LANES[k%3],11,110,.8);return;}
  if(st.hazard==='wreck'){this.addThreat('wreck',2150,LANES[k%3],14,120,0);return;}
  if(st.hazard==='ramp'){this.addThreat('gap',2150,LANES[k%3],10,110,0);return;}
  const free=k%3;for(let i=0;i<3;i++)if(i!==free)this.addThreat('gap',2150,LANES[i],12,110,0); // puente: dos carriles abiertos, uno firme
 }
 private crash(b:Bike):void {if(b.state==='CRASH')return;b.state='CRASH';b.crashTime=0;this.emit('bikeCrash',b.x,b.y);}
 private hurtVehicle(damage:number):void {
  if(this.vehicle.invuln>0||this.dodging||this.state!=='DRIVING')return;
  this.vehicle.hp=Math.max(0,this.vehicle.hp-damage);this.vehicle.invuln=.85;this.damageFlash=.18;this.distanceKick=Math.min(180,this.distanceKick+65);this.emit('vehicleHit');
 }
 private hurtHero(damage:number):void {
  if(this.hero.invuln>0||this.dodging||this.hero.z>45)return;
  if(!this.port.hitHero){this.hurtVehicle(damage);return;}
  this.hero.invuln=.9;this.hero.hurt=.35;this.hero.charge=0;
  if(this.port.hitHero(damage))this.failureReason='hero';
 }
 private fire(charged:boolean):void {
  if(this.shots.filter(s=>!s.hostile).length>=14)return;
  const v=this.vehicle,m=this.port.muzzle?.()??{offsetX:85,height:410},x=v.x+m.offsetX+this.hero.x,z=m.height+this.hero.z;
  const target=this.bikes.filter(b=>b.state!=='CRASH'&&b.x>x&&Math.abs(b.y-v.y)<65).sort((a,b)=>a.x-b.x)[0];
  this.shots.push({id:++this.shotId,x,y:v.y,originX:x,previousX:x,speed:charged?1900:1480,hostile:false,life:1.5,z,originZ:z,targetZ:target?180:z,targetDistance:target?Math.max(80,target.x-x):900,damage:charged?2.4:1.05,charged});this.fireCd=charged?.65:.24;this.shotPose=charged?.35:.22;this.emit(charged?'charged':'fire',x,v.y);
 }
 private tickBoss(dt:number):void {
  const b=this.boss,v=this.vehicle;this.distanceKick*=Math.exp(-dt*.5);b.recover=Math.max(0,b.recover-dt);
  const target=v.x+880+this.distanceKick-Math.min(180,Math.max(0,this.driveTime-54)*4);
  b.x+=(clamp(target,1200,1770)-b.x)*Math.min(1,dt*1.7);b.y=925+58*Math.sin(this.driveTime*.42);
  if(b.action==='RUN'&&this.driveTime>=this.nextAction){const st=this.stage,list=st.actions;b.action=list[this.actionIndex++%list.length];b.actionTime=0;b.targetY=v.y;this.attackReleased=false;this.emit('bossTell',b.x,b.targetY);this.nextAction=this.driveTime+Math.max(3.4,st.every);if(b.action==='CAR'||b.action==='POST')this.addThreat(b.action==='CAR'?'car':'post',b.x+120,b.targetY,b.action==='CAR'?18:12,b.action==='CAR'?160:125,1.15);}
  if(b.action==='RUN')return;b.actionTime+=dt;const t=b.actionTime;
  if(b.action==='JUMP'){b.z=t<.85?0:t<2.15?Math.sin((t-.85)/1.3*Math.PI)*285:0;if(t>=2.15&&!this.attackReleased){this.attackReleased=true;this.impactShake=.55;this.emit('landing',b.x,b.y);this.addThreat('wave',b.x-170,b.targetY,9,150,0);}}
  else if(t>=1.15&&!this.attackReleased){this.attackReleased=true;
   if(b.action==='CAR'||b.action==='POST')this.emit('throw',b.x,b.targetY);
   if(b.action==='COLLAPSE'){this.addThreat('rubble',v.x+460,b.targetY,13,120,.65);this.emit('collapse',b.x,b.targetY);}
   if(b.action==='COUNTER'){this.addThreat('counter',b.x-250,b.targetY,15,150,0);this.emit('landing',b.x,b.targetY);}
  }
  if(t>=3.2){b.action='RUN';b.z=0;b.recover=2.4;}
 }
 private addThreat(kind:RoadThreat['kind'],x:number,y:number,damage:number,radius:number,warning:number):void {this.threats.push({id:++this.threatId,kind,x,y,z:kind==='rubble'?750:kind==='car'||kind==='post'?240:0,age:0,warning,life:kind==='gap'||kind==='wreck'?7:4,damage,radius,resolved:false});}
 debugAction(action:BossAction):void {if(this.state==='BOARDING')this.vehicle.x=560;this.state='DRIVING';this.time=Math.max(2.6,this.time);this.boss.action=action;this.boss.actionTime=0;this.boss.targetY=this.vehicle.y;this.attackReleased=false;this.nextAction=this.driveTime+10;this.emit('bossTell',this.boss.x,this.boss.targetY);if(action==='CAR'||action==='POST')this.addThreat(action==='CAR'?'car':'post',this.boss.x+120,this.boss.targetY,action==='CAR'?18:12,action==='CAR'?160:125,1.15);}
 snapshot():object {return structuredClone({state:this.state,time:this.time,driveTime:this.driveTime,distance:this.distance,speed:this.speed,vehicle:this.vehicle,hero:this.hero,boss:this.boss,bikes:this.bikes,shots:this.shots,threats:this.threats,spawnAt:this.spawnAt,hazardAt:this.hazardAt,startHp:this.startHp,sequence:this.sequence,shotId:this.shotId,threatId:this.threatId,fireCd:this.fireCd,meleeCd:this.meleeCd,bossHitCd:this.bossHitCd,nextAction:this.nextAction,actionIndex:this.actionIndex,attackReleased:this.attackReleased,previousCharge:this.previousCharge,distanceKick:this.distanceKick,shotPose:this.shotPose,meleePose:this.meleePose,damageFlash:this.damageFlash,impactShake:this.impactShake,victoryTime:this.victoryTime,failureAt:this.failureAt,failureReason:this.failureReason});}
 restore(snapshot:object):void {Object.assign(this,structuredClone(snapshot));}
}
