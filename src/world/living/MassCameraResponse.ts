import type {MassClass,ImpactForce} from './ImpactResponseSystem';
export class MassCameraResponse {
 private last=-99999;
 step(mass:MassClass,now:number,step:number):{amp:number;frames:number}|null {
  if(!['HEAVY','GIANT','DIVINE'].includes(mass)||step%6!==0||now-this.last<2400)return null;
  this.last=now;return {amp:mass==='HEAVY'?.35:.65,frames:4};
 }
 static landing(mass:MassClass,force:ImpactForce):{amp:number;frames:number} {
  const amp=mass==='LIGHT'?0:mass==='NORMAL'?1:mass==='HEAVY'?2.5:mass==='GIANT'?7:5;
  return {amp:Math.min(10,amp*(force==='DIVINE'?1.25:1)),frames:mass==='GIANT'||mass==='DIVINE'?10:5};
 }
}
