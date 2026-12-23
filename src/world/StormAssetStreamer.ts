import {STORM_RUNTIME_ASSETS} from '../data/level2Scenery';
import {stormAssetsForSector,stormAssetsForView,stormSectorAt,stormTextureBytes} from './StormAssetPlan';

export interface StormTexturePort {
 has(id:string):boolean;
 /** Complete each id once. Returns a listener cleanup, never resets a shared loader. */
 request(ids:string[],done:(id:string,ok:boolean)=>void):()=>void;
 remove(id:string):void;
}
/** Owns only level-local textures. Renderers must detach every image before
 * releaseUnused removes a texture; props and event state are never evicted. */
export class StormAssetStreamer {
 private wanted=new Set<string>();private pending=new Set<string>();private attempts=new Map<string,number>();
 private cleanups=new Set<()=>void>();private closed=false;private sector=-1;private scroll=0;
 private loaded=0;private evicted=0;
 constructor(private port:StormTexturePort){}
 has(id:string):boolean{return this.port.has(id);}
 retains(ids:Iterable<string>):boolean{return [...ids].every(id=>this.wanted.has(id));}
 available(ids:Iterable<string>):boolean{return [...ids].every(id=>this.has(id));}
 update(scroll:number):void {
  if(this.closed)return;this.scroll=scroll;
  const sector=stormSectorAt(scroll);
  if(this.sector!==sector){this.sector=sector;this.wanted=stormAssetsForSector(scroll);}
  const missing=[...this.wanted].filter(id=>!this.has(id)&&!this.pending.has(id)&&(this.attempts.get(id)??0)<2);
  if(!missing.length)return;
  for(const id of missing){this.pending.add(id);this.attempts.set(id,(this.attempts.get(id)??0)+1);}
  let left=missing.length,cleanup:(()=>void)|undefined;
  cleanup=this.port.request(missing,(id,ok)=>{
   if(this.closed||!this.pending.has(id))return;
   this.pending.delete(id);if(ok)this.loaded++;
   if(--left===0&&cleanup){cleanup();this.cleanups.delete(cleanup);}
  });
  if(left>0)this.cleanups.add(cleanup);else cleanup();
 }
 readyAt(scroll:number):boolean{return !this.closed&&this.available(stormAssetsForView(scroll));}
 retry():void {
  if(this.closed)return;
  for(const id of this.wanted)if(!this.has(id)&&!this.pending.has(id))this.attempts.delete(id);
  this.update(this.scroll);
 }
 get failed():string[]{return [...stormAssetsForView(this.scroll)].filter(id=>!this.has(id)&&!this.pending.has(id)&&(this.attempts.get(id)??0)>=2);}
 releaseUnused(detach:(ids:Set<string>)=>void):void {
  if(this.closed||!this.readyAt(this.scroll))return;
  const victims=new Set(Object.keys(STORM_RUNTIME_ASSETS).filter(id=>this.has(id)&&!this.wanted.has(id)));
  if(!victims.size)return;detach(victims);
  for(const id of victims){this.port.remove(id);this.evicted++;this.attempts.delete(id);}
 }
 get debug(){const resident=Object.keys(STORM_RUNTIME_ASSETS).filter(id=>this.has(id));return {sector:this.sector,ready:this.readyAt(this.scroll),wanted:this.wanted.size,pending:this.pending.size,resident:resident.length,decodedBytesEstimate:stormTextureBytes(resident),loads:this.loaded,evictions:this.evicted,failed:this.failed};}
 destroy():void {
  if(this.closed)return;this.closed=true;for(const cleanup of this.cleanups)cleanup();this.cleanups.clear();this.pending.clear();
  // Called after scenery, particles and fighters have detached on SHUTDOWN.
  for(const id of Object.keys(STORM_RUNTIME_ASSETS))if(this.has(id))this.port.remove(id);
 }
}
