import {BackgroundEvents,type BgEventDef} from '../ambient/BackgroundEvent';
/** Extends the authored sector timeline; position, manual and interval triggers stay authoritative. */
export class ScriptedEnvironmentEventSystem<C> extends BackgroundEvents<C> {
 readonly recent:string[];
 constructor(defs:BgEventDef<C>[],ctx:C){
  const history:string[]=[];
  super(defs.map(d=>({...d,run:(c:C)=>{history.push(d.id);if(history.length>12)history.shift();d.run(c);}})),ctx);
  this.recent=history;
 }
}
