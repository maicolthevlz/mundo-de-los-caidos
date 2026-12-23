import type Phaser from 'phaser';
import {STORM_ASSETS} from '../data/level2Scenery';
import type {StormTexturePort} from './StormAssetStreamer';

/** Use Phaser's existing queue, including while FX are loading. Absolute URLs
 * isolate these images from another subsystem's Loader path setting. */
export function stormTexturePort(scene:Phaser.Scene):StormTexturePort {
 return {
  has:id=>scene.textures.exists(STORM_ASSETS[id].key),
  remove:id=>scene.textures.remove(STORM_ASSETS[id].key),
  request:(ids,done)=>{
   const files=new Map(ids.map(id=>[STORM_ASSETS[id].key,id]));const owned=new Map<string,Phaser.Loader.File>();const loader=scene.load;
   const added=(key:string,type:string,_loader:Phaser.Loader.LoaderPlugin,file:Phaser.Loader.File)=>{if(type==='image'&&files.has(key))owned.set(key,file);};
   const completed=(key:string,type:string)=>{if(type!=='image')return;const id=files.get(key);if(id){files.delete(key);owned.delete(key);done(id,scene.textures.exists(key));}};
   const failed=(file:Phaser.Loader.File)=>{const id=files.get(file.key);if(id){files.delete(file.key);owned.delete(file.key);done(id,false);}};
   const drained=()=>{
    // A shared Phaser loader may discard a queued image without sending its
    // per-file event. Settle the request so the streamer can retry the image.
    for(const key of [...files.keys()])completed(key,'image');
   };
   loader.on('addfile',added);loader.on('filecomplete',completed);loader.on('loaderror',failed);loader.on('complete',drained);
   for(const id of ids){const m=STORM_ASSETS[id];
    if(scene.textures.exists(m.key)){files.delete(m.key);done(id,true);continue;}
    loader.image({key:m.key,url:new URL(import.meta.env.BASE_URL+'assets/env/'+m.file,document.baseURI).href,xhrSettings:{responseType:'blob',timeout:15000}});
   }
   if(!loader.isLoading())loader.start();
   return ()=>{
    loader.off('addfile',added);loader.off('filecomplete',completed);loader.off('loaderror',failed);loader.off('complete',drained);
    // Phaser 3.90 clears its sets on SHUTDOWN but does not abort each XHR.
    // Cancel only our remaining files, preserving any shared FX queue. Guard
    // already queued browser callbacks so a late decode cannot repopulate
    // textures or enqueue a ghost file after a scene restart.
    const noop=()=>{};
    const cancelledLoader=new Proxy(loader,{get:(target,key)=>['nextFile','fileProcessComplete','emit','flagForRemoval'].includes(String(key))?noop:Reflect.get(target,key)});
    for(const file of owned.values()){
     file.loader=cancelledLoader;file.retryAttempts=0;
     file.onProcess=noop;file.onProcessComplete=noop;file.onProcessError=noop;file.addToCache=noop;
     const xhr=file.xhrLoader;if(xhr){xhr.onload=xhr.onerror=xhr.onprogress=xhr.ontimeout=null;xhr.abort();}
     const image=file.data as HTMLImageElement|undefined;
     if(image){image.onload=image.onerror=null;if(typeof image.src==='string'&&image.src.startsWith('blob:'))URL.revokeObjectURL(image.src);}
     loader.list.delete(file);loader.inflight.delete(file);loader.queue.delete(file);
    }
    owned.clear();files.clear();
   };
  }
 };
}
