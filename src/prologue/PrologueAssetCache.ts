export interface PrologueAssetPort {has(key:string):boolean;load(key:string):Promise<void>;cancel(key:string):void;remove(key:string):void;}
type Entry={state:'queued'|'loading'|'ready'|'error';attempts:number;token:number};
/** Bounded, cancellable window of PNGs: current shot, outgoing shot and next shot. */
export class PrologueAssetCache {
 private entries=new Map<string,Entry>();private wanted=new Set<string>();private active=0;private serial=0;private closed=false;
 constructor(private port:PrologueAssetPort,private concurrency=4){}
 ensure(keys:Iterable<string>):void {
  if(this.closed)return;this.wanted=new Set(keys);
  for(const [key,e] of this.entries)if(!this.wanted.has(key)){
   this.entries.delete(key);if(e.state==='loading')this.port.cancel(key);if(e.state==='ready')this.port.remove(key);
  }
  for(const key of this.wanted){
   const e=this.entries.get(key);if(e?.state==='ready'&&!this.port.has(key))this.entries.delete(key);
   if(!this.entries.has(key))this.entries.set(key,{state:this.port.has(key)?'ready':'queued',attempts:0,token:++this.serial});
  }
  this.pump();
 }
 ready(keys:Iterable<string>):boolean{return [...keys].every(k=>this.entries.get(k)?.state==='ready'&&this.port.has(k));}
 failed(keys:Iterable<string>):boolean{return [...keys].some(k=>this.entries.get(k)?.state==='error');}
 retry():void {for(const e of this.entries.values())if(e.state==='error'){e.state='queued';e.attempts=0;}this.pump();}
 get debug(){return {wanted:this.wanted.size,active:this.active,ready:[...this.entries.values()].filter(e=>e.state==='ready').length,failed:[...this.entries.values()].filter(e=>e.state==='error').length};}
 private pump():void {
  if(this.closed)return;
  for(const [key,e] of this.entries){
   if(this.active>=this.concurrency)break;if(e.state!=='queued')continue;
   this.active++;e.state='loading';e.attempts++;
   Promise.resolve().then(()=>{if(this.closed||this.entries.get(key)!==e)throw Error('Canceled');return this.port.load(key);}).then(()=>{
    if(this.closed||this.entries.get(key)!==e){if(!this.entries.has(key))this.port.remove(key);return;}e.state='ready';
   }).catch(()=>{
    if(this.closed||this.entries.get(key)!==e)return;e.state=e.attempts<2?'queued':'error';
   }).finally(()=>{this.active--;this.pump();});
  }
 }
 destroy():void {
  if(this.closed)return;this.closed=true;
  for(const [key,e] of this.entries){if(e.state==='loading')this.port.cancel(key);if(e.state==='ready')this.port.remove(key);}
  this.entries.clear();this.wanted.clear();
 }
}
