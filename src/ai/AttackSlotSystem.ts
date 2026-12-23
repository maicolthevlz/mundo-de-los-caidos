export interface AttackCandidate {side:1|-1;waited:number;dead:boolean;state?:string;hasToken?:boolean}
/** Existing director's attack tokens, extracted rather than duplicated. */
export class AttackSlotSystem<T extends AttackCandidate> {
 readonly attackers=new Set<T>();
 maxAttackers=2;
 protected reserved=0;
 protected clock=0;
 private leased=new Map<T,number>();
 request(e:T):boolean {
  if(e.dead)return false;
  if(this.attackers.has(e))return true;
  if(this.attackers.size>=Math.max(0,this.maxAttackers-this.reserved))return false;
  if(e.waited<70&&[...this.attackers].some(a=>a.side===e.side))return false;
  this.attackers.add(e);this.leased.set(e,this.clock);return true;
 }
 release(e:T):void {this.attackers.delete(e);this.leased.delete(e);}
 tick(live:readonly T[]):void {
  this.clock++;
  for(const e of this.attackers)if(e.dead||!live.includes(e)||e.state==='KNOCKDOWN'||e.state==='HIT'||e.state==='GRABBED'||this.clock-(this.leased.get(e)??this.clock)>300&&e.state!=='ATTACK'){this.release(e);e.hasToken=false;}
  const cap=Math.max(0,this.maxAttackers-this.reserved);
  for(const e of [...this.attackers].sort((a,b)=>a.waited-b.waited))if(this.attackers.size>cap&&e.state!=='ATTACK'){this.release(e);e.hasToken=false;}
 }
 get slotsUsed():number{return this.attackers.size+this.reserved;}
}
