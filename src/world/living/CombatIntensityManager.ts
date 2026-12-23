export interface IntensityInput {enemies:number;elites:number;bossPhase:number;combo:number;hpRatio:number;incoming:number;encounter:boolean}
/** Presentation-only signal. No damage, health, spawn count or AI stats are written. */
export class CombatIntensityManager {
 value=0;target=0;
 update(input:IntensityInput,dt:number):number {
  this.target=Math.max(0,Math.min(1,input.enemies*.065+input.elites*.12+(input.bossPhase>0?.28+input.bossPhase*.06:0)+Math.min(.16,input.combo*.009)+Math.min(.18,input.incoming*.06)+(input.enemies&&input.hpRatio<.3?.1:0)+(input.encounter?.08:0)));
  this.value+=(this.target-this.value)*(1-Math.exp(-dt/(this.target>this.value?1000:2800)));
  if(this.value<.001)this.value=0;return this.value;
 }
 reset():void {this.value=this.target=0;}
}
