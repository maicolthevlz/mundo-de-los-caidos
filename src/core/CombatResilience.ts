import type {HitLevel} from '../config/types';
/** Per-victim budgets survive hit-state changes; they reset only after recovery. */
export class CombatResilience {
 wallUsed=false;groundUsed=false;armor=4;stagger=0;private recovery=0;
 takeBounce(kind:'wall'|'ground'):boolean {
  if(kind==='wall'){if(this.wallUsed)return false;this.wallUsed=true;}
  else {if(this.groundUsed)return false;this.groundUsed=true;}
  return true;
 }
 chipArmor(level:HitLevel):boolean {
  if(this.armor<=0)return false;
  this.armor=Math.max(0,this.armor-(level==='finisher'?3:level==='heavy'?2:1));this.recovery=180;
  if(this.armor===0){this.stagger=90;return true;}return false;
 }
 tick(recovered:boolean):void {
  if(this.stagger>0)this.stagger--;
  if(recovered){this.wallUsed=this.groundUsed=false;if(this.recovery>0&&--this.recovery===0)this.armor=4;}
 }
}
