import {COMBAT} from './combatPhysics';
/** Existing combat tuning, shared by launcher feedback and airborne recovery. */
export class JuggleResistance {
 static lift(hits:number):number{return Math.pow(COMBAT.juggle.vzScale,hits);}
 static gravity(hits:number,airFrames:number,massMul=1):number {const j=COMBAT.juggle;return (j.gravity+j.gravityPerHit*hits)*massMul*(airFrames>j.maxAirFrames?j.overtimeGravityMul:1);}
 static mustFall(hits:number):boolean {return hits>=COMBAT.juggle.max;}
}
